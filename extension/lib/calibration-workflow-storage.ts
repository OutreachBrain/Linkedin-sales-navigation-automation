import {
  createEmptyWorkflow,
  type PersistedCalibrationWorkflow,
} from './calibration-workflow';
import { emptyHarvestFields } from './sales-nav/harvest-prospects';

const WORKFLOW_KEY = 'calibrationWorkflow';

function normalizePersistedWorkflow(
  raw: PersistedCalibrationWorkflow,
): PersistedCalibrationWorkflow {
  const defaults = emptyHarvestFields(raw.targetCount ?? 20);
  const legacy = raw as PersistedCalibrationWorkflow & {
    consecutiveNoGrowthAttempts?: number;
  };
  return {
    ...defaults,
    ...raw,
    harvestedProspects: raw.harvestedProspects ?? [],
    harvestedProfileUrls: raw.harvestedProfileUrls ?? [],
    consecutiveNoGrowthAfterScroll:
      raw.consecutiveNoGrowthAfterScroll ??
      legacy.consecutiveNoGrowthAttempts ??
      0,
    scrollAttempts: raw.scrollAttempts ?? 0,
    successfulScrolls: raw.successfulScrolls ?? 0,
    lastScanNewCount: raw.lastScanNewCount ?? 0,
    harvestStatus: raw.harvestStatus ?? 'active',
    pendingPostScrollScan: raw.pendingPostScrollScan ?? false,
    consecutiveNoScrollGrowthAfterScroll:
      raw.consecutiveNoScrollGrowthAfterScroll ?? 0,
    lastScrollHeight: raw.lastScrollHeight ?? 0,
    harvestIteration: raw.harvestIteration ?? 0,
    sampleLinkedInUrlQueue: raw.sampleLinkedInUrlQueue ?? [],
    sampleLinkedInUrlCursor: raw.sampleLinkedInUrlCursor ?? 0,
    sampleLinkedInFailedUrls: raw.sampleLinkedInFailedUrls ?? [],
  };
}

export async function loadCalibrationWorkflow(): Promise<PersistedCalibrationWorkflow | null> {
  const { calibrationWorkflow } = await chrome.storage.local.get(WORKFLOW_KEY);
  if (!calibrationWorkflow) return null;
  return normalizePersistedWorkflow(
    calibrationWorkflow as PersistedCalibrationWorkflow,
  );
}

export async function saveCalibrationWorkflow(
  workflow: PersistedCalibrationWorkflow | null,
): Promise<void> {
  if (workflow == null) {
    await chrome.storage.local.remove(WORKFLOW_KEY);
    return;
  }
  await chrome.storage.local.set({ [WORKFLOW_KEY]: workflow });
}

export async function initCalibrationWorkflow(
  sessionId: string,
): Promise<PersistedCalibrationWorkflow> {
  const workflow = createEmptyWorkflow(sessionId);
  await saveCalibrationWorkflow(workflow);
  return workflow;
}

export async function clearCalibrationWorkflow(): Promise<void> {
  await saveCalibrationWorkflow(null);
}
