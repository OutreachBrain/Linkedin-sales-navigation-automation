import { analyzeRejectionsApi, qualifyProspectApi } from '../lib/api-client';
import {
  ensureContentScriptReady,
  fetchPageDiagnostics,
  waitForContentScriptPing,
} from '../lib/content-script-ready';
import {
  runQualificationPipeline,
  type QualifyPipelineOutcome,
} from '../lib/qualify-pipeline';
import {
  API_BASE,
  BATCH_SIZE,
  CALIBRATION_SAMPLE_SIZE,
  MAX_DELAY_MS,
  MAX_EXTRACTION_FAILURES,
  MIN_DELAY_MS,
} from '../lib/constants';
import type {
  BgRequest,
  BgResponse,
  ContentRequest,
  ContentResponse,
} from '../lib/messaging';
import { runPreFilter } from '../lib/pre-filter';
import {
  classifyInitialYield,
  shouldPauseForRollingQuality,
} from '../lib/quality';
import {
  defaultEvidence,
  finalizeQualificationResult,
  isCountedAsMaybe,
  isCountedAsQualified,
  isCountedAsRejected,
  shouldPersistQualified,
} from '../lib/qualify-policy';
import {
  advanceAfterFailedResolve,
  advanceAfterSuccessfulResolve,
  applyHarvestScan,
  beginResolutionPhase,
  advanceAfterSampleLinkedInUrlResolve,
  buildCalibrationUiState,
  computeSampleLinkedInUrlStats,
  finishContextResolutionPhase,
  type PersistedCalibrationWorkflow,
} from '../lib/calibration-workflow';
import {
  markScrollAttemptFailed,
  markScrollAttemptRecorded,
  markScrollAttemptSuccess,
  planHarvestStep,
} from '../lib/sales-nav/harvest-prospects';
import type { ScrollSearchResultsResult } from '../lib/sales-nav/scroll-search-results';
import { scrollSearchResultsWithRetry } from '../lib/sales-nav/scroll-with-retry';
import {
  appendBuildReadinessLog,
  applyHarvestScanSnapshot,
  BUILD_SEARCH_READINESS_ATTEMPTS,
  buildBuildUiState,
  createBuildWorkflow,
  filterUnprocessedSnippets,
  markPageHarvestEnded,
  markProspectAlreadyProcessed,
  recordBuildPostScrollScan,
  shouldStopPageHarvest,
  transitionAfterFirstPass,
  type PersistedBuildWorkflow,
} from '../lib/build-workflow';
import {
  BUILD_NEXT_PAGE_CONFIRM_ATTEMPTS,
  decideAfterPageComplete,
  isBuildTargetReached,
  resetPageLocalState,
} from '../lib/build-multipage';
import { SEARCH_READINESS_TIMEOUT_MS } from '../lib/sales-nav/wait-for-sales-nav-search-ready';
import {
  buildLoopDebugSnapshot,
  logBuildLoopDebug,
  logPageTransitionDebug,
} from '../lib/build-loop-action';
import {
  clearBuildWorkflow,
  ensureBuildWorkflowForSession,
  loadBuildWorkflow,
  saveBuildWorkflow,
} from '../lib/build-workflow-storage';
import {
  clearCalibrationWorkflow,
  initCalibrationWorkflow,
  loadCalibrationWorkflow,
  saveCalibrationWorkflow,
} from '../lib/calibration-workflow-storage';
import { normalizeCanonicalProfileUrl } from '../lib/sales-nav/canonical-profile-url';
import {
  buildCampaignStatsDebug,
  calculateCalibrationSampleStats,
  filterQualifiedProspectsForExport,
  syncSessionCampaignStats,
} from '../lib/campaign-stats';
import { createSession, recalcSessionCounts } from '../lib/session-factory';
import {
  clearAllProspects,
  clearProspectsForSession,
  clearSessionStorage,
  getProspectByUrl,
  getProspectsBySession,
  loadSession,
  prospectExistsInSession,
  saveProspect,
  saveSession,
} from '../lib/storage';
import {
  applyFinalQualificationToProspect,
  applyScrapedProfileEnrichment,
  qualifyFullProfileInspect,
} from '../lib/inspect-profile';
import {
  advanceLinkedInUrlWorkflow,
  applyLinkedInUrlCapture,
  buildLinkedInUrlResolutionQueue,
  buildLinkedInUrlUiState,
  isTargetListCompleteForLinkedInResolution,
} from '../lib/linkedin-url-resolution';
import {
  clearLinkedInUrlWorkflow,
  loadLinkedInUrlWorkflow,
  saveLinkedInUrlWorkflow,
} from '../lib/linkedin-url-resolution-storage';
import { applyProfileEnrichment } from '../lib/profile-enrichment';
import {
  advanceProfileEnrichmentWorkflow,
  buildProfileEnrichmentQueue,
  buildProfileEnrichmentUiState,
  isCampaignReadyForProfileEnrichment,
} from '../lib/profile-enrichment-workflow';
import {
  clearProfileEnrichmentWorkflow,
  loadProfileEnrichmentWorkflow,
  saveProfileEnrichmentWorkflow,
} from '../lib/profile-enrichment-workflow-storage';
import {
  effectiveQualificationResult,
  toStoredQualification,
} from '../lib/stored-qualification';
import type {
  Prospect,
  ProspectSnippet,
  QualificationResult,
  Session,
} from '../lib/types';

let session: Session | null = null;
let processing = false;
let stopRequested = false;
let extractionFailures = 0;
let batchQualified = 0;
let batchChecked = 0;
let emptyExtractRetries = 0;

const RESOLVE_PROFILE_MAX_ATTEMPTS = 3;

function jitterDelay(): number {
  return (
    MIN_DELAY_MS +
    Math.floor(Math.random() * (MAX_DELAY_MS - MIN_DELAY_MS + 1))
  );
}

async function hydrateSession() {
  const loaded = await loadSession();
  if (loaded) {
    session = loaded;
    await saveSession(loaded);
  } else {
    session = null;
  }
}

async function persistSession(next: Session) {
  const prospects = await getProspectsBySession(next.id);
  const synced = syncSessionCampaignStats(next, prospects);
  session = synced;
  await saveSession(synced);
}

async function enrichSessionForClient(base: Session): Promise<Session> {
  const prospects = await getProspectsBySession(base.id);
  let next = syncSessionCampaignStats(base, prospects);
  const sample = calculateCalibrationSampleStats(
    prospects,
    CALIBRATION_SAMPLE_SIZE,
  );
  next = {
    ...next,
    campaignStatsDebug: buildCampaignStatsDebug(prospects),
    calibrationSampleStats: {
      totalChecked: sample.totalChecked,
      totalQualified: sample.totalQualified,
      totalMaybe: sample.totalMaybe,
      totalRejected: sample.totalRejected,
      yieldPct: sample.yieldPct,
    },
  };
  const calWf = await loadCalibrationWorkflow();
  if (calWf?.sessionId === next.id) {
    next = await mergeSessionWithWorkflow(next, calWf);
  }
  next = await mergeSessionWithBuild(next);
  next = await mergeSessionWithLinkedInUrl(next, prospects);
  next = await mergeSessionWithProfileEnrichment(next, prospects);
  return next;
}

async function mergeSessionWithProfileEnrichment(
  base: Session,
  prospects: Prospect[],
): Promise<Session> {
  const wf = await loadProfileEnrichmentWorkflow();
  const ui = buildProfileEnrichmentUiState(
    wf?.sessionId === base.id ? wf : null,
    prospects,
    base,
  );
  return { ...base, profileEnrichmentUi: ui ?? undefined };
}

async function mergeSessionWithLinkedInUrl(
  base: Session,
  prospects: Prospect[],
): Promise<Session> {
  const wf = await loadLinkedInUrlWorkflow();
  const ui = buildLinkedInUrlUiState(
    wf?.sessionId === base.id ? wf : null,
    prospects,
    base,
  );
  return { ...base, linkedinUrlUi: ui ?? undefined };
}

async function getSalesNavTabId(): Promise<number | null> {
  const pattern = ['https://www.linkedin.com/sales/*'];
  const inFocusedWindow = await chrome.tabs.query({
    lastFocusedWindow: true,
    url: pattern,
  });
  const peopleSearchInWindow = inFocusedWindow.find((t) =>
    t.url?.includes('/sales/search/people'),
  );
  if (peopleSearchInWindow?.id) return peopleSearchInWindow.id;
  const searchInWindow = inFocusedWindow.find((t) =>
    t.url?.includes('/sales/search'),
  );
  if (searchInWindow?.id) return searchInWindow.id;
  if (inFocusedWindow[0]?.id) return inFocusedWindow[0].id;

  const anySales = await chrome.tabs.query({ url: pattern });
  const peopleSearchAny = anySales.find((t) =>
    t.url?.includes('/sales/search/people'),
  );
  if (peopleSearchAny?.id) return peopleSearchAny.id;
  const searchAny = anySales.find((t) => t.url?.includes('/sales/search'));
  return searchAny?.id ?? anySales[0]?.id ?? null;
}

async function prepareSalesNavTab(tabId: number): Promise<void> {
  await ensureContentScriptReady(tabId);
}

async function clearContentProcessed(tabId: number): Promise<void> {
  await sendContent(tabId, { type: 'CLEAR_PROCESSED' });
}

async function sendContent(
  tabId: number,
  msg: ContentRequest,
): Promise<ContentResponse> {
  try {
    return (await chrome.tabs.sendMessage(tabId, msg)) as ContentResponse;
  } catch {
    return { ok: false, error: 'Content script unavailable. Open Sales Nav search results.' };
  }
}

async function extractNext(): Promise<ProspectSnippet | null> {
  const tabId = await getSalesNavTabId();
  if (!tabId) return null;
  await prepareSalesNavTab(tabId);
  const res = await sendContent(tabId, { type: 'EXTRACT_NEXT' });
  if (!res.ok) throw new Error(res.error);
  return res.snippet ?? null;
}

async function scanVisibleProspectsOnPage(): Promise<ProspectSnippet[]> {
  const tabId = await getSalesNavTabId();
  if (!tabId) return [];
  await prepareSalesNavTab(tabId);
  const res = await sendContent(tabId, { type: 'SCAN_VISIBLE_PROSPECTS' });
  if (!res.ok) throw new Error(res.error);
  return res.snippets ?? [];
}

async function scrollSearchResultsOnPage(): Promise<ScrollSearchResultsResult> {
  const tabId = await getSalesNavTabId();
  if (!tabId) throw new Error('No Sales Navigator tab');
  await prepareSalesNavTab(tabId);
  const res = await sendContent(tabId, { type: 'SCROLL_SEARCH_RESULTS' });
  if (!res.ok) throw new Error(res.error);
  if (!res.scroll) throw new Error('Content script returned no scroll metrics');
  return res.scroll as ScrollSearchResultsResult;
}

