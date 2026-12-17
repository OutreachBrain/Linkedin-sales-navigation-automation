import { normalizeCanonicalProfileUrl } from './sales-nav/canonical-profile-url';
import {
  evaluateStablePageExhaustion,
  type HarvestScrollSignals,
} from './sales-nav/harvest-page-exhaustion';
import type { BuildUiState, ProspectSnippet } from './types';

export type BuildState =
  | 'idle'
  | 'returning_to_search'
  | 'waiting_for_search_dom'
  | 'harvesting_page'
  | 'resolving_page_queue'
  | 'page_complete'
  | 'navigating_to_next_page'
  | 'waiting_for_next_page'
  | 'target_reached'
  | 'search_exhausted'
  | 'paused'
  | 'error';

export const BUILD_SEARCH_READINESS_ATTEMPTS = 3;

export type BuildHarvestStatus = 'active' | 'scroll_failed';

export interface BuildPageQueueItem {
  profileUrl: string;
  searchPageNumber: number;
}

export interface BuildPageCounts {
  discovered: number;
  qualified: number;
  rejected: number;
  needsReview: number;
}

export interface PersistedBuildWorkflow {
  sessionId: string;
  mode: 'build';
  buildState: BuildState;
  currentSearchPage: number;
  originalSearchUrl: string | null;
  currentPageUrl: string | null;
  processedProfileIds: string[];
  currentPageProspectIds: string[];
  currentPageNeedsContextQueue: BuildPageQueueItem[];
  currentResolutionIndex: number;
  currentPageEndReached: boolean;
  paginationDetected: boolean;
  scrollAttempts: number;
  successfulScrolls: number;
  consecutiveNoGrowthAfterScroll: number;
  consecutiveNoScrollGrowthAfterScroll: number;
  pendingPostScrollScan: boolean;
  harvestStatus: BuildHarvestStatus;
  lastScanNewCount: number;
  pageCounts: BuildPageCounts;
  inspectingProfileUrl: string | null;
  inspectingName: string | null;
  searchReadinessAttempts: number;
  searchReadinessLog: string[];
  lastReadinessCardCount: number | null;
  paginationExists: boolean;
  lastVisibleCardCount: number;
  lastAlreadyProcessedVisible: number;
  lastScrollContainerHint: string;
  lastDistanceFromBottom: number | null;
  lastAtBottom: boolean;
  lastPaginationReached: boolean;
  searchDomReady: boolean;
  lastScrollTop: number;
  lastClientHeight: number;
  lastScrollHeight: number;
  /** Snapshot before clicking Sales Nav “Next” (multi-page). */
  beforeNextPageNumber: number | null;
  beforeNextPageUrl: string | null;
  beforeNextVisibleProspectIds: string[];
  nextPageConfirmAttempts: number;
  lastNextPageEnabled: boolean;
  pagesProcessed: number;
}

export function appendBuildReadinessLog(
  workflow: PersistedBuildWorkflow,
  line: string,
): PersistedBuildWorkflow {
  return {
    ...workflow,
    searchReadinessLog: [...(workflow.searchReadinessLog ?? []), line],
  };
}

export function createBuildWorkflow(
  sessionId: string,
  opts: {
    originalSearchUrl: string | null;
    processedProfileIds: string[];
    currentSearchPage?: number;
  },
): PersistedBuildWorkflow {
  return {
    sessionId,
    mode: 'build',
    buildState: 'returning_to_search',
    currentSearchPage: opts.currentSearchPage ?? 1,
    originalSearchUrl: opts.originalSearchUrl,
    currentPageUrl: null,
    processedProfileIds: [...opts.processedProfileIds],
    currentPageProspectIds: [],
    currentPageNeedsContextQueue: [],
    currentResolutionIndex: 0,
    currentPageEndReached: false,
    paginationDetected: false,
    scrollAttempts: 0,
    successfulScrolls: 0,
    consecutiveNoGrowthAfterScroll: 0,
    consecutiveNoScrollGrowthAfterScroll: 0,
    pendingPostScrollScan: false,
    harvestStatus: 'active',
    lastScanNewCount: 0,
    pageCounts: {
      discovered: 0,
      qualified: 0,
      rejected: 0,
      needsReview: 0,
    },
    inspectingProfileUrl: null,
    inspectingName: null,
    searchReadinessAttempts: 0,
    searchReadinessLog: [],
    lastReadinessCardCount: null,
    paginationExists: false,
    lastVisibleCardCount: 0,
    lastAlreadyProcessedVisible: 0,
    lastScrollContainerHint: '',
    lastDistanceFromBottom: null,
    lastAtBottom: false,
    lastPaginationReached: false,
    searchDomReady: false,
    lastScrollTop: 0,
    lastClientHeight: 0,
    lastScrollHeight: 0,
    beforeNextPageNumber: null,
    beforeNextPageUrl: null,
    beforeNextVisibleProspectIds: [],
    nextPageConfirmAttempts: 0,
    lastNextPageEnabled: false,
    pagesProcessed: 0,
  };
}

