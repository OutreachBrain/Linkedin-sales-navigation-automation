import {
  DEFAULT_MIN_SCORE,
  DEFAULT_TARGET_COUNT,
} from './constants';
import type { Session, SessionDraft } from './types';
import { computeYield } from './quality';

export function createSession(draft: SessionDraft): Session {
  const id = crypto.randomUUID();
  return {
    id,
    campaignName: draft.campaignName.trim() || 'Campaign',
    icpText: draft.icpText.trim(),
    mustHave: draft.mustHave?.trim() ?? '',
    exclusions: draft.exclusions?.trim() ?? '',
    calibrationRules: [],
    minScore: draft.minScore ?? DEFAULT_MIN_SCORE,
    targetCount: draft.targetCount ?? DEFAULT_TARGET_COUNT,
    phase: 'define',
    status: 'define',
    startedAt: new Date().toISOString(),
    checked: 0,
    qualified: 0,
    rejected: 0,
    maybe: 0,
    countA: 0,
    countB: 0,
    yieldPct: 0,
    calibrationProcessed: 0,
    calibrationOverrides: 0,
    batchYields: [],
    currentBatchChecked: 0,
    skipNextQualityGate: false,
  };
}

export function recalcSessionCounts(
  session: Session,
  delta: {
    checked?: number;
    qualified?: number;
    rejected?: number;
    maybe?: number;
    countA?: number;
    countB?: number;
  },
): Session {
  const next = {
    ...session,
    checked: session.checked + (delta.checked ?? 0),
    qualified: session.qualified + (delta.qualified ?? 0),
    rejected: session.rejected + (delta.rejected ?? 0),
    maybe: session.maybe + (delta.maybe ?? 0),
    countA: session.countA + (delta.countA ?? 0),
    countB: session.countB + (delta.countB ?? 0),
  };
  next.yieldPct = computeYield(next.qualified, next.checked);
  return next;
}
