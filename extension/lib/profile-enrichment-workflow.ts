import {
  buildProfileEnrichmentQueue,
  computeProfileEnrichmentStats,
  type ProfileEnrichmentAggregateStats,
} from './profile-enrichment';
import type { ProfileEnrichmentUiState, Prospect, Session } from './types';

export type ProfileEnrichmentPhase = 'idle' | 'resolving' | 'complete';

export interface PersistedProfileEnrichmentWorkflow {
  sessionId: string;
  phase: ProfileEnrichmentPhase;
  queue: string[];
  cursor: number;
  searchUrl: string | null;
  inspectingProfileUrl: string | null;
  inspectingName: string | null;
}

export function createEmptyProfileEnrichmentWorkflow(
  sessionId: string,
): PersistedProfileEnrichmentWorkflow {
  return {
    sessionId,
    phase: 'idle',
    queue: [],
    cursor: 0,
    searchUrl: null,
    inspectingProfileUrl: null,
    inspectingName: null,
  };
}

export function advanceProfileEnrichmentWorkflow(
  workflow: PersistedProfileEnrichmentWorkflow,
): PersistedProfileEnrichmentWorkflow {
  const nextCursor = workflow.cursor + 1;
  const done = nextCursor >= workflow.queue.length;
  return {
    ...workflow,
    cursor: nextCursor,
    phase: done ? 'complete' : 'resolving',
    inspectingProfileUrl: null,
    inspectingName: null,
  };
}

export function buildProfileEnrichmentUiState(
  workflow: PersistedProfileEnrichmentWorkflow | null,
  prospects: Prospect[],
  session: Session,
): ProfileEnrichmentUiState | null {
  const stats = computeProfileEnrichmentStats(prospects);
  if (!workflow || workflow.sessionId !== session.id) {
    if (stats.enrichedCount === 0 && stats.partialCount === 0) return null;
    return {
      phase: 'complete',
      resolvingProgress: stats.enrichedCount + stats.partialCount,
      resolvingTotal: stats.enrichedCount + stats.partialCount + stats.failedCount,
      ...stats,
      inspectingName: null,
    };
  }

  const total = workflow.queue.length;
  const progress = Math.min(workflow.cursor, total);

  return {
    phase: workflow.phase,
    resolvingProgress: progress,
    resolvingTotal: total,
    enrichedCount: stats.enrichedCount,
    partialCount: stats.partialCount,
    failedCount: stats.failedCount,
    aboutCapturedCount: stats.aboutCapturedCount,
    latestExperienceCapturedCount: stats.latestExperienceCapturedCount,
    inspectingName: workflow.inspectingName,
  };
}

export function isCampaignReadyForProfileEnrichment(
  session: Session,
  buildState: string | null | undefined,
): boolean {
  if (session.phase === 'completed') return true;
  if (buildState === 'target_reached' || buildState === 'search_exhausted') {
    return true;
  }
  return false;
}

export { buildProfileEnrichmentQueue, computeProfileEnrichmentStats };
export type { ProfileEnrichmentAggregateStats };
