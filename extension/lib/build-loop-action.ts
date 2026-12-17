import type { BuildState } from './build-workflow';

export type BuildLoopAction =
  | 'finish_target'
  | 'finish_exhausted'
  | 'process_prospect'
  | 'continue_harvest'
  | 'resolve_profile'
  | 'page_complete'
  | 'click_next'
  | 'wait_next_page'
  | 'return_to_search'
  | 'wait_search_dom'
  | 'noop';

export interface BuildLoopDecisionInput {
  targetReached: boolean;
  unprocessedOnPage: number;
  pendingResolutionCount: number;
  pageFullyHarvested: boolean;
  nextPageEnabled: boolean;
  buildState: BuildState;
}

/** Pure decision tree for post-calibration build (page harvest + pagination). */
export function selectBuildLoopAction(
  input: BuildLoopDecisionInput,
): BuildLoopAction {
  if (input.targetReached) {
    return 'finish_target';
  }

  switch (input.buildState) {
    case 'returning_to_search':
      return 'return_to_search';
    case 'waiting_for_search_dom':
      return 'wait_search_dom';
    case 'harvesting_page':
      if (input.unprocessedOnPage > 0) {
        return 'process_prospect';
      }
      if (!input.pageFullyHarvested) {
        return 'continue_harvest';
      }
      if (input.pendingResolutionCount > 0) {
        return 'resolve_profile';
      }
      return 'page_complete';
    case 'resolving_page_queue':
      if (input.pendingResolutionCount > 0) {
        return 'resolve_profile';
      }
      return 'page_complete';
    case 'page_complete':
      return input.nextPageEnabled ? 'click_next' : 'finish_exhausted';
    case 'navigating_to_next_page':
      return 'click_next';
    case 'waiting_for_next_page':
      return 'wait_next_page';
    case 'target_reached':
      return 'finish_target';
    case 'search_exhausted':
      return 'finish_exhausted';
    default:
      return 'noop';
  }
}

export interface BuildLoopDebugSnapshot {
  currentPage: number;
  pageHarvested: boolean;
  unprocessedProspects: number;
  pendingProfileQueue: number;
  atBottom: boolean;
  paginationReached: boolean;
  nextExists: boolean;
  nextEnabled: boolean;
  targetReached: boolean;
  buildState: BuildState;
  action: BuildLoopAction;
}

export function buildLoopDebugSnapshot(
  wf: {
    currentSearchPage: number;
    currentPageEndReached: boolean;
    lastAtBottom: boolean;
    lastPaginationReached: boolean;
    paginationExists: boolean;
    lastNextPageEnabled: boolean;
    buildState: BuildState;
    currentPageNeedsContextQueue: unknown[];
    currentResolutionIndex: number;
  },
  unprocessedOnPage: number,
  targetReached: boolean,
): BuildLoopDebugSnapshot {
  const pending = Math.max(
    0,
    wf.currentPageNeedsContextQueue.length - wf.currentResolutionIndex,
  );
  const input: BuildLoopDecisionInput = {
    targetReached,
    unprocessedOnPage,
    pendingResolutionCount: pending,
    pageFullyHarvested: wf.currentPageEndReached,
    nextPageEnabled: wf.lastNextPageEnabled,
    buildState: wf.buildState,
  };
  const action = selectBuildLoopAction(input);
  return {
    currentPage: wf.currentSearchPage,
    pageHarvested: wf.currentPageEndReached,
    unprocessedProspects: unprocessedOnPage,
    pendingProfileQueue: pending,
    atBottom: wf.lastAtBottom,
    paginationReached: wf.lastPaginationReached,
    nextExists: wf.paginationExists,
    nextEnabled: wf.lastNextPageEnabled,
    targetReached,
    buildState: wf.buildState,
    action,
  };
}

export function logBuildLoopDebug(snapshot: BuildLoopDebugSnapshot): void {
  console.log('[build-loop]', {
    currentPage: snapshot.currentPage,
    pageHarvested: snapshot.pageHarvested,
    unprocessedProspects: snapshot.unprocessedProspects,
    pendingProfileQueue: snapshot.pendingProfileQueue,
    atBottom: snapshot.atBottom,
    paginationReached: snapshot.paginationReached,
    nextExists: snapshot.nextExists,
    nextEnabled: snapshot.nextEnabled,
    targetReached: snapshot.targetReached,
    actionSelected: snapshot.action,
    buildState: snapshot.buildState,
  });
}

export function logPageTransitionDebug(opts: {
  previousPageIdentity: {
    pageNumber: number | null;
    pageUrl: string | null;
    visibleLeadIds: string[];
  };
  newPageIdentity: {
    pageNumber: number | null;
    pageUrl: string | null;
    visibleLeadIds: string[];
  };
  pageChangeConfirmed: boolean;
}): void {
  console.log('[build-loop:page-transition]', opts);
}
