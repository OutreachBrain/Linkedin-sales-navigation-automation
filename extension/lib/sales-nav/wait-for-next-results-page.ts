import {
  hasResultsPageTransitioned,
  NEXT_PAGE_POLL_INTERVAL_MS,
  NEXT_PAGE_TRANSITION_TIMEOUT_MS,
} from '../build-multipage';
import {
  readPageTransitionSnapshot,
  type PageTransitionSnapshot,
} from './pagination-navigation';

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export async function waitForNextResultsPageTransition(
  documentRoot: Document,
  before: PageTransitionSnapshot,
  timeoutMs: number = NEXT_PAGE_TRANSITION_TIMEOUT_MS,
): Promise<{ changed: boolean; after: PageTransitionSnapshot; waitedMs: number }> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    await sleep(NEXT_PAGE_POLL_INTERVAL_MS);
    const after = readPageTransitionSnapshot(documentRoot);
    if (hasResultsPageTransitioned(before, after)) {
      return { changed: true, after, waitedMs: Date.now() - start };
    }
  }
  const after = readPageTransitionSnapshot(documentRoot);
  return {
    changed: hasResultsPageTransitioned(before, after),
    after,
    waitedMs: Date.now() - start,
  };
}