async function processHarvestOne(): Promise<boolean> {
  if (!session) return false;
  if (stopRequested) return false;

  let workflow = await loadCalibrationWorkflow();
  if (!workflow || workflow.sessionId !== session.id) return false;
  if (workflow.phase !== 'harvesting') return false;

  let scanned: ProspectSnippet[];
  try {
    scanned = await scanVisibleProspectsOnPage();
  } catch (err) {
    await persistSession({
      ...session,
      lastError: err instanceof Error ? err.message : 'Harvest scan failed',
      status: 'paused',
    });
    return false;
  }

  let pageSignals;
  try {
    pageSignals = await getBuildPageSignals();
  } catch {
    pageSignals = undefined;
  }
  workflow = applyHarvestScan(workflow, scanned, pageSignals);
  await saveCalibrationWorkflow(workflow);
  session = await mergeSessionWithWorkflow(session, workflow);
  await persistSession(session);

  if (workflow.phase !== 'harvesting') {
    if (workflow.harvestedProspects.length === 0) {
      await persistSession({
        ...session,
        lastError:
          'No prospects found on this page. Open Sales Navigator people search results, then Resume.',
        status: 'paused',
      });
      return false;
    }
    return true;
  }

  if (workflow.harvestStatus === 'scroll_failed') {
    return false;
  }

  if (stopRequested) return false;

  const action = planHarvestStep(workflow, { stopRequested });
  if (action === 'wait') return false;
  if (action === 'complete') return true;

  try {
    workflow = markScrollAttemptRecorded(workflow);
    await saveCalibrationWorkflow(workflow);
    await dismissLeadPanelOnTab().catch(() => undefined);
    const retry = await scrollSearchResultsWithRetry({
      scrollOnce: scrollSearchResultsOnPage,
      getPageSignals: async () => {
        try {
          return await getBuildPageSignals();
        } catch {
          return null;
        }
      },
    });

    if (retry.moved) {
      workflow = markScrollAttemptSuccess(workflow);
      await saveCalibrationWorkflow(workflow);
      session = await mergeSessionWithWorkflow(session, workflow);
      await persistSession(session);
      return true;
    }

    if (retry.pageExhausted) {
      // Avoid completing the sample after only the first viewport (~15 cards)
      // when we never successfully scrolled — soft at-bottom metrics are often wrong.
      const underTarget =
        workflow.harvestedProspects.length < workflow.targetCount;
      if (underTarget && workflow.successfulScrolls === 0) {
        workflow = markScrollAttemptFailed(workflow);
        await saveCalibrationWorkflow(workflow);
        session = await mergeSessionWithWorkflow(session, workflow);
        await persistSession({
          ...session,
          lastError:
            'Could not scroll Sales Navigator to load more prospects. Click the results list, scroll once manually, then Resume.',
          status: 'paused',
        });
        return false;
      }
      workflow = {
        ...workflow,
        pageExhausted: true,
        pendingPostScrollScan: false,
        harvestStatus: 'page_exhausted',
      };
      await saveCalibrationWorkflow(workflow);
      session = await mergeSessionWithWorkflow(session, workflow);
      await persistSession(session);
      return true;
    }

    workflow = markScrollAttemptFailed(workflow);
    await saveCalibrationWorkflow(workflow);
    session = await mergeSessionWithWorkflow(session, workflow);
    await persistSession({
      ...session,
      lastError:
        'Scroll failed — Sales Navigator results did not move. Use “Test search-page scroll” in the side panel to debug, then Resume.',
      status: 'paused',
    });
    return false;
  } catch (err) {
    await persistSession({
      ...session,
      lastError: err instanceof Error ? err.message : 'Scroll failed',
      status: 'paused',
    });
    return false;
  }
}

async function enrichProfileFromPage(
  profileUrl: string,
): Promise<Partial<ProspectSnippet>> {
  const tabId = await getSalesNavTabId();
  if (!tabId) return {};
  const res = await sendContent(tabId, {
    type: 'ENRICH_PROFILE',
    profileUrl,
  });
  if (!res.ok) throw new Error(res.error);
  return res.snippet ?? {};
}

async function enrichCompanyFromPage(
  profileUrl: string,
): Promise<Partial<ProspectSnippet>> {
  const tabId = await getSalesNavTabId();
  if (!tabId) return {};
  const res = await sendContent(tabId, {
    type: 'ENRICH_COMPANY',
    profileUrl,
  });
  if (!res.ok) throw new Error(res.error);
  return res.snippet ?? {};
}

async function dismissLeadPanelOnTab(): Promise<void> {
  const tabId = await getSalesNavTabId();
  if (!tabId) return;

  const res = await sendContent(tabId, { type: 'DISMISS_LEAD_PANEL' });
  if (res.ok && res.panelStillOpen) {
    const { waitForTabComplete } = await import('../lib/tab-load.js');
    await chrome.tabs.reload(tabId);
    await waitForTabComplete(tabId);
    await prepareSalesNavTab(tabId);
  }
}

async function markProcessedOnPage(profileUrl: string): Promise<void> {
  const tabId = await getSalesNavTabId();
  if (!tabId) return;
  await sendContent(tabId, { type: 'MARK_PROCESSED', profileUrl });
}

async function releasePendingOnPage(profileUrl: string): Promise<void> {
  const tabId = await getSalesNavTabId();
  if (!tabId) return;
  await sendContent(tabId, { type: 'RELEASE_PENDING', profileUrl });
}

async function getPageStats(): Promise<{
  unprocessed: number;
  leadRows: number;
} | null> {
  const tabId = await getSalesNavTabId();
  if (!tabId) return null;
  const res = await sendContent(tabId, { type: 'PAGE_STATS' });
  if (!res.ok || !res.stats) return null;
  return {
    unprocessed: res.stats.unprocessed,
    leadRows: res.stats.leadRows ?? res.stats.totalRows,
  };
}

function countDelta(result: QualificationResult) {
  return {
    checked: 1,
    qualified: isCountedAsQualified(result) ? 1 : 0,
    rejected: isCountedAsRejected(result) ? 1 : 0,
    maybe: isCountedAsMaybe(result) ? 1 : 0,
    countA: result.category === 'A' && isCountedAsQualified(result) ? 1 : 0,
    countB: result.category === 'B' && isCountedAsQualified(result) ? 1 : 0,
  };
}

function countDeltaReplace(
  before: QualificationResult,
  after: QualificationResult,
) {
  const prev = countDelta(before);
  const next = countDelta(after);
  return {
    checked: 0,
    qualified: next.qualified - prev.qualified,
    rejected: next.rejected - prev.rejected,
    maybe: next.maybe - prev.maybe,
    countA: next.countA - prev.countA,
    countB: next.countB - prev.countB,
  };
}

async function getSearchContextForQualify() {
  const tabId = await getSalesNavTabId();
  if (!tabId) return null;
  await prepareSalesNavTab(tabId);
  const res = await sendContent(tabId, { type: 'GET_SEARCH_CONTEXT' });
  if (!res.ok || !('searchContext' in res)) return null;
  return res.searchContext ?? null;
}

async function qualifyWithPipeline(
  snippet: ProspectSnippet,
): Promise<QualifyPipelineOutcome> {
  if (!session) throw new Error('No session');
  const outcome = await runQualificationPipeline(session, snippet, {
    enrichProfile: enrichProfileFromPage,
    enrichCompany: enrichCompanyFromPage,
    getSearchContext: getSearchContextForQualify,
    onDebug: ({ stage, prospect, result }) => {
      void persistSession({
        ...session!,
        debugLastQualify: { request: { stage, prospect }, response: result },
      });
    },
  });
  return outcome;
}

async function storeProspect(
  snippet: ProspectSnippet,
  result: QualificationResult,
  qualifyDebug?: Prospect['qualifyDebug'],
  meta?: { searchPageNumber?: number },
): Promise<Prospect> {
  if (!session) throw new Error('No session');
  const firstPass = toStoredQualification(result, 'search_result_only');
  const prospect: Prospect = {
    id: crypto.randomUUID(),
    sessionId: session.id,
    ...snippet,
    salesNavigatorUrl: snippet.profileUrl,
    linkedinUrl: snippet.linkedinUrl ?? null,
    linkedinUrlStatus: snippet.linkedinUrlStatus ?? 'not_attempted',
    latestExperience: snippet.latestExperience ?? undefined,
    profileEnrichmentStatus: snippet.profileEnrichmentStatus ?? 'not_started',
    searchCardCompany: snippet.company,
    searchPageNumber: meta?.searchPageNumber,
    qualification: result,
    firstPassQualification: firstPass,
    qualifyDebug,
    createdAt: new Date().toISOString(),
  };
  await saveProspect(prospect);
  return prospect;
}

function isActiveBuildPhase(wf: PersistedBuildWorkflow | null): boolean {
  if (!wf) return false;
  return (
    wf.buildState === 'returning_to_search' ||
    wf.buildState === 'waiting_for_search_dom' ||
    wf.buildState === 'harvesting_page' ||
    wf.buildState === 'resolving_page_queue' ||
    wf.buildState === 'page_complete' ||
    wf.buildState === 'navigating_to_next_page' ||
    wf.buildState === 'waiting_for_next_page'
  );
}

function isBuildLoopTerminal(wf: PersistedBuildWorkflow | null): boolean {
  return (
    wf?.buildState === 'target_reached' ||
    wf?.buildState === 'search_exhausted'
  );
}

async function markBuildTargetReached(
  wf: PersistedBuildWorkflow,
): Promise<void> {
  if (!session) return;
  wf = { ...wf, buildState: 'target_reached' };
  await persistBuildSession(wf);
  await persistSession({
    ...session,
    phase: 'completed',
    status: 'completed',
    lastError: undefined,
  });
  await maybeStartLinkedInUrlResolution();
  await maybeStartProfileEnrichment();
}

async function markBuildSearchExhausted(
  wf: PersistedBuildWorkflow,
): Promise<void> {
  if (!session) return;
  wf = { ...wf, buildState: 'search_exhausted' };
  await persistBuildSession(wf);
  await persistSession({
    ...session,
    phase: 'completed',
    status: 'completed',
    lastError: undefined,
  });
  await maybeStartLinkedInUrlResolution();
  await maybeStartProfileEnrichment();
}

async function maybeStartProfileEnrichment(): Promise<void> {
  if (!session) return;
  const buildWf = await loadBuildWorkflow();
  if (!isCampaignReadyForProfileEnrichment(session, buildWf?.buildState)) {
    return;
  }

  const linkedInWf = await loadLinkedInUrlWorkflow();
  if (
    linkedInWf?.sessionId === session.id &&
    linkedInWf.phase === 'resolving'
  ) {
    return;
  }

  const existing = await loadProfileEnrichmentWorkflow();
  if (
    existing?.sessionId === session.id &&
    (existing.phase === 'resolving' || existing.phase === 'complete')
  ) {
    if (existing.phase === 'resolving') void runLoop();
    return;
  }

  const prospects = await getProspectsBySession(session.id);
  const queue = buildProfileEnrichmentQueue(prospects);
  const searchUrl =
    (await capturePeopleSearchUrl()) ?? existing?.searchUrl ?? null;

  if (queue.length === 0) {
    await saveProfileEnrichmentWorkflow({
      sessionId: session.id,
      phase: 'complete',
      queue: [],
      cursor: 0,
      searchUrl,
      inspectingProfileUrl: null,
      inspectingName: null,
    });
    return;
  }

  await saveProfileEnrichmentWorkflow({
    sessionId: session.id,
    phase: 'resolving',
    queue,
    cursor: 0,
    searchUrl,
    inspectingProfileUrl: null,
    inspectingName: null,
  });
  if (!processing) void runLoop();
}

