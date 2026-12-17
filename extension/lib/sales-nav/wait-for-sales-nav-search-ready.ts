import { findLeadRows } from './parser';
import { rankProspectScrollContainers } from './scroll-search-results';
import { isPeopleSearchUrl } from './search-context';
import { SEARCH_RESULTS_ROOT_SELECTORS } from './selectors';

export const SEARCH_READINESS_TIMEOUT_MS = 20_000;
export const SEARCH_READINESS_POLL_MS = 350;

export interface SearchReadinessConditions {
  urlOk: boolean;
  containerFound: boolean;
  cardCount: number;
  scrollTargetFound: boolean;
}

export interface SearchReadinessResult extends SearchReadinessConditions {
  ready: boolean;
  url: string;
  waitedMs: number;
  scrollTargetDescription: string;
  failedCondition: string | null;
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export function hasSearchResultsContainer(
  documentRoot: Document = document,
): boolean {
  for (const sel of SEARCH_RESULTS_ROOT_SELECTORS) {
    if (documentRoot.querySelector(sel)) return true;
  }
  return documentRoot.querySelector('[data-x-search-result="LEAD"]') != null;
}

function pageScrollElement(documentRoot: Document): Element {
  return (
    documentRoot.scrollingElement ??
    documentRoot.documentElement ??
    documentRoot.body
  );
}

function pageCanScroll(documentRoot: Document): boolean {
  const el = pageScrollElement(documentRoot);
  return el.scrollHeight > el.clientHeight + 2;
}

/** Whether automatic scrolling can target document, a container, or last-card fallback. */
export function identifyScrollTargetForReadiness(
  documentRoot: Document = document,
): { found: boolean; description: string } {
  if (pageCanScroll(documentRoot)) {
    return { found: true, description: 'document' };
  }
  const containers = rankProspectScrollContainers(documentRoot);
  if (containers.length > 0) {
    const el = containers[0]!;
    const tag = el.tagName.toLowerCase();
    const id = el.id ? `#${el.id}` : '';
    return { found: true, description: `container:${tag}${id}` };
  }
  if (findLeadRows(documentRoot).length > 0) {
    return { found: true, description: 'last-card-scrollIntoView' };
  }
  return { found: false, description: 'none' };
}

export function readinessFailureReason(
  snapshot: SearchReadinessConditions & { url: string },
): string | null {
  if (!isPeopleSearchUrl(snapshot.url)) {
    return 'Not on Sales Navigator people search URL';
  }
  if (!snapshot.containerFound) {
    return 'Search results container not found';
  }
  if (snapshot.cardCount < 1) {
    return 'No prospect cards detected yet';
  }
  if (!snapshot.scrollTargetFound) {
    return 'Scroll target not identified';
  }
  return null;
}

/** Synchronous readiness snapshot (for tests and polling). */
export function assessSalesNavSearchReadiness(
  documentRoot: Document = document,
): SearchReadinessResult {
  const url = documentRoot.defaultView?.location.href ?? '';
  const urlOk = isPeopleSearchUrl(url);
  const containerFound = hasSearchResultsContainer(documentRoot);
  const cardCount = findLeadRows(documentRoot).length;
  const scroll = identifyScrollTargetForReadiness(documentRoot);
  const scrollTargetFound = scroll.found;
  const conditions: SearchReadinessConditions = {
    urlOk,
    containerFound,
    cardCount,
    scrollTargetFound,
  };
  const ready =
    urlOk && containerFound && cardCount >= 1 && scrollTargetFound;
  return {
    ...conditions,
    ready,
    url,
    waitedMs: 0,
    scrollTargetDescription: scroll.description,
    failedCondition: ready
      ? null
      : readinessFailureReason({ ...conditions, url }),
  };
}

/** Wait until SN search cards + scroll target exist (MutationObserver + polling). */
export async function waitForSalesNavSearchReady(
  documentRoot: Document = document,
  timeoutMs: number = SEARCH_READINESS_TIMEOUT_MS,
): Promise<SearchReadinessResult> {
  const started = Date.now();
  const root = documentRoot.body;

  const tryReady = (): SearchReadinessResult | null => {
    const snap = assessSalesNavSearchReadiness(documentRoot);
    if (snap.ready) {
      return { ...snap, waitedMs: Date.now() - started };
    }
    return null;
  };

  const immediate = tryReady();
  if (immediate) return immediate;

  if (typeof MutationObserver === 'undefined') {
    while (Date.now() - started < timeoutMs) {
      await sleep(SEARCH_READINESS_POLL_MS);
      const hit = tryReady();
      if (hit) return hit;
    }
    return {
      ...assessSalesNavSearchReadiness(documentRoot),
      waitedMs: Date.now() - started,
    };
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = (result: SearchReadinessResult) => {
      if (settled) return;
      settled = true;
      observer.disconnect();
      clearInterval(pollTimer);
      clearTimeout(hardTimeout);
      resolve({ ...result, waitedMs: Date.now() - started });
    };

    const observer = new MutationObserver(() => {
      const hit = tryReady();
      if (hit) finish(hit);
    });
    observer.observe(root, { childList: true, subtree: true, attributes: true });

    const pollTimer = setInterval(() => {
      const hit = tryReady();
      if (hit) finish(hit);
    }, SEARCH_READINESS_POLL_MS);

    const hardTimeout = setTimeout(() => {
      finish(assessSalesNavSearchReadiness(documentRoot));
    }, timeoutMs);
  });
}
