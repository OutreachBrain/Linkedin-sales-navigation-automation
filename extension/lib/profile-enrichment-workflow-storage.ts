import {
  createEmptyProfileEnrichmentWorkflow,
  type PersistedProfileEnrichmentWorkflow,
} from './profile-enrichment-workflow';

const WORKFLOW_KEY = 'profileEnrichmentWorkflow';

function normalize(
  raw: PersistedProfileEnrichmentWorkflow,
): PersistedProfileEnrichmentWorkflow {
  const base = createEmptyProfileEnrichmentWorkflow(raw.sessionId);
  return {
    ...base,
    ...raw,
    queue: raw.queue ?? [],
    cursor: raw.cursor ?? 0,
    searchUrl: raw.searchUrl ?? null,
    inspectingProfileUrl: raw.inspectingProfileUrl ?? null,
    inspectingName: raw.inspectingName ?? null,
  };
}

export async function loadProfileEnrichmentWorkflow(): Promise<PersistedProfileEnrichmentWorkflow | null> {
  const { profileEnrichmentWorkflow } = await chrome.storage.local.get(
    WORKFLOW_KEY,
  );
  if (!profileEnrichmentWorkflow) return null;
  return normalize(profileEnrichmentWorkflow as PersistedProfileEnrichmentWorkflow);
}

export async function saveProfileEnrichmentWorkflow(
  workflow: PersistedProfileEnrichmentWorkflow | null,
): Promise<void> {
  if (workflow == null) {
    await chrome.storage.local.remove(WORKFLOW_KEY);
    return;
  }
  await chrome.storage.local.set({ [WORKFLOW_KEY]: workflow });
}

export async function clearProfileEnrichmentWorkflow(): Promise<void> {
  await saveProfileEnrichmentWorkflow(null);
}