async function maybeStartLinkedInUrlResolution(): Promise<void> {
  if (!session) return;
  const buildWf = await loadBuildWorkflow();
  if (
    !isTargetListCompleteForLinkedInResolution(
      session,
      buildWf?.buildState,
    )
  ) {
    return;
  }

  const existing = await loadLinkedInUrlWorkflow();
  if (
    existing?.sessionId === session.id &&
    (existing.phase === 'resolving' || existing.phase === 'complete')
  ) {
    if (existing.phase === 'resolving') void runLoop();
    return;
  }

  const prospects = await getProspectsBySession(session.id);
  const queue = buildLinkedInUrlResolutionQueue(prospects, session);
  const searchUrl = (await capturePeopleSearchUrl()) ?? existing?.searchUrl ?? null;
  if (queue.length === 0) {
    await saveLinkedInUrlWorkflow({
      sessionId: session.id,
      phase: 'complete',
      queue: [],
      cursor: 0,
      searchUrl,
      inspectingProfileUrl: null,
      inspectingName: null,
    });
    return;
  }

  await saveLinkedInUrlWorkflow({
    sessionId: session.id,
    phase: 'resolving',
    queue,
    cursor: 0,
    searchUrl,
    inspectingProfileUrl: null,
    inspectingName: null,
  });
  if (!processing) void runLoop();
}

async function captureLinkedInUrlOnPage(
  profileUrl: string,
): Promise<{ linkedinUrl: string | null; linkedinUrlStatus: 'resolved' | 'unresolved' }> {
  const tabId = await getSalesNavTabId();
  if (!tabId) throw new Error('Open Sales Navigator people search tab first.');
  await prepareSalesNavTab(tabId);
  const res = await sendContent(tabId, {
    type: 'CAPTURE_LINKEDIN_URL',
    profileUrl,
  });
  if (!res.ok) throw new Error(res.error ?? 'LinkedIn URL capture failed');
  const status = res.linkedinUrlStatus;
  return {
    linkedinUrl: res.linkedinUrl ?? null,
    linkedinUrlStatus:
      status === 'resolved' || status === 'unresolved' ? status : 'unresolved',
  };
}

async function processLinkedInUrlResolveOne(): Promise<boolean> {
  if (!session) return false;
  if (stopRequested) return false;

  let workflow = await loadLinkedInUrlWorkflow();
  if (!workflow || workflow.sessionId !== session.id) return false;
  if (workflow.phase !== 'resolving') return false;

  if (workflow.cursor >= workflow.queue.length) {
    workflow = { ...workflow, phase: 'complete' };
    await saveLinkedInUrlWorkflow(workflow);
    return false;
  }

  const profileUrl = workflow.queue[workflow.cursor]!;
  const existing = await getProspectByUrl(profileUrl);
  if (!existing) {
    workflow = advanceLinkedInUrlWorkflow(workflow);
    await saveLinkedInUrlWorkflow(workflow);
    return workflow.phase === 'resolving';
  }

  if (existing.linkedinUrl && existing.linkedinUrlStatus === 'resolved') {
    workflow = advanceLinkedInUrlWorkflow(workflow);
    await saveLinkedInUrlWorkflow(workflow);
    return workflow.phase === 'resolving';
  }

  workflow = {
    ...workflow,
    inspectingProfileUrl: profileUrl,
    inspectingName: existing.name,
  };
  await saveLinkedInUrlWorkflow(workflow);

  try {
    const capture = await captureLinkedInUrlOnPage(profileUrl);
    const updated = applyLinkedInUrlCapture(
      existing,
      capture.linkedinUrl,
      capture.linkedinUrlStatus,
    );
    await saveProspect(updated);
  } catch {
    await saveProspect(
      applyLinkedInUrlCapture(existing, null, 'unresolved'),
    );
  } finally {
    await dismissLeadPanelOnTab().catch(() => undefined);
    await restorePeopleSearchOnTab().catch(() => undefined);
  }

  workflow = advanceLinkedInUrlWorkflow(await loadLinkedInUrlWorkflow() ?? workflow);
  await saveLinkedInUrlWorkflow(workflow);
  if (workflow.phase === 'complete') {
    await maybeStartProfileEnrichment();
  }
  return workflow.phase === 'resolving';
}

async function enrichProfileFieldsOnPage(
  profileUrl: string,
): Promise<{
  about: string | null;
  latestExperience: import('../lib/types').LatestExperience | null;
}> {
  const tabId = await getSalesNavTabId();
  if (!tabId) throw new Error('Open Sales Navigator people search tab first.');
  await prepareSalesNavTab(tabId);
  const res = await sendContent(tabId, {
    type: 'ENRICH_PROFILE_FIELDS',
    profileUrl,
  });
  if (!res.ok) throw new Error(res.error ?? 'Profile enrichment failed');
  return {
    about: res.about ?? null,
    latestExperience: res.latestExperience ?? null,
  };
}

async function processProfileEnrichmentOne(): Promise<boolean> {
  if (!session) return false;
  if (stopRequested) return false;

  let workflow = await loadProfileEnrichmentWorkflow();
  if (!workflow || workflow.sessionId !== session.id) return false;
  if (workflow.phase !== 'resolving') return false;

  if (workflow.cursor >= workflow.queue.length) {
    workflow = { ...workflow, phase: 'complete' };
    await saveProfileEnrichmentWorkflow(workflow);
    return false;
  }

  const profileUrl = workflow.queue[workflow.cursor]!;
  const existing = await getProspectByUrl(profileUrl);
  if (!existing) {
    workflow = advanceProfileEnrichmentWorkflow(workflow);
    await saveProfileEnrichmentWorkflow(workflow);
    return workflow.phase === 'resolving';
  }

  if (existing.profileEnrichmentStatus === 'enriched') {
    workflow = advanceProfileEnrichmentWorkflow(workflow);
    await saveProfileEnrichmentWorkflow(workflow);
    return workflow.phase === 'resolving';
  }

  workflow = {
    ...workflow,
    inspectingProfileUrl: profileUrl,
    inspectingName: existing.name,
  };
  await saveProfileEnrichmentWorkflow(workflow);
  await persistSession(await mergeSessionWithProfileEnrichment(session, await getProspectsBySession(session.id)));

  try {
    const fields = await enrichProfileFieldsOnPage(profileUrl);
    const updated = applyProfileEnrichment(existing, {
      about: fields.about,
      latestExperience: fields.latestExperience,
      visitSucceeded: true,
    });
    await saveProspect(updated);
  } catch {
    await saveProspect(
      applyProfileEnrichment(existing, { visitSucceeded: false }),
    );
  } finally {
    await dismissLeadPanelOnTab().catch(() => undefined);
    await restorePeopleSearchOnTab().catch(() => undefined);
  }

  workflow = advanceProfileEnrichmentWorkflow(
    (await loadProfileEnrichmentWorkflow()) ?? workflow,
  );
  await saveProfileEnrichmentWorkflow(workflow);
  await persistSession(
    await mergeSessionWithProfileEnrichment(
      session,
      await getProspectsBySession(session.id),
    ),
  );
  return workflow.phase === 'resolving';
}

async function mergeSessionWithBuild(base: Session): Promise<Session> {
  const wf = await loadBuildWorkflow();
  if (!wf || wf.sessionId !== base.id) return base;
  return {
    ...base,
    buildUi: buildBuildUiState(wf, base) ?? undefined,
  };
}

async function initBuildWorkflowFromSession(active: Session): Promise<void> {
  const calWf = await loadCalibrationWorkflow();
  const searchUrl =
    calWf?.searchUrl ?? (await capturePeopleSearchUrl());
  const prospects = await getProspectsBySession(active.id);
  const processedProfileIds = prospects.map((p) =>
    normalizeCanonicalProfileUrl(p.profileUrl),
  );
  await ensureBuildWorkflowForSession(active.id, {
    originalSearchUrl: searchUrl,
    processedProfileIds,
    currentSearchPage: 1,
  });
}

async function getBuildPageSignals() {
  const tabId = await getSalesNavTabId();
  if (!tabId) throw new Error('No Sales Navigator tab');
  await prepareSalesNavTab(tabId);
  const res = await sendContent(tabId, { type: 'GET_BUILD_PAGE_SIGNALS' });
  if (!res.ok) throw new Error(res.error);
  const fallback = {
    paginationExists: false,
    paginationVisible: false,
    paginationReached: false,
    scrollNearBottom: false,
    scrollMetrics: {
      scrollContainer: 'unknown',
      scrollTop: 0,
      clientHeight: 0,
      scrollHeight: 0,
      distanceFromBottom: 0,
      atBottom: false,
    },
  };
  return 'buildPageSignals' in res && res.buildPageSignals
    ? res.buildPageSignals
    : fallback;
}

async function getPaginationNavState() {
  const tabId = await getSalesNavTabId();
  if (!tabId) throw new Error('No Sales Navigator tab');
  await prepareSalesNavTab(tabId);
  const res = await sendContent(tabId, { type: 'GET_PAGINATION_NAV_STATE' });
  if (!res.ok) throw new Error(res.error);
  return res.paginationNav ?? {
    nextPageExists: false,
    nextPageEnabled: false,
    currentPageNumber: null,
  };
}

async function getPageTransitionSnapshot() {
  const tabId = await getSalesNavTabId();
  if (!tabId) throw new Error('No Sales Navigator tab');
  await prepareSalesNavTab(tabId);
  const res = await sendContent(tabId, { type: 'GET_PAGE_TRANSITION_SNAPSHOT' });
  if (!res.ok) throw new Error(res.error);
  if (!res.pageTransitionSnapshot) {
    throw new Error('No page transition snapshot');
  }
  return res.pageTransitionSnapshot;
}

async function clickNextResultsPageOnTab() {
  const tabId = await getSalesNavTabId();
  if (!tabId) throw new Error('No Sales Navigator tab');
  await prepareSalesNavTab(tabId);
  const res = await sendContent(tabId, { type: 'GO_TO_NEXT_RESULTS_PAGE' });
  if (!res.ok) throw new Error(res.error);
  return res.nextPageClick ?? { clicked: false, error: 'No click result' };
}

async function waitForNextPageOnTab(before: {
  pageNumber: number | null;
  pageUrl: string;
  visibleProspectIds: string[];
}) {
  const tabId = await getSalesNavTabId();
  if (!tabId) throw new Error('No Sales Navigator tab');
  await prepareSalesNavTab(tabId);
  const res = await sendContent(tabId, {
    type: 'WAIT_FOR_NEXT_RESULTS_PAGE',
    before,
  });
  if (!res.ok) throw new Error(res.error);
  if (!res.nextPageTransition) {
    throw new Error('No next page transition result');
  }
  return res.nextPageTransition;
}

