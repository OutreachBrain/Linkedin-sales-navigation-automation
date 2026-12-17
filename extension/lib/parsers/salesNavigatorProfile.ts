import type { ExperienceEntry, ProspectSnippet } from '../types';
import {
  formatExperienceEntriesForApi,
  parseExperienceEntriesFromPanel,
} from './experience-entries';
import { parseExperienceEntriesFromRawText } from './experience-from-text';
import { sanitizeProspectFieldValue } from '../prospect-field-quality';
import {
  expandAboutSection,
  expandLatestExperienceDescription,
  extractAboutFromLeadPanel,
} from './profile-enrichment-extract';
import { extractLatestExperienceFromLeadPanel } from './latest-experience-extract';
import { ensureLeadPanelOpen } from '../sales-nav/enrich';
import { extractLinkedInMemberUrlFromLeadPanel } from '../sales-nav/extract-linkedin-url-from-panel';
import type { LatestExperience } from '../types';
import { findLeadPanelRoot } from '../sales-nav/lead-panel';
import { queryFirst, textOf } from '../sales-nav/selectors';

export { parseExperienceEntriesFromPanel, formatExperienceEntriesForApi } from './experience-entries';

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function collectPanelText(panel: Element, selectors: string[]): string {
  const parts: string[] = [];
  for (const sel of selectors) {
    panel.querySelectorAll(sel).forEach((el) => {
      const t = el.textContent?.trim();
      if (t && t.length > 2) parts.push(t);
    });
  }
  return [...new Set(parts)].join('\n').slice(0, 12000);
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

function primaryCurrentRole(
  entries: ExperienceEntry[],
): { title?: string; company?: string } {
  const current = entries.filter((e) => e.isCurrent);
  const pick = current[0] ?? entries[0];
  if (!pick) return {};
  return {
    title: pick.title ?? undefined,
    company: pick.company ?? undefined,
  };
}

export interface FullProfileScrape extends Partial<ProspectSnippet> {
  experienceEntries?: ExperienceEntry[];
  linkedinUrl?: string | null;
  linkedinUrlStatus?: import('../types').LinkedInUrlStatus;
}

export async function scrapeSalesNavigatorFullProfile(
  profileUrl: string,
): Promise<FullProfileScrape> {
  const panel = await ensureLeadPanelOpen(profileUrl);

  await expandAboutSection(panel);
  const aboutText = extractAboutFromLeadPanel(panel);
  await expandLatestExperienceDescription(panel);
  const latestExperience: LatestExperience | null =
    await extractLatestExperienceFromLeadPanel(panel);

  const name = textOf(
    queryFirst(panel, [
      '[data-anonymize="person-name"]',
      'h1[data-anonymize="person-name"]',
    ]),
  );
  const headline = textOf(
    queryFirst(panel, [
      '[data-anonymize="headline"]',
      '[data-anonymize="title"]',
    ]),
  );
  const location = textOf(
    queryFirst(panel, ['[data-anonymize="location"]']),
  );

  const experienceRaw = collectPanelText(panel, [
    '[data-anonymize="experience"]',
    '[data-sn-view-name="lead-experience"]',
    'section[id*="experience"]',
  ]);

  let experienceEntries = parseExperienceEntriesFromPanel(panel);
  if (experienceEntries.length === 0 && experienceRaw) {
    experienceEntries = parseExperienceEntriesFromRawText(experienceRaw);
  }

  const experience =
    experienceRaw ||
    (experienceEntries.length > 0
      ? formatExperienceEntriesForApi(experienceEntries)
      : undefined);

  const specialties = collectPanelText(panel, [
    '[data-anonymize="specialties"]',
    '[data-sn-view-name="lead-skills"]',
  ]);

  let title = textOf(
    queryFirst(panel, ['[data-anonymize="title"]']),
  );
  let company = textOf(
    queryFirst(panel, ['[data-anonymize="company-name"]']),
  );

  const fromRole = primaryCurrentRole(experienceEntries);
  if (!title && fromRole.title) title = fromRole.title;
  if (!company && fromRole.company) company = fromRole.company;

  await openAccountTabInPanel(panel);
  const scope = findLeadPanelRoot() ?? panel;

  const companyDescription = collectPanelText(scope, [
    '[data-anonymize="company-blurb"]',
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
  const accountCompany = textOf(
    queryFirst(scope, ['[data-anonymize="company-name"]']),
  );
  if (!company && accountCompany) company = accountCompany;

  const linkedinUrl = await extractLinkedInMemberUrlFromLeadPanel();
  const linkedinUrlStatus = linkedinUrl ? 'resolved' : 'unresolved';

  const out: FullProfileScrape = {
    profileUrl,
    linkedinUrl,
    linkedinUrlStatus,
    name: sanitizeProspectFieldValue(name),
    headline: sanitizeProspectFieldValue(headline),
    location: sanitizeProspectFieldValue(location),
    about: aboutText ?? undefined,
    latestExperience: latestExperience ?? undefined,
    experience: experience || undefined,
    experienceEntries: experienceEntries.length ? experienceEntries : undefined,
    specialties: sanitizeProspectFieldValue(specialties),
    title: sanitizeProspectFieldValue(title),
    company: sanitizeProspectFieldValue(company),
    companyDescription: sanitizeProspectFieldValue(companyDescription),
    industry: sanitizeProspectFieldValue(industry),
    companySize: sanitizeProspectFieldValue(companySize),
  };

  return Object.fromEntries(
    Object.entries(out).filter(([, v]) => v != null && v !== ''),
  ) as FullProfileScrape;
}
