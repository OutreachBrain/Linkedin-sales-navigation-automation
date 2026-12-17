import {
  BATCH_LOW_YIELD,
  CALIBRATION_SAMPLE_SIZE,
  DRAMATIC_DROP_POINTS,
  YIELD_GOOD,
  YIELD_MEDIUM,
} from './constants';
import type { Session } from './types';

export type YieldGate = 'good' | 'medium' | 'poor';

export function computeYield(qualified: number, checked: number): number {
  if (checked === 0) return 0;
  return Math.round((qualified / checked) * 1000) / 10;
}

export function classifyInitialYield(yieldPct: number): YieldGate {
  if (yieldPct >= YIELD_GOOD) return 'good';
  if (yieldPct >= YIELD_MEDIUM) return 'medium';
  return 'poor';
}

export function calibrationComplete(session: Session): boolean {
  return session.calibrationProcessed >= CALIBRATION_SAMPLE_SIZE;
}

export function batchYieldFromCounts(
  batchQualified: number,
  batchChecked: number,
): number {
  return computeYield(batchQualified, batchChecked);
}

export function shouldPauseForRollingQuality(session: Session): boolean {
  const yields = session.batchYields;
  if (yields.length < 2) return false;

  const last = yields[yields.length - 1]!;
  const prev = yields[yields.length - 2]!;
  if (last < BATCH_LOW_YIELD && prev < BATCH_LOW_YIELD) return true;

  if (yields.length >= 3) {
    const prior = yields.slice(0, -2);
    const priorAvg = prior.reduce((a, b) => a + b, 0) / prior.length;
    const lastTwoAvg = (last + prev) / 2;
    if (priorAvg - lastTwoAvg >= DRAMATIC_DROP_POINTS) return true;
  }

  return false;
}
