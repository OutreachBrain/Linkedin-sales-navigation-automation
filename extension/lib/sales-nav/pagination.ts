import { rankProspectScrollContainers } from './scroll-search-results';

const PAGINATION_SELECTORS = [
  'nav.artdeco-pagination',
  '.artdeco-pagination',
  '[data-sn-view-name*="search-results-pagination"]',
  '[data-sn-view-name*="pagination"]',
  'div[class*="search-results__pagination"]',
  'button[aria-label*="Next"]',
  'button[aria-label*="Previous"]',
  'ul.artdeco-pagination__pages',
];

export const SCROLL_BOTTOM_THRESHOLD_PX = 200;
export const PAGINATION_VIEWPORT_THRESHOLD_PX = 120;

function isDisplayed(el: Element): boolean {
  const view = el.ownerDocument.defaultView;
  if (!view) return true;
  const style = view.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden') return false;
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

/** First matching pagination node in the document (may be off-screen). */
export function findPaginationElement(
  documentRoot: Document = document,
): Element | null {
  for (const sel of PAGINATION_SELECTORS) {
    const el = documentRoot.querySelector(sel);
    if (el && isDisplayed(el)) return el;
  }
  return null;
}

export function paginationExistsInDom(
  documentRoot: Document = document,
): boolean {
  return findPaginationElement(documentRoot) != null;
}

function pageScrollElement(documentRoot: Document): Element {
  return (
    documentRoot.scrollingElement ??
    documentRoot.documentElement ??
    documentRoot.body
  );
}

export interface ScrollContainerMetrics {
  scrollContainer: string;
  scrollTop: number;
  clientHeight: number;
  scrollHeight: number;
  distanceFromBottom: number;
  atBottom: boolean;
}

function metricsForElement(
  el: Element,
  label: string,
  thresholdPx: number,
): ScrollContainerMetrics {
  const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
  return {
    scrollContainer: label,
    scrollTop: el.scrollTop,
    clientHeight: el.clientHeight,
    scrollHeight: el.scrollHeight,
    distanceFromBottom,
    atBottom:
      el.scrollHeight > el.clientHeight + 2 &&
      distanceFromBottom <= thresholdPx,
  };
}

/** Primary scroll container metrics (results list container, else document). */
export function readScrollContainerMetrics(
  documentRoot: Document = document,
  thresholdPx: number = SCROLL_BOTTOM_THRESHOLD_PX,
): ScrollContainerMetrics {
  const containers = rankProspectScrollContainers(documentRoot);
  if (containers.length > 0) {
    const el = containers[0]!;
    const tag = el.tagName.toLowerCase();
    const id = el.id ? `#${el.id}` : '';
    return metricsForElement(el, `${tag}${id}`, thresholdPx);
  }
  const pageEl = pageScrollElement(documentRoot);
  return metricsForElement(pageEl, 'document', thresholdPx);
}

function isRectInViewport(
  rect: DOMRect,
  viewportHeight: number,
  thresholdPx: number,
): boolean {
  return rect.top <= viewportHeight + thresholdPx && rect.bottom >= -thresholdPx;
}

function isRectInContainerViewport(
  rect: DOMRect,
  container: Element,
  thresholdPx: number,
): boolean {
  const containerRect = container.getBoundingClientRect();
  const visibleTop = containerRect.top - thresholdPx;
  const visibleBottom = containerRect.bottom + thresholdPx;
  return rect.bottom >= visibleTop && rect.top <= visibleBottom;
}

/**
 * Pagination is "reached" only when its footer is in/near the visible viewport
 * (window or results scroll container), not merely present in the DOM.
 */
export function isPaginationReached(
  documentRoot: Document = document,
  thresholdPx: number = PAGINATION_VIEWPORT_THRESHOLD_PX,
): boolean {
  const el = findPaginationElement(documentRoot);
  if (!el) return false;

  const view = documentRoot.defaultView;
  if (!view) return false;
  const rect = el.getBoundingClientRect();

  const containers = rankProspectScrollContainers(documentRoot);
  if (containers.length > 0) {
    return isRectInContainerViewport(rect, containers[0]!, thresholdPx);
  }
  return isRectInViewport(rect, view.innerHeight, thresholdPx);
}

/** @deprecated use isPaginationReached — existence-only check caused false completes */
export function detectPaginationVisible(
  documentRoot: Document = document,
): boolean {
  return isPaginationReached(documentRoot);
}

export function isScrollNearBottom(
  documentRoot: Document = document,
  thresholdPx: number = SCROLL_BOTTOM_THRESHOLD_PX,
): boolean {
  return readScrollContainerMetrics(documentRoot, thresholdPx).atBottom;
}

export interface BuildPageSignals {
  paginationExists: boolean;
  /** Pagination footer is visible/near the results scroll viewport. */
  paginationVisible: boolean;
  paginationReached: boolean;
  scrollNearBottom: boolean;
  scrollMetrics: ScrollContainerMetrics;
}

export function readBuildPageSignals(
  documentRoot: Document = document,
): BuildPageSignals {
  const scrollMetrics = readScrollContainerMetrics(documentRoot);
  const paginationVisible = isPaginationReached(documentRoot);
  return {
    paginationExists: paginationExistsInDom(documentRoot),
    paginationVisible,
    paginationReached: paginationVisible,
    scrollNearBottom: scrollMetrics.atBottom,
    scrollMetrics,
  };
}
