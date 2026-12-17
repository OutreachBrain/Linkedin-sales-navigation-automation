import { filterQualifiedProspectsForExport } from './campaign-stats';
import { normalizeCanonicalProfileUrl } from './sales-nav/canonical-profile-url';
import type {
  LinkedInUrlStatus,
  LinkedInUrlUiState,
  Prospect,
  Session,
} from './types';

export type LinkedInUrlResolutionPhase = 'idle' | 'resolving' | 'complete';

export interface PersistedLinkedInUrlWorkflow {
  sessionId: string;
  phase: LinkedInUrlResolutionPhase;
  queue: string[];
  cursor: number;
  searchUrl: string | null;
  inspectingProfileUrl: string | null;
  inspectingName: string | null;
}

export function createEmptyLinkedInUrlWorkflow(
  sessionId: string,
): PersistedLinkedInUrlWorkflow {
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

export function prospectSalesNavigatorUrl(prospect: Prospect): string {
  return prospect.salesNavigatorUrl ?? prospect.profileUrl;
}

export function needsLinkedInUrlResolution(prospect: Prospect): boolean {
  if (prospect.linkedinUrlStatus === 'resolved' && prospect.linkedinUrl) {
    return false;
  }
  if (prospect.linkedinUrl) return false;
  return prospect.linkedinUrlStatus !== 'resolved';
}

/** Qualified for export and still missing a member URL. */
export function buildLinkedInUrlResolutionQueue(
  prospects: Prospect[],
  session: Session,
): string[] {
  const qualified = filterQualifiedProspectsForExport(prospects, session);
  const urls: string[] = [];
  const seen = new Set<string>();
  for (const p of qualified) {
    if (!needsLinkedInUrlResolution(p)) continue;
    const sn = normalizeCanonicalProfileUrl(prospectSalesNavigatorUrl(p));
    if (!sn || seen.has(sn)) continue;
    seen.add(sn);
    urls.push(sn);
  }
  return urls;
}

export function applyLinkedInUrlCapture(
  prospect: Prospect,
  linkedinUrl: string | null,
  status: LinkedInUrlStatus,
): Prospect {
  return {
    ...prospect,
    salesNavigatorUrl: prospectSalesNavigatorUrl(prospect),
    linkedinUrl: linkedinUrl ?? null,
    linkedinUrlStatus: status,
  };
}

export function computeLinkedInUrlStats(
  prospects: Prospect[],
  session: Session,
): Pick<
  LinkedInUrlUiState,
  'qualifiedCount' | 'resolvedCount' | 'unresolvedCount'
> {
  const qualified = filterQualifiedProspectsForExport(prospects, session);
  let resolvedCount = 0;
  let unresolvedCount = 0;
  for (const p of qualified) {
    if (p.linkedinUrl && p.linkedinUrlStatus === 'resolved') {
      resolvedCount += 1;
    } else if (p.linkedinUrlStatus === 'unresolved') {
      unresolvedCount += 1;
    } else if (!p.linkedinUrl) {
      unresolvedCount += 1;
    } else if (p.linkedinUrl) {
      resolvedCount += 1;
    }
  }
  return {
    qualifiedCount: qualified.length,
    resolvedCount,
    unresolvedCount,
  };
}

export function buildLinkedInUrlUiState(
  workflow: PersistedLinkedInUrlWorkflow | null,
  prospects: Prospect[],
  session: Session,
): LinkedInUrlUiState | null {
  const stats = computeLinkedInUrlStats(prospects, session);
  if (!workflow || workflow.sessionId !== session.id) {
    if (stats.unresolvedCount === 0 && stats.qualifiedCount === 0) return null;
    return {
      phase: 'complete',
      resolvingProgress: stats.resolvedCount,
      resolvingTotal: stats.qualifiedCount,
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
    ...stats,
    inspectingName: workflow.inspectingName,
  };
}

export function shouldVisitForLinkedInUrl(prospect: Prospect): boolean {
  return needsLinkedInUrlResolution(prospect);
}

export function advanceLinkedInUrlWorkflow(
  workflow: PersistedLinkedInUrlWorkflow,
): PersistedLinkedInUrlWorkflow {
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

export function isTargetListCompleteForLinkedInResolution(
  session: Session,
  buildState: string | null | undefined,
): boolean {
  if (session.phase === 'completed') return true;
  if (buildState === 'target_reached' || buildState === 'search_exhausted') {
    return true;
  }
  if (
    session.phase === 'calibration' &&
    session.status === 'paused' &&
    session.calibrationUi?.sampleComplete
  ) {
    return true;
  }
  return false;
}
