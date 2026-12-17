import type { ProspectSnippet } from '../types';
import { normalizeCanonicalProfileUrl } from './canonical-profile-url';
import { extractVisibleAboutPreview } from './about-preview';
import { extractSearchCardCurrentRoles } from './current-roles';
import { extractVisibleSearchHeadline } from './headline';
import { isPeopleSearchUrl } from './search-context';
import {
  FIELD_SELECTORS,
  PROCESSED_ATTR,
  ROW_SELECTORS,
  SEARCH_RESULTS_ROOT_SELECTORS,
  queryFirst,
  textOf,
} from './selectors';

function collectFromLeadLinks(root: ParentNode): Element[] {
  const candidates = new Set<Element>();
  root
    .querySelectorAll('a[href*="/sales/lead/"], a[href*="/sales/people/"]')
    .forEach((anchor) => {
    const row =
      anchor.closest(
        '[data-x-search-result="LEAD"], li.artdeco-list__item, li.reusable-search__result-container, div[data-chameleon-result-urn]',
      ) ?? anchor.parentElement;
    if (row && parseRowElement(row)) candidates.add(row);
  });
  return [...candidates];
}

function collectLeadRowCandidates(root: ParentNode): Element[] {
  const candidates = new Set<Element>();
  for (const sel of ROW_SELECTORS) {
    root.querySelectorAll(sel).forEach((el) => {
      if (parseRowElement(el)) candidates.add(el);
    });
  }
  if (candidates.size === 0) {
    collectFromLeadLinks(root).forEach((el) => candidates.add(el));
  }
  const rows = [...candidates];
  return rows.filter(
    (row) =>
      !rows.some(
        (other) =>
          other !== row &&
          row.contains(other) &&
          parseRowElement(other) !== null,
      ),
  );
}

function searchResultsRoot(documentRoot: Document = document): ParentNode | null {
  for (const sel of SEARCH_RESULTS_ROOT_SELECTORS) {
    const el = documentRoot.querySelector(sel);
    if (el && collectLeadRowCandidates(el).length > 0) return el;
  }
  return null;
}

function pageHref(documentRoot: Document): string {
  return documentRoot.defaultView?.location.href ?? location.href;
}

/** Lead rows only: parseable profile link, prefer innermost matching element. */
export function findLeadRows(documentRoot: Document = document): Element[] {
  if (!isPeopleSearchUrl(pageHref(documentRoot))) {
    return [];
  }

  const scoped = searchResultsRoot(documentRoot);
  if (scoped) {
    const rows = collectLeadRowCandidates(scoped);
    if (rows.length > 0) return rows;
  }
  return collectLeadRowCandidates(documentRoot);
}

/** @deprecated use findLeadRows */
export function findResultRows(documentRoot: Document = document): Element[] {
  return findLeadRows(documentRoot);
}

export function parseRowElement(row: Element): ProspectSnippet | null {
  const linkEl = queryFirst(row, FIELD_SELECTORS.profileLink) as
    | HTMLAnchorElement
    | null;
  const profileUrl = linkEl?.href
    ? normalizeCanonicalProfileUrl(linkEl.href)
    : '';
  if (!profileUrl) return null;
  if (
    !profileUrl.includes('/sales/lead/') &&
    !profileUrl.includes('/in/') &&
    !profileUrl.includes('/sales/people/')
  ) {
    return null;
  }

  let name =
    textOf(queryFirst(row, FIELD_SELECTORS.name)) ||
    textOf(linkEl) ||
    'Unknown';
  name = name.replace(/\s+is reachable$/i, '').trim();
  if (!name || /\bis reachable\b/i.test(name)) return null;

  const headline = extractVisibleSearchHeadline(row);
  const title =
    textOf(queryFirst(row, FIELD_SELECTORS.title)) ||
    headline.split(' · ')[0]?.split(' @ ')[0]?.trim() ||
    headline.split(' @ ')[0]?.trim() ||
    headline.split(' at ')[0]?.trim() ||
    '';
  const company = textOf(queryFirst(row, FIELD_SELECTORS.company));
  const location = textOf(queryFirst(row, FIELD_SELECTORS.location));
  const about = extractVisibleAboutPreview(row, headline);
  const searchCardCurrentRoles = extractSearchCardCurrentRoles(row);

  return {
    name,
    headline: headline || undefined,
    title: title || undefined,
    company: company || undefined,
    location: location || undefined,
    profileUrl,
    about,
    searchCardCurrentRoles:
      searchCardCurrentRoles.length > 0 ? searchCardCurrentRoles : undefined,
  };
}

/** @deprecated use parseRowElement (includes about + roles) */
export function parseRowDetailed(row: Element): ProspectSnippet | null {
  return parseRowElement(row);
}

export function extractNextUnprocessed(
  documentRoot: Document = document,
  seenProfileUrls?: Set<string>,
): { row: Element; snippet: ProspectSnippet } | null {
  const rows = findLeadRows(documentRoot);
  for (const row of rows) {
    const snippet = parseRowElement(row);
    if (!snippet?.profileUrl) continue;

    if (seenProfileUrls?.has(snippet.profileUrl)) continue;
    if (!seenProfileUrls && row.getAttribute(PROCESSED_ATTR) === '1') continue;

    row.setAttribute(PROCESSED_ATTR, '1');
    return { row, snippet };
  }
  return null;
}

export function markProfileUrlProcessed(
  profileUrl: string,
  seenProfileUrls: Set<string>,
): void {
  seenProfileUrls.add(profileUrl);
}

export function countVisibleCandidates(
  documentRoot: Document = document,
  seenProfileUrls?: Set<string>,
): { totalRows: number; unprocessed: number; leadRows: number } {
  const rows = findLeadRows(documentRoot);
  let unprocessed = 0;
  for (const row of rows) {
    const snippet = parseRowElement(row);
    if (!snippet?.profileUrl) continue;
    if (seenProfileUrls?.has(snippet.profileUrl)) continue;
    if (!seenProfileUrls && row.getAttribute(PROCESSED_ATTR) === '1') continue;
    unprocessed += 1;
  }
  return { totalRows: rows.length, unprocessed, leadRows: rows.length };
}

export function tryExpandRow(row: Element): void {
  const btn = queryFirst(row, FIELD_SELECTORS.expandButton) as
    | HTMLButtonElement
    | null;
  if (btn && !btn.disabled) {
    btn.click();
  }
}
