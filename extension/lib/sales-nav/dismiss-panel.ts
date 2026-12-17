import { closeLeadPanelAsync, hasLeadPanelOpen } from './lead-panel';
import { restorePeopleSearchContext, waitForPeopleSearchReady } from './search-context';

/** After enrichment: close overlay; caller may reload tab if still open. */
export async function dismissLeadPanelSoft(): Promise<{ panelStillOpen: boolean }> {
  const stillOpen = await closeLeadPanelAsync();
  if (!stillOpen) {
    return { panelStillOpen: false };
  }
  await restorePeopleSearchContext();
  await waitForPeopleSearchReady();
  return { panelStillOpen: hasLeadPanelOpen() };
}
