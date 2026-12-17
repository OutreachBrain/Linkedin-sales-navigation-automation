import { SCROLL_BOTTOM_THRESHOLD_PX } from './pagination';

/** Consecutive post-scroll cycles required while at bottom before page exhaustion. */
export const HARVEST_STABLE_CYCLES_REQUIRED = 2;

export interface HarvestScrollSignals {
  actuallyAtBottom: boolean;
  scrollHeight: number;
  distanceFromBottom: number;
}

export function isActuallyAtBottom(
  distanceFromBottom: number,
  thresholdPx: number = SCROLL_BOTTOM_THRESHOLD_PX,
): boolean {
  return distanceFromBottom <= thresholdPx;
}

export function evaluateStablePageExhaustion(
  consecutiveNoProspectGrowth: number,
  consecutiveNoScrollGrowth: number,
  actuallyAtBottom: boolean,
): boolean {
  if (!actuallyAtBottom) return false;
  return (
    consecutiveNoProspectGrowth >= HARVEST_STABLE_CYCLES_REQUIRED &&
    consecutiveNoScrollGrowth >= HARVEST_STABLE_CYCLES_REQUIRED
  );
}

export interface HarvestCycleCounters {
  consecutiveNoGrowthAfterScroll: number;
  consecutiveNoScrollGrowthAfterScroll: number;
  lastScrollHeight: number;
  pageExhausted: boolean;
}

export function advanceHarvestCycleCounters(
  prior: HarvestCycleCounters,
  addedCount: number,
  signals: HarvestScrollSignals,
): HarvestCycleCounters {
  const consecutiveNoGrowthAfterScroll =
    addedCount === 0 ? prior.consecutiveNoGrowthAfterScroll + 1 : 0;

  const scrollHeightGrew =
    signals.scrollHeight > prior.lastScrollHeight + 2;
  let consecutiveNoScrollGrowthAfterScroll =
    prior.consecutiveNoScrollGrowthAfterScroll;
  if (signals.actuallyAtBottom) {
    consecutiveNoScrollGrowthAfterScroll = scrollHeightGrew
      ? 0
      : consecutiveNoScrollGrowthAfterScroll + 1;
  } else {
    consecutiveNoScrollGrowthAfterScroll = 0;
  }

  const pageExhausted = evaluateStablePageExhaustion(
    consecutiveNoGrowthAfterScroll,
    consecutiveNoScrollGrowthAfterScroll,
    signals.actuallyAtBottom,
  );

  return {
    consecutiveNoGrowthAfterScroll,
    consecutiveNoScrollGrowthAfterScroll,
    lastScrollHeight: signals.scrollHeight,
    pageExhausted,
  };
}
