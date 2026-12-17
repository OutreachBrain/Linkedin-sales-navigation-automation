import { normalizeCanonicalProfileUrl } from './canonical-profile-url';
import { findPaginationElement } from './pagination';
import { scanVisibleProspectSnippets } from './scan-prospects';

const NEXT_CONTROL_SELECTORS = [
  'button.artdeco-pagination__button--next',
  'button[aria-label="Next"]',
  'button[aria-label*="Next"]',
  '[data-test-pagination-page-btn="next"]',
  'li.artdeco-pagination__indicator--active + li button',
];

export interface PaginationNavState {
  nextPageExists: boolean;
  nextPageEnabled: boolean;
  currentPageNumber: number | null;
}

function parsePageNumber(text: string): number | null {
  const n = parseInt(text.replace(/\D/g, ''), 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function readCurrentPageNumber(
  documentRoot: Document = document,
): number | null {
  const root = findPaginationElement(documentRoot) ?? documentRoot;
  const active = root.querySelector(
    'button.artdeco-pagination__indicator--active, li.active button, [aria-current="page"]',
  );
  if (active) {
    const n = parsePageNumber(
      (active.textContent ?? active.getAttribute('aria-label') ?? '').trim(),
    );
    if (n != null) return n;
  }
  const indicator = root.querySelector('.artdeco-pagination__indicator-text');
  if (indicator?.textContent) {
    const match = indicator.textContent.match(/(\d+)\s*\/\s*(\d+)/);
    if (match) return parsePageNumber(match[1]!);
  }
  return null;
}

export function findNextPageControl(
  documentRoot: Document = document,
): HTMLButtonElement | null {
  const paginationRoot = findPaginationElement(documentRoot);
  const scope = paginationRoot ?? documentRoot;
  for (const sel of NEXT_CONTROL_SELECTORS) {
    const el = scope.querySelector(sel);
    if (el instanceof HTMLButtonElement) return el;
    if (el instanceof HTMLElement) {
      const btn = el.closest('button');
      if (btn) return btn;
    }
  }
  return null;
}

export function isNextControlEnabled(button: HTMLButtonElement): boolean {
  if (button.disabled) return false;
  const aria = button.getAttribute('aria-disabled');
  if (aria === 'true') return false;
  const view = button.ownerDocument.defaultView;
  if (view) {
    const style = view.getComputedStyle(button);
    if (style.pointerEvents === 'none') return false;
    if (parseFloat(style.opacity) < 0.4) return false;
  }
  if (
    button.classList.contains('artdeco-button--disabled') ||
    button.classList.contains('disabled')
  ) {
    return false;
  }
  return true;
}

export function readPaginationNavState(
  documentRoot: Document = document,
): PaginationNavState {
  const nextBtn = findNextPageControl(documentRoot);
  return {
    nextPageExists: nextBtn != null,
    nextPageEnabled: nextBtn != null && isNextControlEnabled(nextBtn),
    currentPageNumber: readCurrentPageNumber(documentRoot),
  };
}

export function clickNextResultsPage(
  documentRoot: Document = document,
): { clicked: boolean; error?: string } {
  const nextBtn = findNextPageControl(documentRoot);
  if (!nextBtn) {
    return { clicked: false, error: 'Next control not found' };
  }
  if (!isNextControlEnabled(nextBtn)) {
    return { clicked: false, error: 'Next control is disabled' };
  }
  nextBtn.click();
  return { clicked: true };
}

export interface PageTransitionSnapshot {
  pageNumber: number | null;
  pageUrl: string;
  visibleProspectIds: string[];
}

export function readPageTransitionSnapshot(
  documentRoot: Document = document,
): PageTransitionSnapshot {
  const snippets = scanVisibleProspectSnippets(documentRoot);
  const visibleProspectIds = snippets.map((s) =>
    normalizeCanonicalProfileUrl(s.profileUrl),
  );
  const view = documentRoot.defaultView;
  return {
    pageNumber: readCurrentPageNumber(documentRoot),
    pageUrl: view?.location?.href ?? '',
    visibleProspectIds,
  };
}
