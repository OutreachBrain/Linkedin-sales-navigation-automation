import { isPeopleSearchUrl } from './search-context';

export interface SearchContext {
  geography?: string | null;
  companyHeadcount?: string | null;
  industry?: string | null;
  titleFilters?: string[];
  /** Raw visible filter chip labels from the search page. */
  rawFilterLabels?: string[];
}

const FILTER_CHIP_SELECTORS = [
  '.search-reusables__filter-value-result',
  '[data-search-reusables-filter-value]',
  '.artdeco-chip__text',
  '.search-spotlights__filter-list-item',
  '[data-sn-view-name*="search-filters"] button',
  '[data-sn-view-name*="filter"] span',
];

const HEADCOUNT_RE =
  /\b(\d+\s*[-–]\s*\d+\s+employees?|\d+\+\s+employees?|self-employed|1-10|11-50|51-200|201-500|501-1,000|1,001-5,000|5,001-10,000|10,001\+)\b/i;

function cleanLabel(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim();
}

function uniqueLabels(labels: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const l of labels) {
    const c = cleanLabel(l);
    if (!c || c.length < 2 || seen.has(c.toLowerCase())) continue;
    seen.add(c.toLowerCase());
    out.push(c);
  }
  return out;
}

function collectFilterLabels(documentRoot: Document): string[] {
  const labels: string[] = [];
  for (const sel of FILTER_CHIP_SELECTORS) {
    for (const el of documentRoot.querySelectorAll(sel)) {
      const t = cleanLabel(el.textContent ?? '');
      if (t.length >= 2 && t.length <= 120) labels.push(t);
    }
  }
  return uniqueLabels(labels);
}

function inferGeography(labels: string[]): string | null {
  for (const label of labels) {
    if (
      /\b(united states|canada|united kingdom|europe|emea|apac|north america)\b/i.test(
        label,
      ) ||
      (label.includes(',') && label.length <= 80)
    ) {
      return label;
    }
  }
  return null;
}

function inferHeadcount(labels: string[]): string | null {
  for (const label of labels) {
    if (HEADCOUNT_RE.test(label)) return label;
  }
  return null;
}

function inferIndustry(labels: string[]): string | null {
  for (const label of labels) {
    if (
      /\b(industry|industries|software|staffing|financial services|marketing|healthcare)\b/i.test(
        label,
      )
    ) {
      return label;
    }
  }
  return null;
}

function inferTitleFilters(labels: string[]): string[] {
  const titles: string[] = [];
  for (const label of labels) {
    if (
      /\b(founder|ceo|president|owner|director|partner|head of|vp|vice president|title)\b/i.test(
        label,
      )
    ) {
      titles.push(label);
    }
  }
  return titles;
}

/** Read visible Sales Navigator search filters (supporting context only). */
export function readSalesNavSearchContext(
  documentRoot: Document = document,
): SearchContext | null {
  if (!isPeopleSearchUrl(documentRoot.defaultView?.location.href ?? '')) {
    return null;
  }
  const rawFilterLabels = collectFilterLabels(documentRoot);
  if (rawFilterLabels.length === 0) return null;

  return {
    geography: inferGeography(rawFilterLabels),
    companyHeadcount: inferHeadcount(rawFilterLabels),
    industry: inferIndustry(rawFilterLabels),
    titleFilters: inferTitleFilters(rawFilterLabels),
    rawFilterLabels,
  };
}
