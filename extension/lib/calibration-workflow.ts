const CALIBRATION_SAMPLE_SIZE = 20;

function computeYield(qualified: number, checked: number): number {
  if (checked === 0) return 0;
  return Math.round((qualified / checked) * 1000) / 10;
}
import { filterQualifiedProspectsForExport } from './campaign-stats';
import { needsLinkedInUrlResolution } from './linkedin-url-resolution';
import {
  isCountedAsMaybe,
  isCountedAsQualified,
  isCountedAsRejected,
} from './qualify-policy';
import { effectiveQualificationResult, firstPassDisplay } from './stored-qualification';
import {
  emptyHarvestFields,
  formatHarvestDebugLog,
  harvestCompletionStatus,
  mergeScannedProspects,
  recordPostScrollScan,
  shouldCompleteHarvest,
  type HarvestWorkflowFields,
} from './sales-nav/harvest-prospects';
import {
  isActuallyAtBottom,
  type HarvestScrollSignals,
} from './sales-nav/harvest-page-exhaustion';
import type { BuildPageSignals } from './sales-nav/pagination';
import type {
  CalibrationUiState,
  Prospect,
  ProspectSnippet,
  QualificationDecision,
  Session,
} from './types';

export type CalibrationWorkflowPhase =
  | 'harvesting'
  | 'first_pass'
  | 'first_pass_complete'
  | 'resolving'
  | 'resolving_linkedin_urls'
  | 'complete';

export type CalibrationUiWorkflowPhase =
  | 'harvesting'
  | 'qualifying_sample'
  | 'resolving_sample_context'
  | 'resolving_sample_linkedin_urls'
  | 'sample_complete';

export interface CalibrationFirstPassCounts {
  qualified: number;
  needsMoreContext: number;
  rejected: number;
}

export interface CalibrationFinalCounts {
  checked: number;
  qualified: number;
  maybe: number;
  rejected: number;
}

export interface PersistedCalibrationWorkflow extends HarvestWorkflowFields {
  sessionId: string;
  phase: CalibrationWorkflowPhase;
  searchUrl: string | null;
  sampleProfileUrls: string[];
  unresolvedQueue: string[];
  resolveCursor: number;
  failedProfileUrls: string[];
  inspectingProfileUrl: string | null;
  inspectingName: string | null;
  firstPassCounts: CalibrationFirstPassCounts | null;
  finalCounts: CalibrationFinalCounts | null;
  finalYieldPct: number | null;
  sampleLinkedInUrlQueue: string[];
  sampleLinkedInUrlCursor: number;
  sampleLinkedInFailedUrls: string[];
}

export function createEmptyWorkflow(sessionId: string): PersistedCalibrationWorkflow {
  return {
    sessionId,
    phase: 'harvesting',
    searchUrl: null,
    sampleProfileUrls: [],
    unresolvedQueue: [],
    resolveCursor: 0,
    failedProfileUrls: [],
    inspectingProfileUrl: null,
    inspectingName: null,
    firstPassCounts: null,
    finalCounts: null,
    finalYieldPct: null,
    sampleLinkedInUrlQueue: [],
    sampleLinkedInUrlCursor: 0,
    sampleLinkedInFailedUrls: [],
    ...emptyHarvestFields(CALIBRATION_SAMPLE_SIZE),
  };
}

export function mapCalibrationUiPhase(
  phase: CalibrationWorkflowPhase,
): CalibrationUiWorkflowPhase {
  switch (phase) {
    case 'harvesting':
      return 'harvesting';
    case 'first_pass':
    case 'first_pass_complete':
      return 'qualifying_sample';
    case 'resolving':
      return 'resolving_sample_context';
    case 'resolving_linkedin_urls':
      return 'resolving_sample_linkedin_urls';
    case 'complete':
      return 'sample_complete';
    default:
      return 'qualifying_sample';
  }
}

/** Qualified sample prospects still missing a member LinkedIn URL. */
export function buildSampleLinkedInUrlQueue(
  prospects: Prospect[],
  session: Session,
): string[] {
  const sample = prospects.slice(0, CALIBRATION_SAMPLE_SIZE);
  const qualified = filterQualifiedProspectsForExport(sample, session);
  const urls: string[] = [];
  const seen = new Set<string>();
  for (const p of qualified) {
    if (!needsLinkedInUrlResolution(p)) continue;
    const url = p.profileUrl;
    if (!url || seen.has(url)) continue;
    seen.add(url);
    urls.push(url);
  }
  return urls;
}

