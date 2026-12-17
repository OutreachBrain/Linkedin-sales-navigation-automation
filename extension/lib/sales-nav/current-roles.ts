import type { SearchCardCurrentRole } from '../types';
import { isWithinAboutPreviewRegion } from './about-preview';
import { FIELD_SELECTORS, queryFirst } from './selectors';
import { visibleText } from './visible-text';

const ROLE_LINE_SELECTORS = [
  '[data-view-name="search-results-lead-current-positions"] li',
  '.result-lockup__position-company-list li',
  '.result-lockup__position-company',
  '[data-anonymize="position"]',
  'div[data-anonymize="title"]',
];

function parseRoleLine(raw: string): SearchCardCurrentRole {
  const trimmed = raw.replace(/\s+/g, ' ').trim();
  const split = trimmed.split(/\s+@\s+|\s+ at \s+/i);
  if (split.length >= 2) {
    return {
      title: split[0]?.trim() || undefined,
      company: split.slice(1).join(' at ').trim() || undefined,
      raw: trimmed,
    };
  }
  return { raw: trimmed, title: trimmed || undefined };
}

function roleKey(role: SearchCardCurrentRole): string {
  return (role.raw || `${role.title ?? ''}|${role.company ?? ''}`)
    .toLowerCase()
    .trim();
}

/**
 * All visible current-role lines on the search card (0..n).
 * Does not assume a single company; primary row title/company included when present.
 */
export function extractSearchCardCurrentRoles(
  row: Element,
): SearchCardCurrentRole[] {
  const seen = new Set<string>();
  const roles: SearchCardCurrentRole[] = [];

  const addRaw = (raw: string, isPrimary = false) => {
    const parsed = parseRoleLine(raw);
    const key = roleKey(parsed);
    if (!key || seen.has(key)) return;
    seen.add(key);
    roles.push({ ...parsed, isPrimary });
  };

  for (const sel of ROLE_LINE_SELECTORS) {
    row.querySelectorAll(sel).forEach((el) => {
      if (isWithinAboutPreviewRegion(el, row)) return;
      const raw = visibleText(el);
      if (raw.length >= 3) addRaw(raw);
    });
  }

  const primaryTitle = visibleText(queryFirst(row, FIELD_SELECTORS.title));
  const primaryCompany = visibleText(queryFirst(row, FIELD_SELECTORS.company));
  if (primaryTitle || primaryCompany) {
    const raw = [primaryTitle, primaryCompany].filter(Boolean).join(' @ ');
    addRaw(raw, true);
  }

  return roles;
}