async function navigateTabToPeopleSearch(url: string): Promise<number> {
  let tabId = await getSalesNavTabId();
  const { waitForTabComplete } = await import('../lib/tab-load.js');
  if (!tabId) {
    const tab = await chrome.tabs.create({ url, active: true });
    if (!tab.id) throw new Error('Could not open Sales Navigator tab');
    tabId = tab.id;
  } else {
    await chrome.tabs.update(tabId, { url, active: true });
  }
  await waitForTabComplete(tabId);
  return tabId;
}

async function waitForSearchReadyOnTab(tabId: number) {
  await waitForContentScriptPing(tabId, SEARCH_READINESS_TIMEOUT_MS);
  const res = await sendContent(tabId, {
    type: 'WAIT_FOR_SALES_NAV_SEARCH_READY',
    timeoutMs: SEARCH_READINESS_TIMEOUT_MS,
  });
  if (!res.ok) throw new Error(res.error);
  const readiness =
    'searchReadiness' in res ? res.searchReadiness : undefined;
  if (!readiness) {
    throw new Error('Search readiness check returned no data');
  }
  return readiness;
}

async function persistBuildSession(wf: PersistedBuildWorkflow): Promise<void> {
  if (!session) return;
  await saveBuildWorkflow(wf);
  session = await mergeSessionWithBuild(session);
  await persistSession(session);
}

async function processBuildHarvestOne(): Promise<boolean> {
  if (!session) return false;
  if (stopRequested) return false;

  let wf = await loadBuildWorkflow();
  if (!wf || wf.sessionId !== session.id) return false;
  if (wf.buildState === 'returning_to_search') {
    const url = wf.originalSearchUrl;
    if (!url) {
      await persistSession({
        ...session,
        lastError: 'Missing saved Sales Navigator search URL.',
        status: 'paused',
      });
      return false;
    }
    try {
      await navigateTabToPeopleSearch(url);
      wf = appendBuildReadinessLog(
        {
          ...wf,
          buildState: 'waiting_for_search_dom',
          currentPageUrl: url,
          harvestStatus: 'active',
        },
        'Navigation complete',
      );
      await persistBuildSession(wf);
      return true;
    } catch (err) {
      await persistSession({
        ...session,
        lastError: err instanceof Error ? err.message : 'Could not open search results',
        status: 'paused',
      });
      return false;
    }
  }

  if (wf.buildState === 'waiting_for_search_dom') {
    const tabId = await getSalesNavTabId();
    if (!tabId) {
      await persistSession({
        ...session,
        lastError: 'No Sales Navigator tab found.',
        status: 'paused',
      });
      return false;
    }
    try {
      wf = appendBuildReadinessLog(wf, 'Waiting for Sales Navigator results…');
      await saveBuildWorkflow(wf);
      session = await mergeSessionWithBuild(session);
      await persistSession(session);

      const readiness = await waitForSearchReadyOnTab(tabId);
      if (!readiness.ready) {
        const failLine =
          readiness.failedCondition ??
          'Search results not ready';
        wf = appendBuildReadinessLog(
          {
            ...wf,
            searchReadinessAttempts: wf.searchReadinessAttempts + 1,
          },
          `Readiness failed: ${failLine}`,
        );
        if (wf.searchReadinessAttempts >= BUILD_SEARCH_READINESS_ATTEMPTS) {
          await persistBuildSession(wf);
          await persistSession({
            ...session,
            lastError:
              'Could not detect Sales Navigator search results after 3 attempts. The page may not have loaded correctly.',
            status: 'paused',
          });
          return false;
        }
        await persistBuildSession(wf);
        return true;
      }

      wf = appendBuildReadinessLog(
        appendBuildReadinessLog(
          appendBuildReadinessLog(
            appendBuildReadinessLog(wf, 'Content script ready'),
            'Search DOM found',
          ),
          `Prospect cards detected: ${readiness.cardCount}`,
        ),
        `Scroll target found: ${readiness.scrollTargetFound ? 'yes' : 'no'} (${readiness.scrollTargetDescription})`,
      );
      wf = appendBuildReadinessLog(
        {
          ...wf,
          buildState: 'harvesting_page',
          searchReadinessAttempts: 0,
          lastReadinessCardCount: readiness.cardCount,
          searchDomReady: true,
        },
        `Search ready — ${readiness.cardCount} cards detected. Continuing…`,
      );
      wf = appendBuildReadinessLog(wf, 'Resuming harvesting');
      await persistBuildSession(wf);
      return true;
    } catch (err) {
      wf = {
        ...wf,
        searchReadinessAttempts: wf.searchReadinessAttempts + 1,
      };
      if (wf.searchReadinessAttempts >= BUILD_SEARCH_READINESS_ATTEMPTS) {
        await persistBuildSession(wf);
        await persistSession({
          ...session,
          lastError:
            err instanceof Error
              ? err.message
              : 'Could not detect Sales Navigator search results after 3 attempts. The page may not have loaded correctly.',
          status: 'paused',
        });
        return false;
      }
      await persistBuildSession(wf);
      return true;
    }
  }

  if (wf.buildState !== 'harvesting_page') return false;
  if (wf.harvestStatus === 'scroll_failed') return false;

  const wasPostScroll = wf.pendingPostScrollScan;
  let newProcessedCount = 0;

  try {
    const scanned = await scanVisibleProspectsOnPage();
    const pending = filterUnprocessedSnippets(wf, scanned);
    logBuildLoopDebug(
      buildLoopDebugSnapshot(
        wf,
        pending.length,
        isBuildTargetReached(session.qualified, session.targetCount),
      ),
    );

    for (const snippet of pending) {
      if (stopRequested) return false;
      if (
        session.targetCount > 0 &&
        session.qualified >= session.targetCount
      ) {
        await markBuildTargetReached(wf);
        return false;
      }
      if (await prospectExistsInSession(session.id, snippet.profileUrl)) {
        wf = markProspectAlreadyProcessed(wf, snippet.profileUrl);
        continue;
      }

      let result: QualificationResult;
      let qualifyDebug: Prospect['qualifyDebug'];
      try {
        const outcome = await qualifyWithPipeline(snippet);
        result = outcome.result;
        qualifyDebug = outcome.qualifyDebug;
        await storeProspect(outcome.snippet, result, qualifyDebug, {
          searchPageNumber: wf.currentSearchPage,
        });
      } catch (err) {
        await persistSession({
          ...session,
          lastError: err instanceof Error ? err.message : 'API error',
          status: 'paused',
        });
        return false;
      } finally {
        await dismissLeadPanelOnTab().catch(() => undefined);
      }

      wf = transitionAfterFirstPass(wf, snippet.profileUrl, result.decision);
      newProcessedCount += 1;

      let next = recalcSessionCounts(session, countDelta(result));
      if (session.phase === 'running') {
        batchChecked += 1;
        if (isCountedAsQualified(result)) batchQualified += 1;
        next = { ...next, currentBatchChecked: next.currentBatchChecked + 1 };
        next = await finishBatchIfNeeded(next);
      }
      session = next;
      await persistSession(session);

      if (
        session.targetCount > 0 &&
        session.qualified >= session.targetCount
      ) {
        await markBuildTargetReached(wf);
        return false;
      }
    }

    wf = { ...wf, lastScanNewCount: newProcessedCount };
    const signals = await getBuildPageSignals();
    if (wasPostScroll) {
      wf = recordBuildPostScrollScan(wf, newProcessedCount, {
        actuallyAtBottom: signals.scrollNearBottom,
        scrollHeight: signals.scrollMetrics.scrollHeight,
        distanceFromBottom: signals.scrollMetrics.distanceFromBottom,
      });
    }
    wf = applyHarvestScanSnapshot(wf, scanned, signals);
    const stopCheck = shouldStopPageHarvest(wf, {
      paginationReached: signals.paginationReached,
      scrollNearBottom: signals.scrollNearBottom,
    });
    if (stopCheck.stop) {
      wf = markPageHarvestEnded(wf, stopCheck.reason);
      await persistBuildSession(wf);
      return true;
    }

    wf = { ...wf, scrollAttempts: wf.scrollAttempts + 1 };
    await saveBuildWorkflow(wf);

    await dismissLeadPanelOnTab().catch(() => undefined);
    const retry = await scrollSearchResultsWithRetry({
      scrollOnce: scrollSearchResultsOnPage,
      getPageSignals: async () => {
        try {
          return await getBuildPageSignals();
        } catch {
          return null;
        }
      },
    });

    if (retry.moved) {
      wf = {
        ...wf,
        successfulScrolls: wf.successfulScrolls + 1,
        pendingPostScrollScan: true,
        harvestStatus: 'active',
      };
      await persistBuildSession(wf);
      return true;
    }

    if (retry.pageExhausted) {
      // Don't end the page on soft at-bottom before any successful scroll
      // unless pagination is actually in view.
      if (wf.successfulScrolls === 0 && !signals.paginationReached) {
        wf = {
          ...wf,
          harvestStatus: 'scroll_failed',
          pendingPostScrollScan: false,
        };
        await persistBuildSession(wf);
        await persistSession({
          ...session,
          lastError:
            'Could not scroll Sales Navigator to load more prospects. Click the results list, scroll once manually, then Resume.',
          status: 'paused',
        });
        return false;
      }
      const reason = signals.paginationReached ? 'pagination' : 'exhausted';
      wf = markPageHarvestEnded(wf, reason);
      await persistBuildSession(wf);
      return true;
    }

    wf = {
      ...wf,
      harvestStatus: 'scroll_failed',
      pendingPostScrollScan: false,
    };
    await persistBuildSession(wf);
    await persistSession({
      ...session,
      lastError:
        'Scroll failed while building the list. Resume to retry scrolling this page.',
      status: 'paused',
    });
    return false;
  } catch (err) {
    await persistSession({
      ...session,
      lastError: err instanceof Error ? err.message : 'Build harvest failed',
      status: 'paused',
    });
    return false;
  }
}

