import { SCROLL_BOTTOM_THRESHOLD_PX } from './pagination';
import type { BuildPageSignals } from './pagination';
import type { ScrollSearchResultsResult } from './scroll-search-results';

export const SCROLL_MAX_RETRIES = 4;

export interface ScrollWithRetryDeps {
  scrollOnce: () => Promise<ScrollSearchResultsResult>;
  getPageSignals: () => Promise<BuildPageSignals | null>;
  sleep?: (ms: number) => Promise<void>;
}

export interface ScrollWithRetryResult {
  scroll: ScrollSearchResultsResult | null;
  moved: boolean;
  /** True when list is at bottom / pagination reached — treat as page done, not failure. */
  pageExhausted: boolean;
  attempts: number;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/** Strong signal: pagination footer is in view. Safe to stop early. */
function isPaginationExhausted(signals: BuildPageSignals | null): boolean {
  return signals?.paginationReached === true;
}

/** Soft signal: metrics claim near bottom (can be false on wrong container). */
function isNearBottom(signals: BuildPageSignals | null): boolean {
  if (!signals) return false;
  if (signals.scrollNearBottom) return true;
  return signals.scrollMetrics.distanceFromBottom <= SCROLL_BOTTOM_THRESHOLD_PX;
}

function logScrollAttempt(
  attempt: number,
  scroll: ScrollSearchResultsResult,
  signals: BuildPageSignals | null,
): void {
  console.log('[scroll-retry]', {
    attempt: attempt + 1,
    method: scroll.method,
    scrollTarget: scroll.scrollTarget,
    beforeScrollTop: scroll.beforeScrollTop,
    afterScrollTop: scroll.afterScrollTop,
    moved: scroll.moved,
    distanceFromBottom: signals?.scrollMetrics.distanceFromBottom ?? null,
    paginationReached: signals?.paginationReached ?? null,
    atBottom: signals?.scrollNearBottom ?? null,
  });
}

/**
 * Retry Sales Nav list scroll up to SCROLL_MAX_RETRIES times.
 *
 * - Early pageExhausted only when pagination is reached (strong signal).
 * - Near-bottom alone does NOT short-circuit on the first no-move (avoids
 *   stopping after the initial ~15 visible cards when metrics are wrong).
 * - After all retries: still near-bottom / pagination → pageExhausted;
 *   still mid-list → failure (caller pauses).
 */
export async function scrollSearchResultsWithRetry(
  deps: ScrollWithRetryDeps,
): Promise<ScrollWithRetryResult> {
  const sleep = deps.sleep ?? defaultSleep;
  let lastScroll: ScrollSearchResultsResult | null = null;
  let attempts = 0;

  for (let attempt = 0; attempt < SCROLL_MAX_RETRIES; attempt++) {
    attempts = attempt + 1;
    const scroll = await deps.scrollOnce();
    lastScroll = scroll;

    let signals: BuildPageSignals | null = null;
    try {
      signals = await deps.getPageSignals();
    } catch {
      signals = null;
    }
    logScrollAttempt(attempt, scroll, signals);

    if (scroll.moved) {
      return {
        scroll,
        moved: true,
        pageExhausted: false,
        attempts,
      };
    }

    // Only short-circuit early for pagination-in-view (not soft at-bottom).
    if (isPaginationExhausted(signals)) {
      return {
        scroll,
        moved: false,
        pageExhausted: true,
        attempts,
      };
    }

    if (attempt === SCROLL_MAX_RETRIES - 1) break;
    await sleep(600 * (attempt + 1));
  }

  let finalSignals: BuildPageSignals | null = null;
  try {
    finalSignals = await deps.getPageSignals();
  } catch {
    finalSignals = null;
  }

  const pageExhausted =
    isPaginationExhausted(finalSignals) || isNearBottom(finalSignals);

  return {
    scroll: lastScroll,
    moved: false,
    pageExhausted,
    attempts,
  };
}