export function applyHarvestScanSnapshot(
  workflow: PersistedBuildWorkflow,
  scanned: ProspectSnippet[],
  signals: {
    paginationExists: boolean;
    paginationReached: boolean;
    scrollNearBottom: boolean;
    scrollMetrics: {
      scrollContainer: string;
      scrollTop: number;
      clientHeight: number;
      scrollHeight: number;
      distanceFromBottom: number;
      atBottom: boolean;
    };
  },
): PersistedBuildWorkflow {
  const stats = scanVisibleHarvestStats(workflow, scanned);
  return {
    ...workflow,
    paginationExists: signals.paginationExists,
    lastPaginationReached: signals.paginationReached,
    lastAtBottom: signals.scrollMetrics.atBottom,
    lastDistanceFromBottom: signals.scrollMetrics.distanceFromBottom,
    lastScrollContainerHint: signals.scrollMetrics.scrollContainer,
    lastScrollTop: signals.scrollMetrics.scrollTop,
    lastClientHeight: signals.scrollMetrics.clientHeight,
    lastScrollHeight: signals.scrollMetrics.scrollHeight,
    lastVisibleCardCount: stats.visibleCards,
    lastAlreadyProcessedVisible: stats.alreadyProcessed,
  };
}

export function scanVisibleHarvestStats(
  workflow: PersistedBuildWorkflow,
  scanned: ProspectSnippet[],
): {
  visibleCards: number;
  alreadyProcessed: number;
  newProspects: number;
} {
  const known = processedSet(workflow);
  const urls = scanned.map((s) => normalizeCanonicalProfileUrl(s.profileUrl));
  const uniqueVisible = new Set(urls.filter(Boolean));
  let alreadyProcessed = 0;
  for (const url of uniqueVisible) {
    if (known.has(url)) alreadyProcessed += 1;
  }
  const newProspects = filterUnprocessedSnippets(workflow, scanned).length;
  return {
    visibleCards: uniqueVisible.size,
    alreadyProcessed,
    newProspects,
  };
}

export function processedSet(workflow: PersistedBuildWorkflow): Set<string> {
  return new Set(workflow.processedProfileIds);
}

export function filterUnprocessedSnippets(
  workflow: PersistedBuildWorkflow,
  scanned: ProspectSnippet[],
): ProspectSnippet[] {
  const known = processedSet(workflow);
  const out: ProspectSnippet[] = [];
  const seen = new Set<string>();
  for (const raw of scanned) {
    const profileUrl = normalizeCanonicalProfileUrl(raw.profileUrl);
    if (!profileUrl || known.has(profileUrl) || seen.has(profileUrl)) continue;
    seen.add(profileUrl);
    out.push({ ...raw, profileUrl });
  }
  return out;
}