export function computeSampleLinkedInUrlStats(
  prospects: Prospect[],
  session: Session,
): {
  sampleQualified: number;
  urlsResolved: number;
  urlsUnresolved: number;
  urlsNotAttempted: number;
} {
  const sample = prospects.slice(0, CALIBRATION_SAMPLE_SIZE);
  const qualified = filterQualifiedProspectsForExport(sample, session);
  let urlsResolved = 0;
  let urlsUnresolved = 0;
  let urlsNotAttempted = 0;
  for (const p of qualified) {
    if (p.linkedinUrl && p.linkedinUrlStatus === 'resolved') {
      urlsResolved += 1;
    } else if (p.linkedinUrlStatus === 'unresolved') {
      urlsUnresolved += 1;
    } else if (!p.linkedinUrl || p.linkedinUrlStatus === 'not_attempted') {
      urlsNotAttempted += 1;
    } else if (p.linkedinUrl) {
      urlsResolved += 1;
    }
  }
  return {
    sampleQualified: qualified.length,
    urlsResolved,
    urlsUnresolved,
    urlsNotAttempted,
  };
}

export function applyHarvestScan(
  workflow: PersistedCalibrationWorkflow,
  scanned: ProspectSnippet[],
  pageSignals?: BuildPageSignals,
): PersistedCalibrationWorkflow {
  const merged = mergeScannedProspects(workflow, scanned);
  const { addedCount, ...mergedFields } = merged;
  let next: PersistedCalibrationWorkflow = {
    ...mergedFields,
    harvestIteration: (workflow.harvestIteration ?? 0) + 1,
    pendingPostScrollScan: false,
  };
  if (workflow.pendingPostScrollScan && pageSignals) {
    const scrollSignals: HarvestScrollSignals = {
      actuallyAtBottom: pageSignals.scrollNearBottom,
      scrollHeight: pageSignals.scrollMetrics.scrollHeight,
      distanceFromBottom: pageSignals.scrollMetrics.distanceFromBottom,
    };
    next = recordPostScrollScan(next, addedCount, scrollSignals);
  } else if (!workflow.pendingPostScrollScan && pageSignals) {
    next = {
      ...next,
      lastScrollHeight: pageSignals.scrollMetrics.scrollHeight,
    };
  }
  if (
    workflow.phase === 'harvesting' &&
    shouldCompleteHarvest(next)
  ) {
    next = {
      ...next,
      phase: 'first_pass',
      harvestStatus: harvestCompletionStatus(next),
    };
  }
  if (pageSignals) {
    const uniqueVisible = new Set(
      scanned.map((s) => s.profileUrl).filter(Boolean),
    ).size;
    console.log(
      '[harvest]\n' +
        formatHarvestDebugLog({
          iteration: next.harvestIteration,
          renderedCards: uniqueVisible,
          uniqueProspectsOnPage: next.harvestedProspects.length,
          scrollTop: pageSignals.scrollMetrics.scrollTop,
          scrollHeight: pageSignals.scrollMetrics.scrollHeight,
          clientHeight: pageSignals.scrollMetrics.clientHeight,
          distanceFromBottom: pageSignals.scrollMetrics.distanceFromBottom,
          newProspectsThisCycle: addedCount,
          paginationExists: pageSignals.paginationExists,
          paginationVisible: pageSignals.paginationVisible,
          actuallyAtBottom: isActuallyAtBottom(
            pageSignals.scrollMetrics.distanceFromBottom,
          ),
          noGrowthCycles: next.consecutiveNoGrowthAfterScroll,
          noScrollGrowthCycles: next.consecutiveNoScrollGrowthAfterScroll,
          pageExhausted: next.pageExhausted,
        }),
    );
  }

  return next;
}

export function effectiveDecision(prospect: Prospect): QualificationDecision {
  if (prospect.finalQualification) {
    return prospect.finalQualification.decision;
  }
  return firstPassDisplay(prospect).decision;
}

