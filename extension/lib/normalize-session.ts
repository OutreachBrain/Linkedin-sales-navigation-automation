import {
  DEFAULT_MIN_SCORE,
  DEFAULT_TARGET_COUNT,
} from './constants';
import type { Session, SessionPhase, SessionStatus } from './types';
import { computeYield } from './quality';

const PHASES: SessionPhase[] = [
  'define',
  'calibration',
  'running',
  'paused',
  'stopped',
  'poor_search',
  'completed',
];

export function normalizeSession(raw: Session | null): Session | null {
  if (!raw || typeof raw !== 'object') return null;

  const phase = PHASES.includes(raw.phase) ? raw.phase : 'define';
  const status: SessionStatus = PHASES.includes(raw.status as SessionPhase)
    ? (raw.status as SessionStatus)
    : phase;

  const session: Session = {
    ...raw,
    campaignName: raw.campaignName?.trim() || 'Campaign',
    icpText: raw.icpText ?? '',
    mustHave: raw.mustHave ?? '',
    exclusions: raw.exclusions ?? '',
    calibrationRules: Array.isArray(raw.calibrationRules)
      ? raw.calibrationRules
      : [],
    minScore:
      typeof raw.minScore === 'number' ? raw.minScore : DEFAULT_MIN_SCORE,
    targetCount:
      typeof raw.targetCount === 'number'
        ? raw.targetCount
        : DEFAULT_TARGET_COUNT,
    phase,
    status,
    checked: raw.checked ?? 0,
    qualified: raw.qualified ?? 0,
    rejected: raw.rejected ?? 0,
    maybe: raw.maybe ?? 0,
    countA: raw.countA ?? 0,
    countB: raw.countB ?? 0,
    calibrationProcessed: raw.calibrationProcessed ?? 0,
    calibrationOverrides: raw.calibrationOverrides ?? 0,
    batchYields: Array.isArray(raw.batchYields) ? raw.batchYields : [],
    currentBatchChecked: raw.currentBatchChecked ?? 0,
    skipNextQualityGate: Boolean(raw.skipNextQualityGate),
    startedAt: raw.startedAt ?? new Date().toISOString(),
    yieldPct: computeYield(raw.qualified ?? 0, raw.checked ?? 0),
    calibrationUi: raw.calibrationUi,
    buildUi: raw.buildUi,
  };

  return session;
}
