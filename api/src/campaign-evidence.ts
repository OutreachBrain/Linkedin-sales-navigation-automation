import {
  findSoftwareProductQualifyingCandidate,
  icpRequiresOwnB2BSoftwareProduct,
} from './b2b-software-product-evidence.js';
import type { ProspectSnippet } from './schemas.js';

export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Remove company name so company-name tokens cannot imply services. */
export function stripCompanyNameFromText(
  text: string,
  company: string,
): string {
  if (!company.trim()) return text;
  return text.replace(new RegExp(escapeRegExp(company.trim()), 'gi'), ' ');
}

const GENERIC_CAMPAIGN_TERMS = new Set([
  'services',
  'provide',
  'clients',
  'company',
  'must',
  'have',
  'criteria',
]);

const STOPWORDS = new Set([
  'founders',
  'founder',
  'agency',
  'agencies',
  'company',
  'companies',
  'business',
  'senior',
  'level',
  'minimum',
  'score',
  'their',
  'should',
  'would',
  'owners',
  'owner',
  'chief',
  'executive',
  'officer',
  'president',
  'states',
  'united',
  'american',
  'target',
  'qualified',
  'prospects',
  'prospect',
  'sales',
  'navigator',
  'linkedin',
  'people',
  'search',
  'with',
  'that',
  'must',
  'have',
  'from',
  'only',
  'when',
  'than',
  'more',
  'less',
  'between',
  'employees',
  'employee',
]);

/** ICP/must-have implies service or industry type must be verified from evidence. */
export function requiresCampaignServiceEvidence(
  icp: string,
  mustHave?: string,
): boolean {
  if (icpRequiresOwnB2BSoftwareProduct(icp, mustHave)) {
    return false;
  }
  const text = `${icp}\n${mustHave ?? ''}`.trim();
  if (!text) return false;
  if ((mustHave?.trim().length ?? 0) >= 12) return true;
  return /\b(service|services|offering|provide|specializ|industry|sector|vertical|solutions?|consulting|outbound|appointment|recruit|staffing|placement|prospecting|generation|booking|sdr|bdr|lead gen|cold email|outreach)\b/i.test(
    text,
  );
}

/** Phrases/keywords from the current campaign used to match prospect evidence (not a fixed industry list). */
export function extractCampaignMatchPhrases(
  icp: string,
  mustHave?: string,
): string[] {
  const combined = `${icp}\n${mustHave ?? ''}`.toLowerCase();
  const phrases = new Set<string>();

  for (const match of combined.match(/\b[\w-]+\s+[\w-]+(?:\s+[\w-]+)?\b/g) ?? []) {
    const p = match.trim();
    const parts = p.split(/\s+/);
    if (
      p.length >= 8 &&
      parts.some((part) => part.length >= 4 && !STOPWORDS.has(part))
    ) {
      phrases.add(p);
    }
  }

  for (const word of combined.match(/\b[a-z][a-z0-9-]{4,}\b/g) ?? []) {
    if (!STOPWORDS.has(word)) phrases.add(word);
  }

  return [...phrases].slice(0, 40);
}

function phraseMatchesEvidence(blob: string, phrase: string): boolean {
  const p = phrase.toLowerCase().trim();
  if (!p) return false;
  if (blob.includes(p)) return true;

  const parts = p.split(/\s+/).filter((w) => w.length >= 4);
  if (parts.length >= 2 && parts.every((part) => blob.includes(part))) {
    return true;
  }

  const stem = p.replace(/(ing|ment|ies|s)$/i, '').trim();
  if (stem.length >= 5 && blob.includes(stem)) return true;

  return false;
}

export function collectProspectEvidenceText(prospect: ProspectSnippet): string {
  const company = prospect.company?.trim() ?? '';
  const parts: string[] = [];

  const push = (raw: string | undefined | null) => {
    if (!raw?.trim()) return;
    parts.push(stripCompanyNameFromText(raw, company));
  };

  push(prospect.industry);
  push(prospect.headline);
  push(prospect.title);
  push(prospect.about);
  push(prospect.companyDescription);
  push(prospect.experience);
  push(prospect.specialties);

  for (const entry of prospect.experienceEntries ?? []) {
    push([entry.title, entry.description].filter(Boolean).join(' '));
  }

  if (prospect.latestExperience) {
    push(
      [
        prospect.latestExperience.title,
        prospect.latestExperience.description,
      ]
        .filter(Boolean)
        .join(' '),
    );
  }

  return parts.join('\n').replace(/\s+/g, ' ').trim().toLowerCase();
}

/** True when text explicitly supports the current campaign's service/industry criteria. */
export function hasCampaignServiceEvidenceInText(
  text: string,
  icp: string,
  mustHave?: string,
): boolean {
  const phrases = extractCampaignMatchPhrases(icp, mustHave);
  const distinctive = phrases.filter(
    (p) => !GENERIC_CAMPAIGN_TERMS.has(p) && p.length >= 5,
  );
  if (distinctive.length === 0) return true;
  const blob = text.replace(/\s+/g, ' ').trim().toLowerCase();
  if (!blob) return false;
  return distinctive.some((p) => phraseMatchesEvidence(blob, p));
}

export function firstMatchingServiceEvidenceSnippet(
  text: string,
  icp: string,
  mustHave?: string,
): string | null {
  const phrases = extractCampaignMatchPhrases(icp, mustHave);
  const distinctive = phrases.filter(
    (p) => !GENERIC_CAMPAIGN_TERMS.has(p) && p.length >= 5,
  );
  const blob = text.replace(/\s+/g, ' ').trim();
  if (!blob) return null;
  const lower = blob.toLowerCase();
  for (const p of distinctive) {
    if (phraseMatchesEvidence(lower, p)) {
      const idx = lower.indexOf(p.split(/\s+/)[0] ?? p);
      if (idx >= 0) {
        return blob.slice(Math.max(0, idx), Math.min(blob.length, idx + 120)).trim();
      }
      return p;
    }
  }
  return null;
}

/** True when supplied fields explicitly support the current campaign's service/industry criteria. */
export function hasExplicitCampaignServiceEvidence(
  prospect: ProspectSnippet,
  icp: string,
  mustHave?: string,
): boolean {
  if (icpRequiresOwnB2BSoftwareProduct(icp, mustHave)) {
    return findSoftwareProductQualifyingCandidate(prospect, icp, mustHave) != null;
  }
  return hasCampaignServiceEvidenceInText(
    collectProspectEvidenceText(prospect),
    icp,
    mustHave,
  );
}

export function missingCampaignServiceReason(
  prospect: ProspectSnippet,
  icp: string,
  mustHave?: string,
  roleText?: string,
): string {
  const company = prospect.company?.trim() || 'the company';
  const sample = extractCampaignMatchPhrases(icp, mustHave).slice(0, 6);
  const hint =
    sample.length > 0
      ? ` Expected evidence aligned with campaign criteria (e.g. ${sample.join(', ')}).`
      : '';
  const base = `Supplied fields do not explicitly confirm that ${company} meets the campaign service/industry criteria.${hint} Company name alone is insufficient.`;
  if (roleText && /\b(co-?founder|founder|\bowner\b|\bceo\b|president|managing partner)\b/i.test(roleText)) {
    return `Founder status is confirmed, but the search-card data does not establish whether ${company} meets the campaign service/industry criteria.${hint} Company name alone is insufficient.`;
  }
  return base;
}