async function processBuildResolveOne(): Promise<boolean> {
  if (!session) return false;
  if (stopRequested) return false;

  let wf = await loadBuildWorkflow();
  if (!wf || wf.sessionId !== session.id) return false;
  if (wf.buildState !== 'resolving_page_queue') return false;

  if (wf.currentResolutionIndex >= wf.currentPageNeedsContextQueue.length) {
    wf = { ...wf, buildState: 'page_complete' };
    await persistBuildSession(wf);
    return true;
  }

  if (
    session.targetCount > 0 &&
    session.qualified >= session.targetCount
  ) {
    await markBuildTargetReached(wf);
    return false;
  }

  const item = wf.currentPageNeedsContextQueue[wf.currentResolutionIndex]!;
  const existing = await getProspectByUrl(item.profileUrl);
  if (!existing) {
    wf = {
      ...wf,
      currentResolutionIndex: wf.currentResolutionIndex + 1,
    };
    await persistBuildSession(wf);
    return wf.currentResolutionIndex < wf.currentPageNeedsContextQueue.length;
  }

  wf = {
    ...wf,
    inspectingProfileUrl: item.profileUrl,
    inspectingName: existing.name,
  };
  await persistBuildSession(wf);

  let lastError: string | undefined;
  for (let attempt = 0; attempt < RESOLVE_PROFILE_MAX_ATTEMPTS; attempt++) {
    try {
      const scraped = await inspectProfileOnPage(item.profileUrl);
      const enriched = applyScrapedProfileEnrichment(existing, scraped);
      await saveProspect(enriched);
      const searchContext = await getSearchContextForQualify();
      const { merged, result, fullProfileQualifyDebug, trace } =
        await qualifyFullProfileInspect(
          session,
          enriched,
          scraped,
          searchContext,
        );
      const updated = applyFinalQualificationToProspect(
        enriched,
        merged,
        result,
        fullProfileQualifyDebug,
        trace,
      );
      await saveProspect(updated);
      const before = effectiveQualificationResult(existing);
      const after = effectiveQualificationResult(updated);
      session = recalcSessionCounts(session, countDeltaReplace(before, after));
      await persistSession(session);
      lastError = undefined;
      break;
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Inspect failed';
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
    } finally {
      await dismissLeadPanelOnTab().catch(() => undefined);
      await restorePeopleSearchOnTab().catch(() => undefined);
    }
  }

  wf = {
    ...wf,
    currentResolutionIndex: wf.currentResolutionIndex + 1,
    inspectingProfileUrl: null,
    inspectingName: null,
  };

  if (lastError && session) {
    session = { ...session, lastError };
  }

  if (wf.currentResolutionIndex >= wf.currentPageNeedsContextQueue.length) {
    wf = {
      ...wf,
      buildState: 'page_complete',
      pagesProcessed: wf.pagesProcessed + 1,
    };
    await persistBuildSession(wf);
    if (
      session &&
      session.targetCount > 0 &&
      session.qualified >= session.targetCount
    ) {
      await markBuildTargetReached(wf);
      return false;
    }
    return true;
  }

  await persistBuildSession(wf);
  if (session) await persistSession(session);
  return true;
}

async function processBuildAfterPageComplete(): Promise<boolean> {
  if (!session) return false;
  if (stopRequested) return false;

  let wf = await loadBuildWorkflow();
  if (!wf || wf.sessionId !== session.id) return false;
  if (wf.buildState !== 'page_complete') return false;

  if (isBuildTargetReached(session.qualified, session.targetCount)) {
    await markBuildTargetReached(wf);
    return false;
  }

  let nav;
  try {
    nav = await getPaginationNavState();
  } catch (err) {
    await persistSession({
      ...session,
      lastError:
        err instanceof Error ? err.message : 'Could not read pagination',
      status: 'paused',
    });
    return false;
  }

  wf = { ...wf, lastNextPageEnabled: nav.nextPageEnabled };
  const decision = decideAfterPageComplete(
    session.qualified,
    session.targetCount,
    nav.nextPageEnabled,
  );

  if (decision.action === 'target_reached') {
    await markBuildTargetReached(wf);
    return false;
  }
  if (decision.action === 'search_exhausted') {
    await markBuildSearchExhausted(wf);
    return false;
  }

  let snapshot;
  try {
    snapshot = await getPageTransitionSnapshot();
  } catch (err) {
    await persistSession({
      ...session,
      lastError:
        err instanceof Error ? err.message : 'Could not snapshot results page',
      status: 'paused',
    });
    return false;
  }

  wf = {
    ...wf,
    buildState: 'navigating_to_next_page',
    beforeNextPageNumber: snapshot.pageNumber,
    beforeNextPageUrl: snapshot.pageUrl,
    beforeNextVisibleProspectIds: snapshot.visibleProspectIds,
    nextPageConfirmAttempts: 0,
  };
  await persistBuildSession(wf);
  return true;
}

async function processBuildNavigateNext(): Promise<boolean> {
  if (!session) return false;
  if (stopRequested) return false;

  let wf = await loadBuildWorkflow();
  if (!wf || wf.sessionId !== session.id) return false;
  if (wf.buildState !== 'navigating_to_next_page') return false;

  if (
    !wf.beforeNextPageUrl &&
    wf.beforeNextVisibleProspectIds.length === 0
  ) {
    try {
      const snapshot = await getPageTransitionSnapshot();
      wf = {
        ...wf,
        beforeNextPageNumber: snapshot.pageNumber,
        beforeNextPageUrl: snapshot.pageUrl,
        beforeNextVisibleProspectIds: snapshot.visibleProspectIds,
      };
    } catch {
      /* use existing snapshot */
    }
  }

  const click = await clickNextResultsPageOnTab().catch((err) => ({
    clicked: false,
    error: err instanceof Error ? err.message : 'Next click failed',
  }));

  if (!click.clicked) {
    wf = {
      ...wf,
      nextPageConfirmAttempts: wf.nextPageConfirmAttempts + 1,
    };
    if (wf.nextPageConfirmAttempts >= BUILD_NEXT_PAGE_CONFIRM_ATTEMPTS) {
      await persistBuildSession(wf);
      await persistSession({
        ...session,
        lastError:
          click.error ??
          'Could not move to the next Sales Navigator page.',
        status: 'paused',
      });
      return false;
    }
    await persistBuildSession(wf);
    return true;
  }

  wf = {
    ...wf,
    buildState: 'waiting_for_next_page',
    nextPageConfirmAttempts: 0,
  };
  await persistBuildSession(wf);
  return true;
}

async function processBuildWaitNextPage(): Promise<boolean> {
  if (!session) return false;
  if (stopRequested) return false;

  let wf = await loadBuildWorkflow();
  if (!wf || wf.sessionId !== session.id) return false;
  if (wf.buildState !== 'waiting_for_next_page') return false;

  const before = {
    pageNumber: wf.beforeNextPageNumber,
    pageUrl: wf.beforeNextPageUrl ?? '',
    visibleProspectIds: wf.beforeNextVisibleProspectIds,
  };

  let transition;
  try {
    transition = await waitForNextPageOnTab(before);
  } catch (err) {
    wf = {
      ...wf,
      nextPageConfirmAttempts: wf.nextPageConfirmAttempts + 1,
    };
    if (wf.nextPageConfirmAttempts >= BUILD_NEXT_PAGE_CONFIRM_ATTEMPTS) {
      await persistBuildSession(wf);
      await persistSession({
        ...session,
        lastError:
          'Could not move to the next Sales Navigator page.',
        status: 'paused',
      });
      return false;
    }
    await persistBuildSession(wf);
    return true;
  }

  logPageTransitionDebug({
    previousPageIdentity: {
      pageNumber: before.pageNumber,
      pageUrl: before.pageUrl || null,
      visibleLeadIds: before.visibleProspectIds,
    },
    newPageIdentity: {
      pageNumber: transition.after.pageNumber,
      pageUrl: transition.after.pageUrl || null,
      visibleLeadIds: transition.after.visibleProspectIds,
    },
    pageChangeConfirmed: transition.changed,
  });

  if (!transition.changed) {
    wf = {
      ...wf,
      nextPageConfirmAttempts: wf.nextPageConfirmAttempts + 1,
    };
    if (wf.nextPageConfirmAttempts >= BUILD_NEXT_PAGE_CONFIRM_ATTEMPTS) {
      await persistBuildSession(wf);
      await persistSession({
        ...session,
        lastError: 'Could not move to the next Sales Navigator page.',
        status: 'paused',
      });
      return false;
    }
    await persistBuildSession(wf);
    return true;
  }

  const tabId = await getSalesNavTabId();
  if (!tabId) {
    await persistSession({
      ...session,
      lastError: 'No Sales Navigator tab found.',
      status: 'paused',
    });
    return false;
  }

  const readiness = await waitForSearchReadyOnTab(tabId);
  if (!readiness.ready) {
    wf = {
      ...wf,
      nextPageConfirmAttempts: wf.nextPageConfirmAttempts + 1,
    };
    if (wf.nextPageConfirmAttempts >= BUILD_NEXT_PAGE_CONFIRM_ATTEMPTS) {
      await persistBuildSession(wf);
      await persistSession({
        ...session,
        lastError:
          'Could not move to the next Sales Navigator page.',
        status: 'paused',
      });
      return false;
    }
    await persistBuildSession(wf);
    return true;
  }

  const nextPageNumber =
    transition.after.pageNumber ??
    wf.currentSearchPage + 1;
  wf = resetPageLocalState(
    wf,
    nextPageNumber,
    transition.after.pageUrl || wf.currentPageUrl,
  );
  wf = {
    ...wf,
    buildState: 'harvesting_page',
    searchDomReady: true,
    lastReadinessCardCount: readiness.cardCount,
  };
  await persistBuildSession(wf);
  return true;
}

async function inspectProfileOnPage(
  profileUrl: string,
): Promise<Partial<ProspectSnippet>> {
  const tabId = await getSalesNavTabId();
  if (!tabId) throw new Error('Open Sales Navigator people search tab first.');
  await prepareSalesNavTab(tabId);
  const res = await sendContent(tabId, {
    type: 'SCRAPE_FULL_PROFILE',
    profileUrl,
  });
  if (!res.ok) throw new Error(res.error ?? 'Profile scrape failed');
  if (!res.snippet) throw new Error('No profile data returned');
  return res.snippet;
}

async function applyRejectionAnalysis(): Promise<void> {
  if (!session) return;
  const all = await getProspectsBySession(session.id);
  const rejections = all
    .filter((p) => p.qualification.decision === 'rejected')
    .slice(-40)
    .map((p) => ({
      rejectionReason:
        p.qualification.rejectionReason ??
        p.qualification.rejection_reason ??
        null,
      reason: p.qualification.reason,
    }));
  if (rejections.length === 0) return;
  try {
    const analysis = await analyzeRejectionsApi(session.icpText, rejections);
    await persistSession({ ...session, poorSearchAnalysis: analysis });
  } catch (err) {
    console.warn('Rejection analysis failed', err);
  }
}

async function finishBatchIfNeeded(next: Session): Promise<Session> {
  if (next.phase !== 'running') return next;
  if (next.currentBatchChecked < BATCH_SIZE) return next;

  const yieldPct =
    batchChecked > 0 ? Math.round((batchQualified / batchChecked) * 1000) / 10 : 0;
  const updated = {
    ...next,
    batchYields: [...next.batchYields, yieldPct],
    currentBatchChecked: 0,
  };
  batchQualified = 0;
  batchChecked = 0;

  if (shouldPauseForRollingQuality(updated)) {
    await applyRejectionAnalysis();
    return {
      ...updated,
      phase: 'poor_search',
      status: 'paused',
    };
  }
  return updated;
}

