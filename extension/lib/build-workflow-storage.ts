import {
  createBuildWorkflow,
  type PersistedBuildWorkflow,
} from './build-workflow';

const WORKFLOW_KEY = 'buildWorkflow';

function normalize(raw: PersistedBuildWorkflow): PersistedBuildWorkflow {
  const base = createBuildWorkflow(raw.sessionId, {
    originalSearchUrl: raw.originalSearchUrl,
    processedProfileIds: raw.processedProfileIds ?? [],
    currentSearchPage: raw.currentSearchPage ?? 1,
  });
  return {
    ...base,
    ...raw,
    processedProfileIds: raw.processedProfileIds ?? [],
    currentPageProspectIds: raw.currentPageProspectIds ?? [],
    currentPageNeedsContextQueue: raw.currentPageNeedsContextQueue ?? [],
    pageCounts: raw.pageCounts ?? base.pageCounts,
    searchReadinessAttempts: raw.searchReadinessAttempts ?? 0,
    searchReadinessLog: raw.searchReadinessLog ?? [],
    lastReadinessCardCount: raw.lastReadinessCardCount ?? null,
    paginationExists: raw.paginationExists ?? false,
    lastVisibleCardCount: raw.lastVisibleCardCount ?? 0,
    lastAlreadyProcessedVisible: raw.lastAlreadyProcessedVisible ?? 0,
    lastScrollContainerHint: raw.lastScrollContainerHint ?? '',
    lastDistanceFromBottom: raw.lastDistanceFromBottom ?? null,
    lastAtBottom: raw.lastAtBottom ?? false,
    lastPaginationReached: raw.lastPaginationReached ?? false,
    searchDomReady: raw.searchDomReady ?? false,
    lastScrollTop: raw.lastScrollTop ?? 0,
    lastClientHeight: raw.lastClientHeight ?? 0,
    lastScrollHeight: raw.lastScrollHeight ?? 0,
    beforeNextPageNumber: raw.beforeNextPageNumber ?? null,
    beforeNextPageUrl: raw.beforeNextPageUrl ?? null,
    beforeNextVisibleProspectIds: raw.beforeNextVisibleProspectIds ?? [],
    nextPageConfirmAttempts: raw.nextPageConfirmAttempts ?? 0,
    lastNextPageEnabled: raw.lastNextPageEnabled ?? false,
    pagesProcessed: raw.pagesProcessed ?? 0,
  };
}

export async function loadBuildWorkflow(): Promise<PersistedBuildWorkflow | null> {
  const { buildWorkflow } = await chrome.storage.local.get(WORKFLOW_KEY);
  if (!buildWorkflow) return null;
  return normalize(buildWorkflow as PersistedBuildWorkflow);
}

export async function saveBuildWorkflow(
  workflow: PersistedBuildWorkflow | null,
): Promise<void> {
  if (workflow == null) {
    await chrome.storage.local.remove(WORKFLOW_KEY);
    return;
  }
  await chrome.storage.local.set({ [WORKFLOW_KEY]: workflow });
}

export async function clearBuildWorkflow(): Promise<void> {
  await saveBuildWorkflow(null);
}

/** Ensure running-phase build uses the multi-page harvest loop (not legacy extractNext). */
export async function ensureBuildWorkflowForSession(
  sessionId: string,
  opts: {
    originalSearchUrl: string | null;
    processedProfileIds: string[];
    currentSearchPage?: number;
  },
): Promise<PersistedBuildWorkflow> {
  const existing = await loadBuildWorkflow();
  if (existing && existing.sessionId === sessionId) {
    return existing;
  }
  const wf = createBuildWorkflow(sessionId, opts);
  await saveBuildWorkflow(wf);
  return wf;
}
