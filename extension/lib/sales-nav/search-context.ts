import { hasLeadPanelOpen } from './lead-panel';
import { SEARCH_RESULTS_ROOT_SELECTORS } from './selectors';

const STORAGE_KEY = 'pq:people-search-url';

/** Query params Sales Nav adds when a lead side panel is open. */
const PANEL_QUERY_KEYS = [
  'lead',
  'leadId',
  'leadUrn',
  'profileId',
  'viewLeadModal',
  'anchor',
];

export function isPeopleSearchUrl(href: string = location.href): boolean {
  try {
    const path = new URL(href).pathname;
    return /\/sales\/search\/people\b/.test(path);
  } catch {
    return false;
  }
}

export function canonicalPeopleSearchUrl(href: string = location.href): string | null {
  if (!isPeopleSearchUrl(href)) return null;
  try {
    const u = new URL(href);
    for (const key of PANEL_QUERY_KEYS) {
      u.searchParams.delete(key);
    }
    u.hash = '';
    return u.toString();
  } catch {
    return null;
  }
}

function urlsMatchForSearch(a: string, b: string): boolean {
  const ca = canonicalPeopleSearchUrl(a);
  const cb = canonicalPeopleSearchUrl(b);
  if (!ca || !cb) return false;
  return ca.replace(/\/$/, '') === cb.replace(/\/$/, '');
}

/** Remember people search without lead-panel query params. */
export function rememberPeopleSearchUrl(): string | null {
  const canonical = canonicalPeopleSearchUrl();
  if (!canonical) return null;
  sessionStorage.setItem(STORAGE_KEY, canonical);
  return canonical;
}

/** Saved search URL; never overwritten by panel-deep-linked URLs. */
export function getSavedPeopleSearchUrl(): string | null {
  const saved = sessionStorage.getItem(STORAGE_KEY);
  if (saved && isPeopleSearchUrl(saved)) return saved;
  return canonicalPeopleSearchUrl();
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function hasSearchResultsDom(): boolean {
  for (const sel of SEARCH_RESULTS_ROOT_SELECTORS) {
    if (document.querySelector(sel)) return true;
  }
  return document.querySelector('[data-x-search-result="LEAD"]') != null;
}

export async function waitForPeopleSearchReady(timeoutMs = 14_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (isPeopleSearchUrl() && hasSearchResultsDom() && !hasLeadPanelOpen()) {
      return;
    }
    await sleep(250);
  }
}

/**
 * Navigate back when the tab left people search (e.g. company page).
 * Does not close the lead panel when URL is unchanged (common on SN).
 */
export async function restorePeopleSearchContext(): Promise<void> {
  const target = getSavedPeopleSearchUrl();
  if (!target) return;

  const leftSearch =
    !isPeopleSearchUrl() || !urlsMatchForSearch(location.href, target);

  if (leftSearch) {
    window.location.assign(target);
    await waitForPeopleSearchReady();
  }
}