async function capturePeopleSearchUrl(): Promise<string | null> {
  const tabId = await getSalesNavTabId();
  if (!tabId) return null;
  const tab = await chrome.tabs.get(tabId);
  const href = tab.url;
  if (!href?.includes('/sales/search/people')) return null;
  try {
    const u = new URL(href);
    for (const key of [
      'lead',
      'leadId',
      'leadUrn',
      'profileId',
      'viewLeadModal',
      'anchor',
    ]) {
      u.searchParams.delete(key);
    }
    u.hash = '';
    return u.toString();
  } catch {
    return href;
  }
}

async function restorePeopleSearchOnTab(): Promise<void> {
  const tabId = await getSalesNavTabId();
  if (!tabId) return;
  await sendContent(tabId, { type: 'RESTORE_PEOPLE_SEARCH' });
}

async function mergeSessionWithWorkflow(
  base: Session,
  workflow: PersistedCalibrationWorkflow | null,
): Promise<Session> {
  if (!workflow || workflow.sessionId !== base.id) {
    return { ...base, calibrationUi: undefined };
  }
  const prospects = await getProspectsBySession(base.id);
  const ui = buildCalibrationUiState(base, workflow, prospects);
  return { ...base, calibrationUi: ui ?? undefined };
}

async function completeCalibrationWorkflow(
  next: Session,
  workflow: PersistedCalibrationWorkflow,
): Promise<Session> {
  await saveCalibrationWorkflow(workflow);
  let merged = await mergeSessionWithWorkflow(next, workflow);
  merged = { ...merged, status: 'paused' };
  await persistSession(merged);
  await maybeStartLinkedInUrlResolution();
  await maybeStartProfileEnrichment();
  return merged;
}

async function startCalibrationResolution(next: Session): Promise<boolean> {
  const all = await getProspectsBySession(next.id);
  let workflow =
    (await loadCalibrationWorkflow()) ??
    (await initCalibrationWorkflow(next.id));
  const searchUrl = (await capturePeopleSearchUrl()) ?? workflow.searchUrl;
  workflow = beginResolutionPhase(workflow, all, searchUrl);
  if (workflow.phase === 'complete') {
    workflow = finishContextResolutionPhase(workflow, all, next);
  }
  await saveCalibrationWorkflow(workflow);

  let merged = await mergeSessionWithWorkflow(
    { ...next, status: 'calibration' },
    workflow,
  );
  await persistSession(merged);

  if (workflow.phase === 'complete') {
    await completeCalibrationWorkflow(merged, workflow);
    return false;
  }
  return true;
}

async function processSampleLinkedInUrlResolveOne(): Promise<boolean> {
  if (!session) return false;
  if (stopRequested) return false;

  let workflow = await loadCalibrationWorkflow();
  if (!workflow || workflow.sessionId !== session.id) return false;
  if (workflow.phase !== 'resolving_linkedin_urls') return false;

  if (workflow.sampleLinkedInUrlCursor >= workflow.sampleLinkedInUrlQueue.length) {
    await completeCalibrationWorkflow(session, { ...workflow, phase: 'complete' });
    return false;
  }

  const profileUrl = workflow.sampleLinkedInUrlQueue[workflow.sampleLinkedInUrlCursor]!;
  const existing = await getProspectByUrl(profileUrl);
  if (!existing) {
    workflow = advanceAfterSampleLinkedInUrlResolve(workflow, profileUrl, false);
    await saveCalibrationWorkflow(workflow);
    return workflow.phase === 'resolving_linkedin_urls';
  }

  if (existing.linkedinUrl && existing.linkedinUrlStatus === 'resolved') {
    workflow = advanceAfterSampleLinkedInUrlResolve(workflow, profileUrl, true);
    await saveCalibrationWorkflow(workflow);
    if (workflow.phase === 'complete') {
      await completeCalibrationWorkflow(session, workflow);
      return false;
    }
    return true;
  }

  workflow = {
    ...workflow,
    inspectingProfileUrl: profileUrl,
    inspectingName: existing.name,
  };
  await saveCalibrationWorkflow(workflow);
  await persistSession(await mergeSessionWithWorkflow(session, workflow));

  let captureOk = false;
  try {
    const capture = await captureLinkedInUrlOnPage(profileUrl);
    const updated = applyLinkedInUrlCapture(
      existing,
      capture.linkedinUrl,
      capture.linkedinUrlStatus,
    );
    await saveProspect(updated);
    captureOk = capture.linkedinUrlStatus === 'resolved';
  } catch {
    await saveProspect(applyLinkedInUrlCapture(existing, null, 'unresolved'));
  } finally {
    await dismissLeadPanelOnTab().catch(() => undefined);
    await restorePeopleSearchOnTab().catch(() => undefined);
  }

  workflow = advanceAfterSampleLinkedInUrlResolve(
    (await loadCalibrationWorkflow()) ?? workflow,
    profileUrl,
    captureOk,
  );
  await saveCalibrationWorkflow(workflow);

  if (workflow.phase === 'complete') {
    await completeCalibrationWorkflow(session, workflow);
    return false;
  }

  await persistSession(await mergeSessionWithWorkflow(session, workflow));
  return true;
}

async function drainSampleLinkedInUrlResolution(maxSteps = 30): Promise<void> {
  for (let i = 0; i < maxSteps; i++) {
    const wf = await loadCalibrationWorkflow();
    if (
      !session ||
      !wf ||
      wf.sessionId !== session.id ||
      wf.phase !== 'resolving_linkedin_urls'
    ) {
      return;
    }
    const again = await processSampleLinkedInUrlResolveOne();
    if (!again) return;
    await new Promise((r) => setTimeout(r, 200));
  }
}

async function processResolveOne(): Promise<boolean> {
  if (!session) return false;
  if (stopRequested) return false;

  let workflow = await loadCalibrationWorkflow();
  if (!workflow || workflow.sessionId !== session.id) return false;
  if (workflow.phase !== 'resolving') return false;

  if (workflow.resolveCursor >= workflow.unresolvedQueue.length) {
    await completeCalibrationWorkflow(session, workflow);
    return false;
  }

  const profileUrl = workflow.unresolvedQueue[workflow.resolveCursor]!;
  const existing = await getProspectByUrl(profileUrl);
  if (!existing) {
    workflow = advanceAfterFailedResolve(workflow, profileUrl);
    await saveCalibrationWorkflow(workflow);
    return workflow.resolveCursor < workflow.unresolvedQueue.length;
  }

  workflow = {
    ...workflow,
    inspectingProfileUrl: profileUrl,
    inspectingName: existing.name,
  };
  await saveCalibrationWorkflow(workflow);
  await persistSession(
    await mergeSessionWithWorkflow(session, workflow),
  );

  let lastError: string | undefined;
  for (let attempt = 0; attempt < RESOLVE_PROFILE_MAX_ATTEMPTS; attempt++) {
    try {
      const scraped = await inspectProfileOnPage(profileUrl);
      const withEnrichment = applyScrapedProfileEnrichment(existing, scraped);
      await saveProspect(withEnrichment);

      const searchContext = await getSearchContextForQualify();
      const { merged, result, fullProfileQualifyDebug, trace } =
        await qualifyFullProfileInspect(
          session,
          withEnrichment,
          scraped,
          searchContext,
        );
      const updated = applyFinalQualificationToProspect(
        withEnrichment,
        merged,
        result,
        fullProfileQualifyDebug,
        trace,
      );
      await saveProspect(updated);
      workflow = advanceAfterSuccessfulResolve(workflow);
      await saveCalibrationWorkflow(workflow);
      lastError = undefined;
      break;
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Inspect failed';
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
    } finally {
      await dismissLeadPanelOnTab().catch(() => undefined);
      await restorePeopleSearchOnTab().catch(() => undefined);
    }
  }

  if (lastError) {
    workflow = advanceAfterFailedResolve(workflow, profileUrl);
    await saveCalibrationWorkflow(workflow);
  }

  const all = await getProspectsBySession(session.id);
  const finished =
    workflow.resolveCursor >= workflow.unresolvedQueue.length
      ? finishContextResolutionPhase(workflow, all, session)
      : workflow;
  if (finished.phase === 'complete') {
    await saveCalibrationWorkflow(finished);
    await completeCalibrationWorkflow(session, finished);
    return false;
  }
  if (finished.phase === 'resolving_linkedin_urls') {
    await saveCalibrationWorkflow(finished);
    await persistSession(await mergeSessionWithWorkflow(session, finished));
    return true;
  }

  await persistSession(
    await mergeSessionWithWorkflow(
      { ...session, lastError: lastError ?? undefined },
      workflow,
    ),
  );
  return true;
}

async function afterCalibrationSample(next: Session): Promise<Session> {
  await applyRejectionAnalysis();
  if (next.skipNextQualityGate) {
    return {
      ...next,
      skipNextQualityGate: false,
      phase: 'running',
      status: 'running',
    };
  }
  const yieldForGate =
    next.calibrationUi?.finalYieldPct ?? next.yieldPct;
  const gate = classifyInitialYield(yieldForGate);
  if (gate === 'good') {
    return { ...next, phase: 'running', status: 'running' };
  }
  if (gate === 'medium') {
    return { ...next, phase: 'running', status: 'running', lastError: 'medium_yield_warning' };
  }
  return { ...next, phase: 'poor_search', status: 'paused' };
}

