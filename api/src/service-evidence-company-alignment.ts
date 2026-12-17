import type { ProspectSnippet } from './schemas.js';

function normalizeBlob(text: string): string {
  return text.replace(/\s+/g, ' ').trim().toLowerCase();
}

export function normalizeCompanyKey(company: string): string {
  return company.trim().toLowerCase().replace(/\s+/g, ' ');
}

const COMPANY_SUFFIX =
  /\b(inc\.?|llc|l\.l\.c\.?|corp\.?|corporation|company|co\.?|group|partners|agency|agencies)\b/gi;

export function companyDistinctiveTokens(company: string): string[] {
  const cleaned = company
    .replace(COMPANY_SUFFIX, ' ')
    .replace(/[^a-z0-9&\s]/gi, ' ')
    .trim()
    .toLowerCase();
  const stop = new Set([
    'the',
    'and',
    'for',
    'of',
    'at',
    'a',
    'an',
    'inc',
    'llc',
    'co',
  ]);
  return cleaned
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 3 && !stop.has(t));
}

/** True when text clearly refers to the given company name. */
export function textReferencesCompany(text: string, company: string): boolean {
  const blob = normalizeBlob(text);
  const key = normalizeCompanyKey(company);
  if (!blob || !key) return false;
  if (blob.includes(key)) return true;

  const tokens = companyDistinctiveTokens(company);
  const significant = tokens.filter((t) => t.length >= 4);
  if (significant.length >= 2 && significant.every((t) => blob.includes(t))) {
    return true;
  }
  if (tokens.length === 1 && tokens[0]!.length >= 5 && blob.includes(tokens[0]!)) {
    return true;
  }
  return false;
}

const FOREIGN_COMPANY_PATTERNS = [
  /\b(?:founder|co-?founder|owner|ceo|president|managing director|partner)\s+(?:and\s+ceo\s+)?of\s+([^,.!?]{3,80})/gi,
  /\b(?:at|@)\s+([A-Z0-9][^,.!?]{2,60}(?:\s+Company|\s+LLC|\s+Inc\.?)?)/g,
];

function extractForeignCompanyPhrases(evidence: string): string[] {
  const found: string[] = [];
  for (const pattern of FOREIGN_COMPANY_PATTERNS) {
    pattern.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(evidence)) != null) {
      const phrase = match[1]?.trim();
      if (phrase && phrase.length >= 3) found.push(phrase);
    }
  }
  return found;
}

function matchesAnyCurrentCompany(
  phrase: string,
  currentCompanies: string[],
): boolean {
  return currentCompanies.some(
    (c) =>
      textReferencesCompany(phrase, c) || textReferencesCompany(c, phrase),
  );
}

/**
 * Service evidence must describe qualifyingCompany — not biography about another business.
 */
function isPlausibleForeignCompanyPhrase(phrase: string): boolean {
  const p = phrase.trim();
  if (!p) return false;
  if (/^fortune\s+\d+/i.test(p)) return false;
  if (/^(enterprise|business|field sales|market research|consumer insights)\s+(customers|teams|enterprises)\b/i.test(p)) {
    return false;
  }
  if (/^\d+[\d,.\s]*\+?\s*(decision-makers|professionals|members|users)\b/i.test(p)) {
    return false;
  }
  return true;
}

export function serviceEvidenceMatchesQualifyingCompany(
  evidence: string,
  qualifyingCompany: string,
  currentCompanies: string[],
): boolean {
  const raw = evidence.replace(/\s+/g, ' ').trim();
  if (!raw || !qualifyingCompany.trim()) return false;

  const companies = [
    ...new Set(
      currentCompanies.map((c) => c.trim()).filter(Boolean),
    ),
  ];

  for (const phrase of extractForeignCompanyPhrases(raw)) {
    if (!isPlausibleForeignCompanyPhrase(phrase)) continue;
    if (textReferencesCompany(phrase, qualifyingCompany)) continue;
    if (matchesAnyCurrentCompany(phrase, companies)) {
      if (!textReferencesCompany(phrase, qualifyingCompany)) return false;
      continue;
    }
    return false;
  }

  for (const c of companies) {
    if (normalizeCompanyKey(c) === normalizeCompanyKey(qualifyingCompany)) {
      continue;
    }
    if (textReferencesCompany(raw, c) && !textReferencesCompany(raw, qualifyingCompany)) {
      return false;
    }
  }

  if (
    !textReferencesCompany(raw, qualifyingCompany) &&
    companies.length > 1
  ) {
    const named = companies.filter((c) => textReferencesCompany(raw, c));
    if (named.length > 0 && !named.some(
      (c) => normalizeCompanyKey(c) === normalizeCompanyKey(qualifyingCompany),
    )) {
      return false;
    }
  }

  return true;
}

export function collectCurrentCompanyNames(
  prospect: ProspectSnippet,
): string[] {
  const companies: string[] = [];
  const add = (c?: string | null) => {
    const t = c?.trim();
    if (t) companies.push(t);
  };
  for (const entry of prospect.experienceEntries ?? []) {
    if (entry.isCurrent) add(entry.company);
  }
  for (const role of prospect.searchCardCurrentRoles ?? []) {
    add(role.company);
  }
  add(prospect.company);
  add(prospect.latestExperience?.company);
  return [...new Set(companies)];
}