export function computeFirstPassCounts(
  prospects: Prospect[],
): CalibrationFirstPassCounts {
  let qualified = 0;
  let needsMoreContext = 0;
  let rejected = 0;
  for (const p of prospects) {
    const d = firstPassDisplay(p).decision;
    if (d === 'qualified') qualified += 1;
    else if (d === 'needs_more_context') needsMoreContext += 1;
    else if (d === 'rejected') rejected += 1;
  }
  return { qualified, needsMoreContext, rejected };
}

export function buildUnresolvedQueue(prospects: Prospect[]): string[] {
  return prospects
    .filter((p) => firstPassDisplay(p).decision === 'needs_more_context')
    .map((p) => p.profileUrl);
}

export function computeCalibrationFinalCounts(
  prospects: Prospect[],
): CalibrationFinalCounts {
  let qualified = 0;
  let maybe = 0;
  let rejected = 0;
  for (const p of prospects) {
    const result = effectiveQualificationResult(p);
    if (isCountedAsQualified(result)) qualified += 1;
    else if (isCountedAsRejected(result)) rejected += 1;
    else if (isCountedAsMaybe(result)) maybe += 1;
  }
  return {
    checked: prospects.length,
    qualified,
    maybe,
    rejected,
  };
}

export function computeFinalYieldPct(counts: CalibrationFinalCounts): number {
  if (counts.checked === 0) return 0;
  return computeYield(counts.qualified, counts.checked);
}

export function sessionCountsFromFinal(
  counts: CalibrationFinalCounts,
): Pick<
  Session,
  'checked' | 'qualified' | 'rejected' | 'maybe' | 'yieldPct'
> {
  return {
    checked: counts.checked,
    qualified: counts.qualified,
    rejected: counts.rejected,
    maybe: counts.maybe,
    yieldPct: computeFinalYieldPct(counts),
  };
}

export function beginResolutionPhase(
  workflow: PersistedCalibrationWorkflow,
  prospects: Prospect[],
  searchUrl: string | null,
): PersistedCalibrationWorkflow {
  const sample = prospects
    .slice(0, CALIBRATION_SAMPLE_SIZE)
    .map((p) => p.profileUrl);
  const firstPassCounts = computeFirstPassCounts(
    prospects.slice(0, CALIBRATION_SAMPLE_SIZE),
  );
  const unresolvedQueue = buildUnresolvedQueue(
    prospects.slice(0, CALIBRATION_SAMPLE_SIZE),
  );
  return {
    ...workflow,
    phase: unresolvedQueue.length > 0 ? 'resolving' : 'complete',
    searchUrl: searchUrl ?? workflow.searchUrl,
    sampleProfileUrls: sample,
    unresolvedQueue,
    resolveCursor: 0,
    failedProfileUrls: [],
    inspectingProfileUrl: null,
    inspectingName: null,
    firstPassCounts,
    finalCounts: null,
    finalYieldPct: null,
  };
}

export function advanceAfterFailedResolve(
  workflow: PersistedCalibrationWorkflow,
  profileUrl: string,
): PersistedCalibrationWorkflow {
  return {
    ...workflow,
    failedProfileUrls: [...workflow.failedProfileUrls, profileUrl],
    resolveCursor: workflow.resolveCursor + 1,
    inspectingProfileUrl: null,
    inspectingName: null,
  };
}

export function advanceAfterSuccessfulResolve(
  workflow: PersistedCalibrationWorkflow,
): PersistedCalibrationWorkflow {
  return {
    ...workflow,
    resolveCursor: workflow.resolveCursor + 1,
    inspectingProfileUrl: null,
    inspectingName: null,
  };
}

export function finishContextResolutionPhase(
  workflow: PersistedCalibrationWorkflow,
  prospects: Prospect[],
  session: Session,
): PersistedCalibrationWorkflow {
  const finalCounts = computeCalibrationFinalCounts(
    prospects.slice(0, CALIBRATION_SAMPLE_SIZE),
  );
  const sampleLinkedInUrlQueue = buildSampleLinkedInUrlQueue(prospects, session);
  const hasLinkedInWork = sampleLinkedInUrlQueue.length > 0;
  return {
    ...workflow,
    phase: hasLinkedInWork ? 'resolving_linkedin_urls' : 'complete',
    finalCounts,
    finalYieldPct: computeFinalYieldPct(finalCounts),
    inspectingProfileUrl: null,
    inspectingName: null,
    sampleLinkedInUrlQueue,
    sampleLinkedInUrlCursor: 0,
    sampleLinkedInFailedUrls: [],
  };
}