async function processOne(): Promise<boolean> {
  if (!session) return false;
  if (stopRequested) return false;

  if (session.phase === 'running') {
    if (
      session.targetCount > 0 &&
      session.qualified >= session.targetCount
    ) {
      await persistSession({
        ...session,
        phase: 'completed',
        status: 'completed',
      });
      return false;
    }
    await initBuildWorkflowFromSession(session);
    return false;
  }

  if (session.phase === 'calibration') {
    const wf = await loadCalibrationWorkflow();
    if (
      wf?.phase === 'harvesting' ||
      wf?.phase === 'resolving' ||
      wf?.phase === 'resolving_linkedin_urls' ||
      wf?.phase === 'complete'
    ) {
      return false;
    }
    const sampleSize =
      wf?.harvestedProspects.length ?? CALIBRATION_SAMPLE_SIZE;
    if (session.calibrationProcessed >= sampleSize) {
      return false;
    }
  }

  let snippet: ProspectSnippet | null;
  const calibrationWf =
    session.phase === 'calibration'
      ? await loadCalibrationWorkflow()
      : null;
  const harvestedQueue =
    calibrationWf?.phase === 'first_pass' &&
    (calibrationWf.harvestedProspects?.length ?? 0) > 0
      ? calibrationWf.harvestedProspects
      : null;

  try {
    if (harvestedQueue) {
      snippet = harvestedQueue[session.calibrationProcessed] ?? null;
    } else {
      snippet = await extractNext();
    }
  } catch (err) {
    extractionFailures += 1;
    await persistSession({
      ...session,
      lastError: err instanceof Error ? err.message : 'Extraction failed',
    });
    if (extractionFailures >= MAX_EXTRACTION_FAILURES) {
      await persistSession({ ...session, phase: session.phase, status: 'paused' });
    }
    return false;
  }

  if (!snippet) {
    const tabId = await getSalesNavTabId();
    if (!tabId) {
      await persistSession({
        ...session,
        lastError:
          'No Sales Navigator tab found. Open a people search (linkedin.com/sales/search/...), then Resume.',
        status: 'paused',
      });
      return false;
    }

    const stats = await getPageStats();
    const calSample =
      calibrationWf?.harvestedProspects.length ?? CALIBRATION_SAMPLE_SIZE;
    const stillCalibrating =
      session.phase === 'calibration' &&
      session.calibrationProcessed < calSample;
    const visibleLeft = stats?.unprocessed ?? 0;
    const leadRows = stats?.leadRows ?? 0;

    if (stillCalibrating && emptyExtractRetries < 6) {
      emptyExtractRetries += 1;
      await new Promise((r) => setTimeout(r, visibleLeft > 0 ? 1500 : 3000));
      return true;
    }
    emptyExtractRetries = 0;
    const tabIdForDiag = await getSalesNavTabId();
    const diag =
      tabIdForDiag != null
        ? await fetchPageDiagnostics(tabIdForDiag)
        : null;

    let hint: string;
    if (leadRows === 0) {
      const diagLine = diag
        ? ` (detected ${diag.leadRows} rows, ${diag.leadLinks} lead links on ${diag.pageUrl.slice(0, 60)}…)`
        : '';
      hint = `No lead rows detected on this page${diagLine}. Refresh Sales Nav (Cmd+R), click the search tab, then Resume.`;
    } else if (visibleLeft > 0) {
      hint = `${visibleLeft} lead row(s) visible but not readable. Click the Sales Nav tab, scroll slightly, then Resume.`;
    } else {
      hint =
        'No readable prospects on this page during calibration. Scroll the Sales Nav list, then click Resume.';
    }
    await persistSession({
      ...session,
      lastError: hint,
      status: 'paused',
    });
    return false;
  }

  emptyExtractRetries = 0;
  extractionFailures = 0;

  if (await prospectExistsInSession(session.id, snippet.profileUrl)) {
    await markProcessedOnPage(snippet.profileUrl);
    return true;
  }

  let result: QualificationResult;
  let qualifyDebug: Prospect['qualifyDebug'];
  try {
    const outcome = await qualifyWithPipeline(snippet);
    snippet = outcome.snippet;
    result = outcome.result;
    qualifyDebug = outcome.qualifyDebug;
  } catch (err) {
    await releasePendingOnPage(snippet.profileUrl);
    await persistSession({
      ...session,
      lastError: err instanceof Error ? err.message : 'API error',
      status: 'paused',
    });
    return false;
  } finally {
    await dismissLeadPanelOnTab().catch(() => undefined);
  }

  await storeProspect(snippet, result, qualifyDebug);
  if (session.phase === 'calibration') {
    let wf =
      (await loadCalibrationWorkflow()) ??
      (await initCalibrationWorkflow(session.id));
    if (!wf.sampleProfileUrls.includes(snippet.profileUrl)) {
      wf = {
        ...wf,
        sampleProfileUrls: [...wf.sampleProfileUrls, snippet.profileUrl],
        searchUrl: wf.searchUrl ?? (await capturePeopleSearchUrl()),
      };
      await saveCalibrationWorkflow(wf);
    }
  }
  await markProcessedOnPage(snippet.profileUrl);

  let next = recalcSessionCounts(session, countDelta(result));

  if (session.phase === 'calibration') {
    next = { ...next, calibrationProcessed: next.calibrationProcessed + 1 };
  }

  await persistSession(next);

  const wfAfter = await loadCalibrationWorkflow();
  const resolutionSampleSize =
    wfAfter?.harvestedProspects.length ?? CALIBRATION_SAMPLE_SIZE;
  if (
    next.phase === 'calibration' &&
    next.calibrationProcessed >= resolutionSampleSize
  ) {
    return startCalibrationResolution(next);
  }

  return true;
}

async function runLoop() {
  if (processing) return;
  processing = true;
  stopRequested = false;

    while (session) {
    if (session.phase === 'running' && session.status === 'running') {
      await initBuildWorkflowFromSession(session);
    }
    const linkedInWfAtTop = await loadLinkedInUrlWorkflow();
    const linkedInResolvingActive =
      linkedInWfAtTop?.sessionId === session.id &&
      linkedInWfAtTop.phase === 'resolving';
    const enrichWfAtTop = await loadProfileEnrichmentWorkflow();
    const profileEnrichmentActive =
      enrichWfAtTop?.sessionId === session.id &&
      enrichWfAtTop.phase === 'resolving';
    const activeSession =
      session.status === 'running' || session.status === 'calibration';
    if (!activeSession && !linkedInResolvingActive && !profileEnrichmentActive) {
      break;
    }

    const wf = await loadCalibrationWorkflow();
    const buildWfLoop = await loadBuildWorkflow();
    const buildHarvesting =
      session.phase === 'running' &&
      buildWfLoop?.buildState === 'harvesting_page';
    const buildReturning =
      session.phase === 'running' &&
      buildWfLoop?.buildState === 'returning_to_search';
    const buildWaiting =
      session.phase === 'running' &&
      buildWfLoop?.buildState === 'waiting_for_search_dom';
    const buildResolving =
      session.phase === 'running' &&
      buildWfLoop?.buildState === 'resolving_page_queue';
    const buildPageDone =
      session.phase === 'running' &&
      buildWfLoop?.buildState === 'page_complete';
    const buildNavNext =
      session.phase === 'running' &&
      buildWfLoop?.buildState === 'navigating_to_next_page';
    const buildWaitNext =
      session.phase === 'running' &&
      buildWfLoop?.buildState === 'waiting_for_next_page';
    const harvesting =
      session.phase === 'calibration' && wf?.phase === 'harvesting';
    const resolving =
      session.phase === 'calibration' && wf?.phase === 'resolving';
    const resolvingSampleLinkedIn =
      session.phase === 'calibration' &&
      wf?.phase === 'resolving_linkedin_urls';
    const linkedInWf = await loadLinkedInUrlWorkflow();
    const resolvingLinkedIn =
      linkedInWf?.sessionId === session.id &&
      linkedInWf.phase === 'resolving';
    const enrichWf = await loadProfileEnrichmentWorkflow();
    const resolvingProfileEnrichment =
      enrichWf?.sessionId === session.id && enrichWf.phase === 'resolving';
    const again =
      resolvingLinkedIn
        ? await processLinkedInUrlResolveOne()
        : resolvingProfileEnrichment
          ? await processProfileEnrichmentOne()
          : buildWaitNext
          ? await processBuildWaitNextPage()
          : buildNavNext
            ? await processBuildNavigateNext()
            : buildPageDone
              ? await processBuildAfterPageComplete()
              : buildReturning || buildWaiting || buildHarvesting
                ? await processBuildHarvestOne()
                : buildResolving
                  ? await processBuildResolveOne()
                  : harvesting
                    ? await processHarvestOne()
                    : resolvingSampleLinkedIn
                      ? await processSampleLinkedInUrlResolveOne()
                      : resolving
                        ? await processResolveOne()
                        : await processOne();
    if (!again || stopRequested) break;
    const buildTerminal = await loadBuildWorkflow();
    if (
      isBuildLoopTerminal(buildTerminal) &&
      !resolvingLinkedIn &&
      !resolvingProfileEnrichment
    ) {
      break;
    }
    if (
      session.status !== 'running' &&
      session.status !== 'calibration' &&
      !linkedInResolvingActive &&
      !profileEnrichmentActive
    ) {
      break;
    }
    await new Promise((r) => setTimeout(r, jitterDelay()));
  }

  processing = false;
}

