import {
  companyScopedProfileText,
  extractBestProductEvidence,
  icpRequiresOwnB2BSoftwareProduct,
  detectProductTypeForText,
} from './b2b-software-product-evidence.js';
import { stripCompanyNameFromText } from './campaign-evidence.js';
import type { ProspectSnippet } from './schemas.js';
import {
  collectCurrentCompanyNames,
  serviceEvidenceMatchesQualifyingCompany,
} from './service-evidence-company-alignment.js';
import type { RoleCompanySlot } from './role-company-alignment.js';

export interface RoleCompanySlotLike {
  company: string;
  title: string | null;
  description: string | null;
}

export type ServiceEvidenceSource =
  | 'headline'
  | 'about'
  | 'experience_description'
  | 'company_description';

const LEADERSHIP_ONLY =
  /^(?:co-?founders?|founders?|owners?|ceos?|presidents?|managing directors?|partners?|entrepreneurs?)(?:\s*[,/&|]\s*(?:co-?founders?|founders?|owners?|ceos?|presidents?|partners?))*\.?$/i;

const BIOGRAPHY_MARKERS =
  /\b(taught me|work ethic|by having me|when i was|my (?:father|mother|parents|family)|grew up|childhood|clean offices|other taught)\b/i;

const GENERIC_SALES_WITHOUT_SERVICE =
  /\b(sales channels|pipeline growth|grew sales|increased sales|sales experience|business development)\b/i;

const CLIENT_FACING_SERVICE =
  /\b(for clients|for b2b|we help|we provide|our (?:team|agency|company) (?:helps|provides|offers|delivers)|services include|outsourced|as a service|generating (?:qualified )?(?:leads|meetings|conversations|opportunities) (?:for|to)|book(?:ing)? (?:qualified )?(?:sales )?meetings|appointment setting|meeting booking|cold email|linkedin outreach|outsourced sdr|outbound prospecting|b2b lead generation|lead generation (?:for|agency)|executive search|staffing (?:and|&)? recruiting|recruitment agency|talent placement)\b/i;

const SERVICE_STOPWORDS = new Set([
  'founder',
  'founders',
  'sales',
  'growth',
  'business',
  'company',
  'services',
  'service',
  'clients',
  'client',
  'offer',
  'offers',
  'provide',
  'qualified',
  'prospect',
  'prospects',
  'pipeline',
  'channels',
  'development',
  'entrepreneur',
  'leader',
  'leadership',
  'co-founder',
  'cofounder',
]);

/** Multi-word and distinctive single concepts from the active campaign (not a fixed industry list). */
export function extractCampaignServiceConcepts(
  icp: string,
  mustHave?: string,
): string[] {
  const combined = `${icp}\n${mustHave ?? ''}`.toLowerCase();
  const concepts = new Set<string>();

  for (const match of combined.match(
    /\b[a-z0-9][a-z0-9-]*(?:\s+[a-z0-9][a-z0-9-]*){1,4}\b/g,
  ) ?? []) {
    const phrase = match.trim();
    const words = phrase.split(/\s+/);
    const hasAnchor = words.some(
      (w) => w.length >= 5 && !SERVICE_STOPWORDS.has(w.replace(/-/g, '')),
    );
    if (phrase.length >= 12 && hasAnchor) concepts.add(phrase);
  }

  for (const match of combined.match(
    /\b(appointment setting|meeting booking|booked meetings|qualified sales meetings|outbound prospecting|cold email|linkedin outreach|outsourced sdr|sales development|b2b lead generation|executive search|technical search|gtm search|staffing agency|recruitment agency|talent placement|lead generation)\b/g,
  ) ?? []) {
    concepts.add(match.trim());
  }

  return [...concepts].sort((a, b) => b.length - a.length);
}

function normalizeBlob(text: string): string {
  return text.replace(/\s+/g, ' ').trim().toLowerCase();
}

function conceptMatchesText(concept: string, blob: string): boolean {
  const c = normalizeBlob(concept);
  if (!c) return false;
  if (blob.includes(c)) return true;
  const parts = c.split(/\s+/).filter((w) => w.length >= 4);
  if (parts.length >= 2) {
    let idx = 0;
    for (const part of parts) {
      const found = blob.indexOf(part, idx);
      if (found < 0) return false;
      idx = found + part.length;
    }
    return true;
  }
  return false;
}

export function isInsufficientServiceEvidenceSnippet(snippet: string): boolean {
  const raw = snippet.replace(/\s+/g, ' ').trim();
  if (!raw) return true;
  if (raw.length <= 24 && LEADERSHIP_ONLY.test(raw)) return true;
  if (BIOGRAPHY_MARKERS.test(raw)) return true;
  if (
    GENERIC_SALES_WITHOUT_SERVICE.test(raw) &&
    !CLIENT_FACING_SERVICE.test(raw)
  ) {
    return true;
  }
  const blob = normalizeBlob(raw);
  if (
    blob.length <= 16 &&
    /^(co-?founders?|founders?|sales|growth|entrepreneur|pipeline|business development)$/.test(
      blob,
    )
  ) {
    return true;
  }
  return false;
}

