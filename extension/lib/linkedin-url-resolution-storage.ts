import {
  createEmptyLinkedInUrlWorkflow,
  type PersistedLinkedInUrlWorkflow,
} from './linkedin-url-resolution';

const WORKFLOW_KEY = 'linkedInUrlWorkflow';

function normalize(
  raw: PersistedLinkedInUrlWorkflow,
): PersistedLinkedInUrlWorkflow {
  const base = createEmptyLinkedInUrlWorkflow(raw.sessionId);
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

export async function loadLinkedInUrlWorkflow(): Promise<PersistedLinkedInUrlWorkflow | null> {
  const { linkedInUrlWorkflow } = await chrome.storage.local.get(WORKFLOW_KEY);
  if (!linkedInUrlWorkflow) return null;
  return normalize(linkedInUrlWorkflow as PersistedLinkedInUrlWorkflow);
}

export async function saveLinkedInUrlWorkflow(
  workflow: PersistedLinkedInUrlWorkflow | null,
): Promise<void> {
  if (workflow == null) {
    await chrome.storage.local.remove(WORKFLOW_KEY);
    return;
  }
  await chrome.storage.local.set({ [WORKFLOW_KEY]: workflow });
}

export async function clearLinkedInUrlWorkflow(): Promise<void> {
  await saveLinkedInUrlWorkflow(null);
}