/** @deprecated use finishContextResolutionPhase */
export function finishResolutionPhase(
  workflow: PersistedCalibrationWorkflow,
  prospects: Prospect[],
): PersistedCalibrationWorkflow {
  const finalCounts = computeCalibrationFinalCounts(
    prospects.slice(0, CALIBRATION_SAMPLE_SIZE),
  );
  return {
    ...workflow,
    phase: 'complete',
    finalCounts,
    finalYieldPct: computeFinalYieldPct(finalCounts),
    inspectingProfileUrl: null,
    inspectingName: null,
  };
}

export function advanceAfterSampleLinkedInUrlResolve(
  workflow: PersistedCalibrationWorkflow,
  profileUrl: string,
  success: boolean,
): PersistedCalibrationWorkflow {
  const nextCursor = workflow.sampleLinkedInUrlCursor + 1;
  const done = nextCursor >= workflow.sampleLinkedInUrlQueue.length;
  return {
    ...workflow,
    sampleLinkedInUrlCursor: nextCursor,
    phase: done ? 'complete' : 'resolving_linkedin_urls',
    sampleLinkedInFailedUrls: success
      ? workflow.sampleLinkedInFailedUrls
      : [...workflow.sampleLinkedInFailedUrls, profileUrl],
    inspectingProfileUrl: null,
    inspectingName: null,
  };
}

export function buildCalibrationUiState(
  session: Session,
  workflow: PersistedCalibrationWorkflow | null,
  sampleProspects: Prospect[] = [],
): CalibrationUiState | null {
  if (!workflow || workflow.sessionId !== session.id) return null;
  const harvestTarget = workflow.targetCount;
  const firstPassTotal = Math.min(
    workflow.harvestedProspects.length || harvestTarget,
    harvestTarget,
  );
  const harvestProgress = workflow.harvestedProspects.length;
  const harvestLoadingMore =
    workflow.phase === 'harvesting' &&
    harvestProgress < harvestTarget &&
    workflow.harvestStatus === 'active' &&
    !workflow.pageExhausted;

  const linkedInStats = computeSampleLinkedInUrlStats(sampleProspects, session);

  return {
    workflowPhase: mapCalibrationUiPhase(workflow.phase),
    harvestProgress,
    harvestTarget,
    pageExhausted: workflow.pageExhausted,
    harvestLoadingMore,
    harvestStatus: workflow.harvestStatus,
    scrollAttempts: workflow.scrollAttempts,
    successfulScrolls: workflow.successfulScrolls,
    lastScanNewCount: workflow.lastScanNewCount,
    firstPassProgress: Math.min(session.calibrationProcessed, firstPassTotal),
    firstPassTotal,
    firstPassCounts: workflow.firstPassCounts,
    resolvingProgress: workflow.resolveCursor,
    resolvingTotal: workflow.unresolvedQueue.length,
    sampleLinkedInResolvingProgress: workflow.sampleLinkedInUrlCursor,
    sampleLinkedInResolvingTotal: workflow.sampleLinkedInUrlQueue.length,
    inspectingName: workflow.inspectingName,
    finalCounts: workflow.finalCounts,
    finalYieldPct: workflow.finalYieldPct,
    sampleComplete: workflow.phase === 'complete',
    sampleLinkedInStats: linkedInStats,
  };
}

/** Pure restore check for tests — merges persisted workflow with session counters. */
export function restoreWorkflowProgress(
  workflow: PersistedCalibrationWorkflow,
  sessionCalibrationProcessed: number,
): PersistedCalibrationWorkflow {
  return {
    ...workflow,
    sampleProfileUrls: workflow.sampleProfileUrls.slice(0, CALIBRATION_SAMPLE_SIZE),
  };
}