async function handleRequest(req: BgRequest): Promise<BgResponse> {
  await hydrateSession();

  switch (req.type) {
    case 'GET_SESSION': {
      if (session) {
        session = await enrichSessionForClient(session);
      }
      return { ok: true, session };
    }

    case 'HEALTH_CHECK': {
      const res = await fetch(`${API_BASE}/health`);
      return { ok: true, health: await res.json() };
    }

    case 'CREATE_SESSION': {
      const s = createSession(req.draft);
      await persistSession({ ...s, phase: 'define', status: 'define' });
      return { ok: true, session: s };
    }

    case 'START_CALIBRATION': {
      if (!session?.icpText) {
        return { ok: false, error: 'Define ICP first' };
      }
      const s = {
        ...session,
        phase: 'calibration' as const,
        status: 'calibration' as const,
        calibrationProcessed: 0,
        checked: 0,
        qualified: 0,
        rejected: 0,
        maybe: 0,
        countA: 0,
        countB: 0,
        yieldPct: 0,
        batchYields: [],
        currentBatchChecked: 0,
        lastError: undefined,
      };
      await clearProspectsForSession(session.id);
      await initCalibrationWorkflow(session.id);
      await persistSession({ ...s, calibrationUi: undefined });
      batchQualified = 0;
      batchChecked = 0;
      emptyExtractRetries = 0;
      const tabId = await getSalesNavTabId();
      if (tabId) {
        try {
          await prepareSalesNavTab(tabId);
          await clearContentProcessed(tabId);
        } catch (err) {
          await persistSession({
            ...s,
            lastError:
              err instanceof Error
                ? err.message
                : 'Could not connect to Sales Navigator tab',
            status: 'paused',
          });
          return { ok: true, session: { ...s, status: 'paused' } };
        }
      } else {
        await persistSession({
          ...s,
          lastError:
            'Open Sales Navigator people search in a tab, then click Resume.',
          status: 'paused',
        });
        return { ok: true, session: { ...s, status: 'paused' } };
      }
      void runLoop();
      return { ok: true, session: s };
    }

    case 'CONTINUE_TO_BUILD': {
      if (!session) return { ok: false, error: 'No session' };
      let s = await afterCalibrationSample(session);
      if (s.phase === 'running' && s.status === 'running') {
        await initBuildWorkflowFromSession(s);
        emptyExtractRetries = 0;
        batchQualified = 0;
        batchChecked = 0;
        s = await mergeSessionWithBuild(s);
      }
      await persistSession(s);
      if (s.phase === 'running' && s.status === 'running') {
        void runLoop();
      }
      return { ok: true, session: s };
    }

    case 'CONTINUE_ANYWAY': {
      if (!session) return { ok: false, error: 'No session' };
      let s: Session = {
        ...session,
        skipNextQualityGate: true,
        phase: 'running',
        status: 'running',
        lastError: undefined,
      };
      await initBuildWorkflowFromSession(s);
      emptyExtractRetries = 0;
      batchQualified = 0;
      batchChecked = 0;
      s = await mergeSessionWithBuild(s);
      await persistSession(s);
      void runLoop();
      return { ok: true, session: s };
    }

    case 'PAUSE': {
      if (!session) return { ok: false, error: 'No session' };
      stopRequested = true;
      const s = { ...session, status: 'paused' as const };
      await persistSession(s);
      return { ok: true, session: s };
    }

    case 'RESUME': {
      if (!session) return { ok: false, error: 'No session' };
      const phase: Session['phase'] =
        session.phase === 'calibration'
          ? 'calibration'
          : session.phase === 'completed'
            ? 'completed'
            : 'running';
      const status: Session['status'] =
        phase === 'calibration'
          ? 'calibration'
          : phase === 'completed'
            ? 'completed'
            : 'running';
      const s: Session = {
        ...session,
        phase,
        status,
        lastError: undefined,
      };
      await persistSession(s);
      if (phase === 'calibration') {
        const wf = await loadCalibrationWorkflow();
        if (wf?.harvestStatus === 'scroll_failed') {
          await saveCalibrationWorkflow({
            ...wf,
            harvestStatus: 'active',
          });
        }
      }
      if (phase === 'running') {
        const bwf = await loadBuildWorkflow();
        if (
          bwf &&
          (bwf.harvestStatus === 'scroll_failed' ||
            bwf.buildState === 'waiting_for_search_dom' ||
            bwf.buildState === 'waiting_for_next_page' ||
            bwf.buildState === 'navigating_to_next_page' ||
            bwf.buildState === 'page_complete')
        ) {
          await saveBuildWorkflow({
            ...bwf,
            harvestStatus: 'active',
            searchReadinessAttempts: 0,
            nextPageConfirmAttempts: 0,
          });
        }
      }
      if (status === 'running' || status === 'calibration') {
        void runLoop();
      }
      return { ok: true, session: s };
    }

    case 'STOP': {
      if (!session) return { ok: false, error: 'No session' };
      stopRequested = true;
      const s: Session = { ...session, phase: 'stopped', status: 'stopped' };
      await persistSession(s);
      return { ok: true, session: s };
    }

    case 'CLEAR_SESSION': {
      stopRequested = true;
      if (session) await clearProspectsForSession(session.id);
      await clearSessionStorage();
      await clearAllProspects();
      await clearCalibrationWorkflow();
      await clearBuildWorkflow();
      await clearLinkedInUrlWorkflow();
      await clearProfileEnrichmentWorkflow();
      session = null;
      return { ok: true, session: null };
    }

    case 'QUALIFY_TEST': {
      const icp =
        session?.icpText?.trim() ||
        'Define an ICP in the extension before running qualify tests.';
      const pre = runPreFilter(req.prospect, session?.exclusions ?? '');
      const result = pre
        ? finalizeQualificationResult(pre)
        : finalizeQualificationResult(
            await qualifyProspectApi({
              stage: 'search_card',
              campaignName: session?.campaignName,
              icp,
              mustHave: session?.mustHave || undefined,
              exclusions: session?.exclusions || undefined,
              minScore: session?.minScore,
              calibrationRules: session?.calibrationRules,
              prospect: req.prospect,
            }),
          );
      if (session) {
        await persistSession({
          ...session,
          debugLastQualify: {
            request: { stage: 'search_card', prospect: req.prospect.name },
            response: result,
          },
        });
      }
      return { ok: true, result };
    }

    case 'GET_CALIBRATION_PROSPECTS': {
      if (!session) return { ok: true, prospects: [] };
      const all = await getProspectsBySession(session.id);
      return { ok: true, prospects: all.slice(0, CALIBRATION_SAMPLE_SIZE) };
    }

    case 'GET_QUALIFIED_PROSPECTS': {
      if (!session) return { ok: true, prospects: [] };
      await drainSampleLinkedInUrlResolution(40);
      await maybeStartLinkedInUrlResolution();
      for (let i = 0; i < 40; i++) {
        const liWf = await loadLinkedInUrlWorkflow();
        if (
          !liWf ||
          liWf.sessionId !== session.id ||
          liWf.phase !== 'resolving'
        ) {
          break;
        }
        const again = await processLinkedInUrlResolveOne();
        if (!again) break;
        await new Promise((r) => setTimeout(r, 200));
      }
      const all = await getProspectsBySession(session.id);
      const qualified = filterQualifiedProspectsForExport(all, session);
      const stats = computeSampleLinkedInUrlStats(all, session);
      let linkedInExportNote: string | undefined;
      if (stats.urlsNotAttempted > 0 || stats.urlsUnresolved > 0) {
        const missing = stats.urlsNotAttempted + stats.urlsUnresolved;
        linkedInExportNote = `${stats.urlsResolved}/${stats.sampleQualified} LinkedIn URLs resolved. ${missing} prospect${missing === 1 ? '' : 's'} will export without a LinkedIn URL.`;
      }
      return { ok: true, prospects: qualified, linkedInExportNote };
    }

    case 'TEST_SEARCH_PAGE_SCROLL': {
      try {
        const scroll = await scrollSearchResultsOnPage();
        return { ok: true, scroll };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Scroll test failed',
        };
      }
    }

    case 'TEST_CAPTURE_LINKEDIN_URL': {
      try {
        const tabId = await getSalesNavTabId();
        if (!tabId) {
          return {
            ok: false,
            error: 'Open Sales Navigator with a lead profile panel first.',
          };
        }
        await prepareSalesNavTab(tabId);
        const res = await sendContent(tabId, { type: 'TEST_CAPTURE_LINKEDIN_URL' });
        if (!res.ok) {
          return { ok: false, error: res.error ?? 'Capture debug failed' };
        }
        if (!res.linkedInCaptureDebug) {
          return { ok: false, error: 'No capture debug payload returned' };
        }
        return { ok: true, linkedInCaptureDebug: res.linkedInCaptureDebug };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Capture debug failed',
        };
      }
    }

    case 'INSPECT_PROFILE': {
      if (!session) return { ok: false, error: 'No session' };
      const existing = await getProspectByUrl(req.profileUrl);
      if (!existing) return { ok: false, error: 'Prospect not found' };
      const firstDecision =
        existing.firstPassQualification?.decision ??
        existing.qualification.decision;
      if (firstDecision !== 'needs_more_context') {
        return {
          ok: false,
          error: 'Inspect profile is only available after needs_more_context',
        };
      }
      const staleFullProfileReuse =
        existing.finalQualification?.sourceContext === 'full_profile' &&
        existing.finalQualification.decision === firstDecision;
      if (existing.finalQualification && !staleFullProfileReuse) {
        return { ok: true, prospect: existing };
      }

      try {
        const scraped = await inspectProfileOnPage(req.profileUrl);
        const withEnrichment = applyScrapedProfileEnrichment(existing, scraped);
        await saveProspect(withEnrichment);
        const searchContext = await getSearchContextForQualify();
        const { merged, result, fullProfileQualifyDebug } =
          await qualifyFullProfileInspect(
            session,
            withEnrichment,
            scraped,
            searchContext,
          );
        const updated = applyFinalQualificationToProspect(
          withEnrichment,
          merged,
          result,
          fullProfileQualifyDebug,
        );
        await saveProspect(updated);
        const next = recalcSessionCounts(
          session,
          countDeltaReplace(
            effectiveQualificationResult(existing),
            effectiveQualificationResult(updated),
          ),
        );
        await persistSession({
          ...next,
          debugLastQualify: {
            request: {
              stage: 'full_profile',
              prospect: fullProfileQualifyDebug.sentToApi,
            },
            response: result,
          },
        });
        return { ok: true, prospect: updated };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Inspect failed',
        };
      } finally {
        await dismissLeadPanelOnTab().catch(() => undefined);
      }
    }

    case 'OVERRIDE_CALIBRATION': {
      if (!session) return { ok: false, error: 'No session' };
      const existing = await getProspectByUrl(req.profileUrl);
      if (!existing) return { ok: false, error: 'Prospect not found' };

      const old = existing.qualification;
      const score =
        req.decision === 'qualified' ? 80 : req.decision === 'maybe' ? 60 : 20;
      const category =
        req.decision === 'qualified'
          ? 'B'
          : req.decision === 'maybe'
            ? 'C'
            : null;
      const updatedQual: QualificationResult = {
        decision: req.decision,
        score,
        confidence: 1,
        category,
        evidence: defaultEvidence(),
        missingInformation: [],
        reason: req.why ? `User override: ${req.why}` : 'User override',
        rejectionReason:
          req.decision === 'rejected' ? (req.why ?? 'User rejected') : null,
        source: 'override',
      };

      await saveProspect({
        ...existing,
        qualification: updatedQual,
        userOverride: true,
      });

      let next = recalcSessionCounts(session, {
        checked: 0,
        qualified: (isCountedAsQualified(updatedQual) ? 1 : 0) - (isCountedAsQualified(old) ? 1 : 0),
        rejected: (isCountedAsRejected(updatedQual) ? 1 : 0) - (isCountedAsRejected(old) ? 1 : 0),
        maybe: (isCountedAsMaybe(updatedQual) ? 1 : 0) - (isCountedAsMaybe(old) ? 1 : 0),
        countA: (updatedQual.category === 'A' && isCountedAsQualified(updatedQual) ? 1 : 0) -
          (old.category === 'A' && isCountedAsQualified(old) ? 1 : 0),
        countB: (updatedQual.category === 'B' && isCountedAsQualified(updatedQual) ? 1 : 0) -
          (old.category === 'B' && isCountedAsQualified(old) ? 1 : 0),
      });

      const rules = [...next.calibrationRules];
      if (req.why?.trim()) {
        rules.push(req.why.trim());
      }
      next = {
        ...next,
        calibrationRules: rules,
        calibrationOverrides: next.calibrationOverrides + 1,
      };
      await persistSession(next);
      return { ok: true, session: next };
    }

    case 'RUN_REJECTION_ANALYSIS': {
      await applyRejectionAnalysis();
      if (!session?.poorSearchAnalysis) {
        return { ok: false, error: 'Analysis unavailable' };
      }
      return { ok: true, analysis: session.poorSearchAnalysis };
    }

    default:
      return { ok: false, error: 'Unknown request' };
  }
}

export default defineBackground(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});

  void hydrateSession().then(async () => {
    if (!session) return;
    const wf = await loadCalibrationWorkflow();
    if (
      session.status === 'calibration' &&
      wf?.phase === 'resolving' &&
      wf.sessionId === session.id
    ) {
      session = await mergeSessionWithWorkflow(session, wf);
      await saveSession(session);
      void runLoop();
      return;
    }
    const linkedInWf = await loadLinkedInUrlWorkflow();
    if (
      linkedInWf?.sessionId === session.id &&
      linkedInWf.phase === 'resolving'
    ) {
      void runLoop();
      return;
    }
    if (session.status === 'running' || session.status === 'calibration') {
      session = { ...session, status: 'paused' };
      void saveSession(session);
    }
  });

  chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
    const msg = message as { type?: string; url?: string };
    if (msg.type === 'CONTENT_SCRIPT_READY') {
      void (async () => {
        await hydrateSession();
        let wf = await loadBuildWorkflow();
        if (wf?.buildState === 'waiting_for_search_dom') {
          wf = appendBuildReadinessLog(wf, 'Content script ready');
          await saveBuildWorkflow(wf);
          if (session) {
            session = await mergeSessionWithBuild(session);
            await persistSession(session);
          }
        }
      })();
      sendResponse({ ok: true });
      return true;
    }

    handleRequest(message as BgRequest)
      .then(sendResponse)
      .catch((err) => {
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : 'Background error',
        });
      });
    return true;
  });
});
