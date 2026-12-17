import type { PersistedBuildWorkflow } from './build-workflow';
import type { PageTransitionSnapshot } from './sales-nav/pagination-navigation';

export const BUILD_NEXT_PAGE_CONFIRM_ATTEMPTS = 3;
export const NEXT_PAGE_POLL_INTERVAL_MS = 400;
export const NEXT_PAGE_TRANSITION_TIMEOUT_MS = 20_000;

/** Overlap ratio below this ⇒ treat visible IDs as a new results page. */
export const PAGE_ID_CHANGE_OVERLAP_THRESHOLD = 0.5;

export function isBuildTargetReached(
  finalQualifiedCount: number,
  targetQualified: number,
): boolean {
  return targetQualified > 0 && finalQualifiedCount >= targetQualified;
}

export function prospectIdsMateriallyChanged(
  before: string[],
  after: string[],
): boolean {
  const setA = new Set(before.filter(Boolean));
  const setB = new Set(after.filter(Boolean));
  if (setB.size === 0) return false;
  if (setA.size === 0) return setB.size > 0;
  let overlap = 0;
  for (const id of setB) {
    if (setA.has(id)) overlap += 1;
  }
  const minSize = Math.min(setA.size, setB.size);
  return overlap / minSize < PAGE_ID_CHANGE_OVERLAP_THRESHOLD;
}

export function hasResultsPageTransitioned(
  before: PageTransitionSnapshot,
  after: PageTransitionSnapshot,
): boolean {
  if (before.pageUrl && after.pageUrl && before.pageUrl !== after.pageUrl) {
    return true;
  }
  if (
    before.pageNumber != null &&
    after.pageNumber != null &&
    before.pageNumber !== after.pageNumber
  ) {
    return true;
  }
  return prospectIdsMateriallyChanged(
    before.visibleProspectIds,
    after.visibleProspectIds,
  );
}

export function resetPageLocalState(
  workflow: PersistedBuildWorkflow,
  nextPageNumber: number,
  pageUrl: string | null,
): PersistedBuildWorkflow {
  return {
    ...workflow,
    currentSearchPage: nextPageNumber,
    currentPageUrl: pageUrl,
    currentPageProspectIds: [],
    currentPageNeedsContextQueue: [],
    currentResolutionIndex: 0,
    currentPageEndReached: false,
    paginationDetected: false,
    lastPaginationReached: false,
    paginationExists: false,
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
    searchDomReady: false,
    lastVisibleCardCount: 0,
    lastAlreadyProcessedVisible: 0,
    nextPageConfirmAttempts: 0,
    beforeNextPageNumber: null,
    beforeNextPageUrl: null,
    beforeNextVisibleProspectIds: [],
  };
}

export type PostPageDecision =
  | { action: 'target_reached' }
  | { action: 'search_exhausted' }
  | { action: 'go_next'; nextPageEnabled: boolean };

export function decideAfterPageComplete(
  finalQualifiedCount: number,
  targetQualified: number,
  nextPageEnabled: boolean,
): PostPageDecision {
  if (isBuildTargetReached(finalQualifiedCount, targetQualified)) {
    return { action: 'target_reached' };
  }
  if (!nextPageEnabled) {
    return { action: 'search_exhausted' };
  }
  return { action: 'go_next', nextPageEnabled: true };
}
