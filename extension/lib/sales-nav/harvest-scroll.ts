import { executeScrollSearchResults } from './scroll-search-results';
import { SEARCH_RESULTS_ROOT_SELECTORS } from './selectors';
import { waitForDomChange } from './wait-for-dom-change';

function observeRoot(documentRoot: Document): ParentNode {
  for (const sel of SEARCH_RESULTS_ROOT_SELECTORS) {
    const el = documentRoot.querySelector(sel);
    if (el) return el;
  }
  return documentRoot.body;
}

/** Scroll (verified) then wait for lazy-loaded rows. */
export async function scrollResultsAndWaitForLoad(
  documentRoot: Document = document,
): Promise<{ domChanged: boolean; scroll: Awaited<ReturnType<typeof executeScrollSearchResults>> }> {
  const scroll = await executeScrollSearchResults(documentRoot);
  const root = observeRoot(documentRoot);
  const domChanged = scroll.moved
    ? await waitForDomChange(root)
    : false;
  return { domChanged, scroll };
}
