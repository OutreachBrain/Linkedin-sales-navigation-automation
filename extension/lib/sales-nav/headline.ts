import { FIELD_SELECTORS, queryFirst, textOf } from './selectors';

const HEADLINE_PART_SELECTORS = [
  '[data-anonymize="headline"]',
  '.result-lockup__highlight-keyword',
  '.entity-result__primary-subtitle',
  '.entity-result__summary',
  'span[data-anonymize="title"]',
  '.result-lockup__position-company',
  '.result-lockup__description',
  'div[class*="primary-subtitle"]',
  'div[class*="secondary-subtitle"]',
];

/** Full visible headline / subheadline block from a Sales Nav search result row. */
export function extractVisibleSearchHeadline(row: Element): string {
  const parts: string[] = [];

  for (const sel of HEADLINE_PART_SELECTORS) {
    row.querySelectorAll(sel).forEach((el) => {
      const t = el.textContent?.replace(/\s+/g, ' ').trim();
      if (t && t.length > 1) parts.push(t);
    });
  }

  const primary = textOf(queryFirst(row, FIELD_SELECTORS.headline));
  if (primary) parts.unshift(primary);

  const title = textOf(queryFirst(row, FIELD_SELECTORS.title));
  const company = textOf(queryFirst(row, FIELD_SELECTORS.company));
  if (title && company) {
    parts.push(`${title} @ ${company}`);
  } else if (title) {
    parts.push(title);
  }

  const seen = new Set<string>();
  const unique: string[] = [];
  for (const p of parts) {
    const key = p.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(p);
  }

  return unique.join(' · ').slice(0, 500);
}
