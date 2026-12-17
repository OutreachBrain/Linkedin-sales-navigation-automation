import type { ProspectSnippet } from '../types';
import { normalizeCanonicalProfileUrl } from './canonical-profile-url';
import {
  advanceHarvestCycleCounters,
  type HarvestScrollSignals,
} from './harvest-page-exhaustion';

const DEFAULT_HARVEST_TARGET = 20;

/** @deprecated use HARVEST_STABLE_CYCLES_REQUIRED from harvest-page-exhaustion */
export const HARVEST_NO_GROWTH_LIMIT = 2;

export type HarvestStatus =
  | 'active'
  | 'scroll_failed'
  | 'page_exhausted'
  | 'target_reached';

export interface HarvestWorkflowFields {
  harvestedProspects: ProspectSnippet[];
  harvestedProfileUrls: string[];
  targetCount: number;
  pageExhausted: boolean;
  /** Consecutive post-scroll scans with zero new prospects while evaluating exhaustion. */
  consecutiveNoGrowthAfterScroll: number;
  /** Consecutive post-scroll scans with no scrollHeight growth while at bottom. */
  consecutiveNoScrollGrowthAfterScroll: number;
  lastScrollHeight: number;
  harvestIteration: number;
  scrollAttempts: number;
  successfulScrolls: number;
  lastScanNewCount: number;
  harvestStatus: HarvestStatus;
  /** Next scan should apply post-scroll exhaustion rules. */
  pendingPostScrollScan: boolean;
}

export function emptyHarvestFields(
  targetCount: number = DEFAULT_HARVEST_TARGET,
): HarvestWorkflowFields {
  return {
    harvestedProspects: [],
    harvestedProfileUrls: [],
    targetCount,
    pageExhausted: false,
    consecutiveNoGrowthAfterScroll: 0,
    consecutiveNoScrollGrowthAfterScroll: 0,
    lastScrollHeight: 0,
    harvestIteration: 0,
    scrollAttempts: 0,
    successfulScrolls: 0,
    lastScanNewCount: 0,
    harvestStatus: 'active',
    pendingPostScrollScan: false,
  };
}

export function mergeScannedProspects<T extends HarvestWorkflowFields>(
  workflow: T,
  scanned: ProspectSnippet[],
): T & { addedCount: number } {
  const known = new Set(workflow.harvestedProfileUrls);
  const added: ProspectSnippet[] = [];
  const room = Math.max(
    0,
    workflow.targetCount - workflow.harvestedProspects.length,
  );

  for (const raw of scanned) {
    if (added.length >= room) break;
    const profileUrl = normalizeCanonicalProfileUrl(raw.profileUrl);
    if (!profileUrl || known.has(profileUrl)) continue;
    known.add(profileUrl);
    added.push({ ...raw, profileUrl });
  }

  const harvestedProspects = [...workflow.harvestedProspects, ...added];
  const harvestedProfileUrls = harvestedProspects.map((p) => p.profileUrl);

  return {
    ...workflow,
    harvestedProspects,
    harvestedProfileUrls,
    lastScanNewCount: added.length,
    addedCount: added.length,
  };
}

export function recordPostScrollScan<T extends HarvestWorkflowFields>(
  workflow: T,
  addedCount: number,
  signals: HarvestScrollSignals,
): T {
  const counters = advanceHarvestCycleCounters(
    {
      consecutiveNoGrowthAfterScroll: workflow.consecutiveNoGrowthAfterScroll,
      consecutiveNoScrollGrowthAfterScroll:
        workflow.consecutiveNoScrollGrowthAfterScroll,
      lastScrollHeight: workflow.lastScrollHeight,
      pageExhausted: workflow.pageExhausted,
    },
    addedCount,
    signals,
  );

  return {
    ...workflow,
    consecutiveNoGrowthAfterScroll: counters.consecutiveNoGrowthAfterScroll,
    consecutiveNoScrollGrowthAfterScroll:
      counters.consecutiveNoScrollGrowthAfterScroll,
    lastScrollHeight: counters.lastScrollHeight,
    pageExhausted: counters.pageExhausted,
    lastScanNewCount: addedCount,
  };
}

export function markScrollAttemptFailed<T extends HarvestWorkflowFields>(
  workflow: T,
): T {
  return {
    ...workflow,
    harvestStatus: 'scroll_failed',
    pendingPostScrollScan: false,
  };
}

export function markScrollAttemptSuccess<T extends HarvestWorkflowFields>(
  workflow: T,
): T {
  return {
    ...workflow,
    successfulScrolls: workflow.successfulScrolls + 1,
    pendingPostScrollScan: true,
    harvestStatus: 'active',
  };
}

export function markScrollAttemptRecorded<T extends HarvestWorkflowFields>(
  workflow: T,
): T {
  return {
    ...workflow,
    scrollAttempts: workflow.scrollAttempts + 1,
  };
}

export function targetHarvestReached(workflow: HarvestWorkflowFields): boolean {
  return workflow.harvestedProspects.length >= workflow.targetCount;
}

export function shouldCompleteHarvest(
  workflow: HarvestWorkflowFields,
): boolean {
  if (workflow.harvestStatus === 'scroll_failed') return false;
  if (targetHarvestReached(workflow)) return true;
  return workflow.pageExhausted;
}

export function harvestCompletionStatus(
  workflow: HarvestWorkflowFields,
): HarvestStatus {
  if (targetHarvestReached(workflow)) return 'target_reached';
  if (workflow.pageExhausted) return 'page_exhausted';
  return workflow.harvestStatus;
}

export type HarvestNextAction = 'complete' | 'scroll' | 'wait';

export function planHarvestStep(
  workflow: HarvestWorkflowFields,
  options?: { stopRequested?: boolean },
): HarvestNextAction {
  if (options?.stopRequested) return 'wait';
  if (workflow.harvestStatus === 'scroll_failed') return 'wait';
  if (shouldCompleteHarvest(workflow)) return 'complete';
  return 'scroll';
}

export function shouldFinishHarvestPhase(
  workflow: HarvestWorkflowFields,
): boolean {
  return planHarvestStep(workflow) === 'complete';
}

export interface HarvestDebugLogInput {
  iteration: number;
  renderedCards: number;
  uniqueProspectsOnPage: number;
  scrollTop: number;
  scrollHeight: number;
  clientHeight: number;
  distanceFromBottom: number;
  newProspectsThisCycle: number;
  paginationExists: boolean;
  paginationVisible: boolean;
  actuallyAtBottom: boolean;
  noGrowthCycles: number;
  noScrollGrowthCycles: number;
  pageExhausted: boolean;
}

export function formatHarvestDebugLog(input: HarvestDebugLogInput): string {
  return [
    `Harvest iteration: ${input.iteration}`,
    `Rendered cards: ${input.renderedCards}`,
    `Unique prospects this page: ${input.uniqueProspectsOnPage}`,
    `scrollTop: ${input.scrollTop}`,
    `scrollHeight: ${input.scrollHeight}`,
    `clientHeight: ${input.clientHeight}`,
    `distanceFromBottom: ${input.distanceFromBottom}`,
    `new prospects this cycle: ${input.newProspectsThisCycle}`,
    `paginationExists: ${input.paginationExists}`,
    `paginationVisible: ${input.paginationVisible}`,
    `actuallyAtBottom: ${input.actuallyAtBottom}`,
    `noGrowthCycles: ${input.noGrowthCycles}`,
    `noScrollGrowthCycles: ${input.noScrollGrowthCycles}`,
    `pageExhausted: ${input.pageExhausted}`,
  ].join('\n');
}