export function recordBuildPostScrollScan(
  workflow: PersistedBuildWorkflow,
  newProcessedCount: number,
  signals: HarvestScrollSignals,
): PersistedBuildWorkflow {
  const scrollHeightGrew = signals.scrollHeight > workflow.lastScrollHeight + 2;
  const consecutiveNoGrowthAfterScroll =
    newProcessedCount === 0
      ? workflow.consecutiveNoGrowthAfterScroll + 1
      : 0;
  let consecutiveNoScrollGrowthAfterScroll =
    workflow.consecutiveNoScrollGrowthAfterScroll;
  if (signals.actuallyAtBottom) {
    consecutiveNoScrollGrowthAfterScroll = scrollHeightGrew
      ? 0
      : consecutiveNoScrollGrowthAfterScroll + 1;
  } else {
    consecutiveNoScrollGrowthAfterScroll = 0;
  }
  return {
    ...workflow,
    consecutiveNoGrowthAfterScroll,
    consecutiveNoScrollGrowthAfterScroll,
    lastScrollHeight: signals.scrollHeight,
    lastScanNewCount: newProcessedCount,
    pendingPostScrollScan: false,
  };
}

export type PageHarvestStopReason = 'pagination' | 'exhausted' | null;

export function shouldStopPageHarvest(
  workflow: PersistedBuildWorkflow,
  signals: {
    paginationReached: boolean;
    scrollNearBottom: boolean;
  },
): { stop: boolean; reason: PageHarvestStopReason } {
  if (signals.paginationReached) {
    return { stop: true, reason: 'pagination' };
  }
  const exhausted = evaluateStablePageExhaustion(
    workflow.consecutiveNoGrowthAfterScroll,
    workflow.consecutiveNoScrollGrowthAfterScroll,
    signals.scrollNearBottom,
  );
  if (workflow.successfulScrolls > 0 && exhausted) {
    return { stop: true, reason: 'exhausted' };
  }
  return { stop: false, reason: null };
}

export function markPageHarvestEnded(
  workflow: PersistedBuildWorkflow,
  reason: PageHarvestStopReason,
): PersistedBuildWorkflow {
  const toComplete =
    workflow.currentPageNeedsContextQueue.length === 0;
  return {
    ...workflow,
    currentPageEndReached: true,
    paginationDetected: reason === 'pagination',
    lastPaginationReached: reason === 'pagination',
    buildState: toComplete ? 'page_complete' : 'resolving_page_queue',
    pagesProcessed: toComplete
      ? workflow.pagesProcessed + 1
      : workflow.pagesProcessed,
  };
}

export function markProspectAlreadyProcessed(
  workflow: PersistedBuildWorkflow,
  profileUrl: string,
): PersistedBuildWorkflow {
  const url = normalizeCanonicalProfileUrl(profileUrl);
  if (workflow.processedProfileIds.includes(url)) return workflow;
  return {
    ...workflow,
    processedProfileIds: [...workflow.processedProfileIds, url],
  };
}

export function transitionAfterFirstPass(
  workflow: PersistedBuildWorkflow,
  profileUrl: string,
  decision: string,
): PersistedBuildWorkflow {
  const url = normalizeCanonicalProfileUrl(profileUrl);
  const processedProfileIds = workflow.processedProfileIds.includes(url)
    ? workflow.processedProfileIds
    : [...workflow.processedProfileIds, url];
  const currentPageProspectIds = workflow.currentPageProspectIds.includes(url)
    ? workflow.currentPageProspectIds
    : [...workflow.currentPageProspectIds, url];

  let pageCounts = { ...workflow.pageCounts, discovered: currentPageProspectIds.length };
  let queue = workflow.currentPageNeedsContextQueue;

  if (decision === 'qualified') {
    pageCounts = { ...pageCounts, qualified: pageCounts.qualified + 1 };
  } else if (decision === 'rejected') {
    pageCounts = { ...pageCounts, rejected: pageCounts.rejected + 1 };
  } else if (decision === 'needs_more_context') {
    pageCounts = { ...pageCounts, needsReview: pageCounts.needsReview + 1 };
    if (!queue.some((q) => q.profileUrl === url)) {
      queue = [
        ...queue,
        { profileUrl: url, searchPageNumber: workflow.currentSearchPage },
      ];
    }
  }

  return {
    ...workflow,
    processedProfileIds,
    currentPageProspectIds,
    currentPageNeedsContextQueue: queue,
    pageCounts,
  };
}

