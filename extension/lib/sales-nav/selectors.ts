/** Sales Navigator DOM selectors — update here when LinkedIn changes layout. */

export const SEARCH_RESULTS_ROOT_SELECTORS = [
  '#search-results-container',
  '[data-x--search-results-container]',
  'div[class*="search-results"]',
  'main.scaffold-layout__main',
];

/** Order matters: prefer Sales Nav lead result rows first. */
export const ROW_SELECTORS = [
  '[data-x-search-result="LEAD"]',
  'div[data-view-name="search-results-lead-result"]',
  'li.reusable-search__result-container',
  'ol.search-results__result-list > li',
  'div[data-chameleon-result-urn]',
  'li.artdeco-list__item',
];

export const PROCESSED_ATTR = 'data-pq-processed';

export const FIELD_SELECTORS = {
  name: [
    '[data-anonymize="person-name"]',
    '.result-lockup__name a',
    'span.entity-result__title-text a',
    'a[data-control-name="view_lead_panel_via_search_lead_name"]',
    'a.app-aware-link span[aria-hidden="true"]',
  ],
  headline: [
    '[data-anonymize="headline"]',
    '.result-lockup__highlight-keyword',
    '.entity-result__primary-subtitle',
    '.entity-result__summary',
    '.result-lockup__description',
    'div[class*="primary-subtitle"]',
  ],
  title: [
    '[data-anonymize="title"]',
    '.result-lockup__position-company',
  ],
  company: [
    '[data-anonymize="company-name"]',
    'a[data-anonymize="company-name"]',
  ],
  location: [
    '[data-anonymize="location"]',
    '.result-lockup__misc-item',
    '.entity-result__secondary-subtitle',
  ],
  profileLink: [
    'a[href*="/sales/lead/"]',
    'a[href*="/sales/people/"]',
    'a[href*="/in/"]',
    'a[data-control-name="view_lead_panel_via_search_lead_name"]',
    'a[data-control-name="view_lead_via_search_lead_name"]',
  ],
  expandButton: [
    'button[aria-label*="Expand"]',
    'button.artdeco-button--secondary',
  ],
  aboutBlock: [
    '[data-anonymize="about"]',
    '[data-sn-view-name="search-results-lead-about-preview"]',
    '.result-lockup__summary',
  ],
};

export function queryFirst(root: ParentNode, selectors: string[]): Element | null {
  for (const sel of selectors) {
    const el = root.querySelector(sel);
    if (el) return el;
  }
  return null;
}

export function textOf(el: Element | null | undefined): string {
  return el?.textContent?.trim() ?? '';
}
