import { normalizeCanonicalProfileUrl } from './canonical-profile-url';
import { findLeadPanelRoot } from './lead-panel';
import { findLeadRows, parseRowElement } from './parser';
import {
  isPeopleSearchUrl,
  rememberPeopleSearchUrl,
  restorePeopleSearchContext,
  waitForPeopleSearchReady,
} from './search-context';
import { queryFirst, textOf } from './selectors';

export { closeLeadPanelAsync } from './lead-panel';

/** @deprecated use closeLeadPanelAsync */
export function closeLeadPanel(): void {
  void import('./lead-panel').then((m) => m.closeLeadPanelAsync());
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function findRowForProfile(profileUrl: string): Element | null {
  const target = normalizeCanonicalProfileUrl(profileUrl);
  for (const row of findLeadRows()) {
    const snippet = parseRowElement(row);
    if (
      snippet &&
      normalizeCanonicalProfileUrl(snippet.profileUrl) === target
    ) {
      return row;
    }
  }
  return null;
}

function clickLeadFromRow(row: Element): void {
  const link = queryFirst(row, [
    'a[href*="/sales/lead/"]',
    'a[href*="/sales/people/"]',
    'a[data-control-name="view_lead_panel_via_search_lead_name"]',
    'a[href*="/in/"]',
  ]) as HTMLAnchorElement | null;
  link?.click();
}

function findLeadPanel(): Element | null {
  return findLeadPanelRoot();
}

function panelLooksLikeLead(panel: Element): boolean {
  return Boolean(
    panel.querySelector(
      '[data-anonymize="person-name"], [data-sn-view-name="lead-panel"]',
    ),
  );
}

export async function ensureLeadPanelOpen(profileUrl: string): Promise<Element> {
  rememberPeopleSearchUrl();

  let panel = findLeadPanel();
  if (panel && panelLooksLikeLead(panel)) return panel;

  if (!isPeopleSearchUrl()) {
    await restorePeopleSearchContext();
    await waitForPeopleSearchReady();
  }

  const row = findRowForProfile(profileUrl);
  if (row) clickLeadFromRow(row);
  await sleep(2400);

  panel = findLeadPanel();
  if (panel && panelLooksLikeLead(panel)) return panel;

  throw new Error('Could not open lead panel for enrichment');
}

function collectPanelText(panel: Element, selectors: string[]): string {
  const parts: string[] = [];
  for (const sel of selectors) {
    panel.querySelectorAll(sel).forEach((el) => {
      const t = el.textContent?.trim();
      if (t && t.length > 2) parts.push(t);
    });
  }
  return [...new Set(parts)].join('\n').slice(0, 8000);
}

async function openAccountTabInPanel(panel: Element): Promise<void> {
  const tabBtn = queryFirst(panel, [
    'button[aria-label="Account"]',
    'button[aria-label*="Account"]',
    'button[data-control-name*="account"]',
    '[data-sn-view-name="lead-panel-account-tab"]',
  ]) as HTMLButtonElement | null;
  tabBtn?.click();
  await sleep(1600);
}

export async function enrichLeadProfile(
  profileUrl: string,
): Promise<Partial<import('../types').ProspectSnippet>> {
  rememberPeopleSearchUrl();
  const panel = await ensureLeadPanelOpen(profileUrl);

  const about = collectPanelText(panel, [
    '[data-anonymize="about"]',
    'section[id*="about"]',
    '[data-sn-view-name="lead-about"]',
  ]);
  const experience = collectPanelText(panel, [
    '[data-anonymize="experience"]',
    '[data-sn-view-name="lead-experience"]',
    'section[id*="experience"]',
  ]);
  const specialties = collectPanelText(panel, [
    '[data-anonymize="specialties"]',
    '[data-sn-view-name="lead-skills"]',
  ]);
  const title = textOf(
    queryFirst(panel, [
      '[data-anonymize="title"]',
      '[data-anonymize="headline"]',
    ]),
  );
  const company = textOf(
    queryFirst(panel, ['[data-anonymize="company-name"]']),
  );

  return {
    about: about || undefined,
    experience: experience || undefined,
    specialties: specialties || undefined,
    title: title || undefined,
    company: company || undefined,
  };
}

export async function enrichCompany(
  profileUrl: string,
): Promise<Partial<import('../types').ProspectSnippet>> {
  rememberPeopleSearchUrl();
  const panel = await ensureLeadPanelOpen(profileUrl);
  await openAccountTabInPanel(panel);

  const scope = findLeadPanel() ?? panel;
  const companyDescription = collectPanelText(scope, [
    '[data-anonymize="company-blurb"]',
    '[data-anonymize="about"]',
    '[data-sn-view-name="account-about"]',
    'section[id*="about"]',
  ]);
  const industry = textOf(
    queryFirst(scope, [
      '[data-anonymize="industry"]',
      '[data-sn-view-name="account-industry"]',
    ]),
  );
  const companySize = textOf(
    queryFirst(scope, [
      '[data-anonymize="company-size"]',
      '[data-sn-view-name="account-company-size"]',
    ]),
  );
  const company = textOf(
    queryFirst(scope, ['[data-anonymize="company-name"]']),
  );

  return {
    company: company || undefined,
    companyDescription: companyDescription || undefined,
    industry: industry || undefined,
    companySize: companySize || undefined,
  };
}
