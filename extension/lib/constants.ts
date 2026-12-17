export const CALIBRATION_SAMPLE_SIZE = 20;
export const BATCH_SIZE = 20;
export const MIN_DELAY_MS = 2000;
export const MAX_DELAY_MS = 4000;
export const MAX_EXTRACTION_FAILURES = 3;

export const YIELD_GOOD = 50;
export const YIELD_MEDIUM = 30;
export const BATCH_LOW_YIELD = 30;
export const DRAMATIC_DROP_POINTS = 25;

export const DEFAULT_MIN_SCORE = 70;
export const DEFAULT_TARGET_COUNT = 500;

import { resolveApiBase } from './api-origin';

export const API_BASE = resolveApiBase();
