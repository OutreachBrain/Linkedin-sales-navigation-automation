export type WorkflowOrchestrationPhase =
  | 'idle'
  | 'waiting_for_page'
  | 'scanning'
  | 'qualifying'
  | 'loading_more'
  | 'retrying'
  | 'paused'
  | 'completed'
  | 'error';

export type PageScanKind =
  | 'page_not_ready'
  | 'no_new_prospects'
  | 'search_exhausted'
  | 'technical_error';

export interface PersistedOrchestrationState {
  sessionId: string;
  phase: WorkflowOrchestrationPhase;
  scanKind: PageScanKind | null;
  domReadyRetries: number;
  lastDetail: string | null;
}

export interface OrchestrationUiState {
  phase: WorkflowOrchestrationPhase;
  scanKind: PageScanKind | null;
  domReadyRetries: number;
  lastDetail: string | null;
}

const ORCHESTRATION_KEY = 'workflowOrchestration';

export function createOrchestrationState(
  sessionId: string,
): PersistedOrchestrationState {
  return {
    sessionId,
    phase: 'idle',
    scanKind: null,
    domReadyRetries: 0,
    lastDetail: null,
  };
}

export function toOrchestrationUi(
  state: PersistedOrchestrationState | null,
): OrchestrationUiState | null {
  if (!state) return null;
  return {
    phase: state.phase,
    scanKind: state.scanKind,
    domReadyRetries: state.domReadyRetries,
    lastDetail: state.lastDetail,
  };
}

export async function loadOrchestrationState(): Promise<PersistedOrchestrationState | null> {
  const { workflowOrchestration } = await chrome.storage.local.get(
    ORCHESTRATION_KEY,
  );
  if (!workflowOrchestration) return null;
  return workflowOrchestration as PersistedOrchestrationState;
}

export async function saveOrchestrationState(
  state: PersistedOrchestrationState | null,
): Promise<void> {
  if (state == null) {
    await chrome.storage.local.remove(ORCHESTRATION_KEY);
    return;
  }
  await chrome.storage.local.set({ [ORCHESTRATION_KEY]: state });
}

export const DOM_READY_MAX_RETRIES = 3;

export function nextRetryDelayMs(attemptIndex: number): number {
  return 400 + attemptIndex * 350;
}

/** After max retries, DOM still not ready → technical pause (not search quality). */
export function domReadyRetriesExhausted(retryCount: number): boolean {
  return retryCount >= DOM_READY_MAX_RETRIES;
}