/** Substantive client-facing service fit for the current campaign (guards; not keyword-only). */
export function isSubstantiveCampaignServiceEvidence(
  snippet: string,
  icp: string,
  mustHave?: string,
): boolean {
  const raw = snippet.replace(/\s+/g, ' ').trim();
  if (!raw || isInsufficientServiceEvidenceSnippet(raw)) return false;

  const blob = normalizeBlob(stripCompanyNameFromText(raw, ''));
  if (CLIENT_FACING_SERVICE.test(blob)) return true;

  const concepts = extractCampaignServiceConcepts(icp, mustHave);
  if (concepts.length === 0) return false;

  return concepts.some((concept) => conceptMatchesText(concept, blob));
}

export function bestSubstantiveEvidenceSnippet(
  fieldText: string,
  icp: string,
  mustHave?: string,
): string | null {
  const raw = fieldText.replace(/\s+/g, ' ').trim();
  if (!raw) return null;

  if (isSubstantiveCampaignServiceEvidence(raw, icp, mustHave)) {
    return raw.length <= 200 ? raw : `${raw.slice(0, 197)}…`;
  }

  const sentences = raw.split(/(?<=[.!?])\s+|\n+/);
  for (const sentence of sentences) {
    const s = sentence.trim();
    if (s.length >= 12 && isSubstantiveCampaignServiceEvidence(s, icp, mustHave)) {
      return s.length <= 200 ? s : `${s.slice(0, 197)}…`;
    }
  }

  const concepts = extractCampaignServiceConcepts(icp, mustHave);
  const lower = normalizeBlob(raw);
  for (const concept of concepts) {
    if (!conceptMatchesText(concept, lower)) continue;
    const anchor = concept.split(/\s+/).find((w) => w.length >= 5) ?? concept;
    const idx = lower.indexOf(anchor);
    if (idx >= 0) {
      const snippet = raw.slice(
        Math.max(0, idx - 40),
        Math.min(raw.length, idx + 120),
      ).trim();
      if (isSubstantiveCampaignServiceEvidence(snippet, icp, mustHave)) {
        return snippet.length <= 200 ? snippet : `${snippet.slice(0, 197)}…`;
      }
    }
  }

  return null;
}

export interface SubstantiveServiceEvidence {
  serviceEvidence: string;
  serviceEvidenceSource: ServiceEvidenceSource;
}

function normalizeCompanyKey(company: string): string {
  return company.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function findSubstantiveServiceEvidenceForSlot(
  slot: RoleCompanySlotLike,
  prospect: ProspectSnippet,
  allSlots: RoleCompanySlotLike[],
  icp: string,
  mustHave?: string,
): SubstantiveServiceEvidence | null {
  if (icpRequiresOwnB2BSoftwareProduct(icp, mustHave)) {
    const roleSlot: RoleCompanySlot = {
      company: slot.company,
      title: slot.title,
      description: slot.description,
    };
    const allRoleSlots = allSlots.map((s) => ({
      company: s.company,
      title: s.title,
      description: s.description,
    }));
    const scoped = companyScopedProfileText(roleSlot, prospect, allRoleSlots);
    const productType = detectProductTypeForText(scoped);
    if (
      productType === 'it_services' ||
      productType === 'none' ||
      productType === 'ambiguous_platform' ||
      productType === 'network_or_media_platform'
    ) {
      return null;
    }
    const snippet = extractBestProductEvidence(scoped);
    if (!snippet) return null;
    const currentCompanies = collectCurrentCompanyNames(prospect);
    if (
      !serviceEvidenceMatchesQualifyingCompany(
        snippet,
        slot.company,
        currentCompanies,
      )
    ) {
      return null;
    }
    return { serviceEvidence: snippet, serviceEvidenceSource: 'about' };
  }

  const companyKey = normalizeCompanyKey(slot.company);
  const primaryKey = normalizeCompanyKey(prospect.company ?? '');
  const singleSlot = allSlots.length === 1;

  const fields: { text: string | null | undefined; source: ServiceEvidenceSource }[] =
    [];

  if (slot.description?.trim()) {
    fields.push({
      text: slot.description,
      source: 'experience_description',
    });
  }

  const attachProfile =
    singleSlot || (primaryKey && primaryKey === companyKey);

  if (attachProfile) {
    fields.push(
      { text: prospect.headline, source: 'headline' },
      { text: prospect.about, source: 'about' },
      { text: prospect.companyDescription, source: 'company_description' },
    );
  }

  const currentCompanies = collectCurrentCompanyNames(prospect);

  for (const { text, source } of fields) {
    const snippet = bestSubstantiveEvidenceSnippet(text ?? '', icp, mustHave);
    if (
      snippet &&
      serviceEvidenceMatchesQualifyingCompany(
        snippet,
        slot.company,
        currentCompanies,
      )
    ) {
      return { serviceEvidence: snippet, serviceEvidenceSource: source };
    }
  }

  return null;
}

export function hasSubstantiveCampaignServiceInText(
  text: string,
  icp: string,
  mustHave?: string,
): boolean {
  return bestSubstantiveEvidenceSnippet(text, icp, mustHave) != null;
}