export function buildBuildUiState(
  workflow: PersistedBuildWorkflow | null,
  session?: {
    targetCount: number;
    qualified: number;
    checked: number;
    maybe: number;
    rejected: number;
  } | null,
): BuildUiState | null {
  if (!workflow) return null;
  const scanning =
    workflow.buildState === 'harvesting_page' &&
    workflow.harvestStatus === 'active' &&
    !workflow.currentPageEndReached;
  const resolving = workflow.buildState === 'resolving_page_queue';
  const targetQualified = session?.targetCount ?? 0;
  const finalQualifiedCount = session?.qualified ?? 0;

  return {
    buildState: workflow.buildState,
    currentSearchPage: workflow.currentSearchPage,
    targetQualified,
    finalQualifiedCount,
    sessionChecked: session?.checked ?? 0,
    sessionMaybe: session?.maybe ?? 0,
    sessionRejected: session?.rejected ?? 0,
    pagesProcessed: workflow.pagesProcessed,
    pageCounts: workflow.pageCounts,
    returningToSearch: workflow.buildState === 'returning_to_search',
    waitingForSearchDom: workflow.buildState === 'waiting_for_search_dom',
    searchReadinessLog: workflow.searchReadinessLog ?? [],
    lastReadinessCardCount: workflow.lastReadinessCardCount,
    scanningCurrentPage: scanning,
    loadingMoreProspects:
      scanning &&
      !workflow.currentPageEndReached &&
      (workflow.successfulScrolls > 0 || workflow.lastScanNewCount === 0),
    currentPageScanned:
      workflow.currentPageEndReached && workflow.buildState !== 'page_complete',
    endOfPageReached: workflow.currentPageEndReached,
    resolvingProgress: workflow.currentResolutionIndex,
    resolvingTotal: workflow.currentPageNeedsContextQueue.length,
    inspectingName: workflow.inspectingName,
    paginationDetected: workflow.paginationDetected,
    paginationExists: workflow.paginationExists,
    paginationReached: workflow.lastPaginationReached,
    pageComplete: workflow.buildState === 'page_complete',
    targetReached: workflow.buildState === 'target_reached',
    searchExhausted: workflow.buildState === 'search_exhausted',
    loadingNextPage:
      workflow.buildState === 'navigating_to_next_page' ||
      workflow.buildState === 'waiting_for_next_page',
    scrollAttempts: workflow.scrollAttempts,
    successfulScrolls: workflow.successfulScrolls,
    lastScanNewCount: workflow.lastScanNewCount,
    harvestStatus: workflow.harvestStatus,
    searchDomReady: workflow.searchDomReady,
    visibleCards: workflow.lastVisibleCardCount,
    alreadyProcessedVisible: workflow.lastAlreadyProcessedVisible,
    scrollContainerHint: workflow.lastScrollContainerHint,
    distanceFromBottom: workflow.lastDistanceFromBottom,
    atBottom: workflow.lastAtBottom,
    harvestDebug: {
      searchDomReady: workflow.searchDomReady,
      visibleCards: workflow.lastVisibleCardCount,
      knownOnPage: workflow.pageCounts.discovered,
      newCards: workflow.lastScanNewCount,
      paginationExists: workflow.paginationExists,
      paginationVisible: workflow.lastPaginationReached,
      scrollContainer: workflow.lastScrollContainerHint,
      scrollTop: workflow.lastScrollTop,
      clientHeight: workflow.lastClientHeight,
      scrollHeight: workflow.lastScrollHeight,
      distanceFromBottom: workflow.lastDistanceFromBottom,
      atBottom: workflow.lastAtBottom,
      scrollAttempts: workflow.scrollAttempts,
      successfulScrolls: workflow.successfulScrolls,
    },
  };
}

/** Pure helper for tests — restore persisted build progress. */
export function restoreBuildWorkflowProgress(
  workflow: PersistedBuildWorkflow,
): PersistedBuildWorkflow {
  return {
    ...workflow,
    currentResolutionIndex: Math.min(
      workflow.currentResolutionIndex,
      workflow.currentPageNeedsContextQueue.length,
    ),
  };
}
