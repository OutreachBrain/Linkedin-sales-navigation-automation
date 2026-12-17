import type { ExperienceEntry, ProspectSnippet } from './types';

/** LinkedIn UI chrome that must never become prospect field values. */
const INVALID_UI_FIELD_VALUES = new Set(
  [
    'learn more',
    'show more',
    'see more',
    'message',
    'save',
    'follow',
    'connect',
    'more',
    '…',
    '...',
  ].map((s) => s.toLowerCase()),
);

/** SN experience section chrome — not a job title or company. */
export function isExperienceSectionMetadata(value: string): boolean {
  const t = value.trim();
  if (!t) return true;
  if (/^experience$/i.test(t)) return true;
  if (/\bexperience$/i.test(t) && /['\u2019]/.test(t)) return true;
  if (/ has worked for \d+ different companies\b/i.test(t)) return true;
  if (/ has worked for \d+ companies\b/i.test(t)) return true;
  if (/^over their professional career\.?$/i.test(t)) return true;
  return false;
}

export function isInvalidProspectFieldValue(
  value: string | undefined | null,
): boolean {
  if (value == null) return true;
  const t = value.trim();
  if (t.length === 0) return true;
  const lower = t.toLowerCase();
  if (INVALID_UI_FIELD_VALUES.has(lower)) return true;
  if (/^(learn|show|see)\s+more\.?$/i.test(t)) return true;
  if (/^about$/i.test(t)) return true;
  if (/^contact info$/i.test(t)) return true;
  if (isExperienceSectionMetadata(t)) return true;
  return false;
}

export function sanitizeProspectFieldValue(
  value: string | undefined | null,
): string | undefined {
  if (isInvalidProspectFieldValue(value)) return undefined;
  return value!.trim();
}

/**
 * Prefer a valid full-profile value; otherwise keep search-card value.
 */
export function coalesceProspectField(
  fullProfile: string | undefined | null,
  searchCard: string | undefined | null,
): string | undefined {
  const fromFull = sanitizeProspectFieldValue(fullProfile);
  if (fromFull) return fromFull;
  return sanitizeProspectFieldValue(searchCard);
}

const MERGE_STRING_KEYS: (keyof ProspectSnippet)[] = [
  'headline',
  'title',
  'company',
  'location',
  'companySize',
  'industry',
  'about',
  'companyDescription',
  'experience',
  'specialties',
];

function mergeExperienceEntries(
  base: ExperienceEntry[] | undefined,
  scraped: ExperienceEntry[] | undefined,
): ExperienceEntry[] | undefined {
  if (scraped?.length) return scraped;
  return base?.length ? base : undefined;
}

/** Enrich search-card snippet with full-profile scrape; never downgrade field quality. */
export function mergeSearchCardWithFullProfile(
  base: ProspectSnippet,
  scraped: Partial<ProspectSnippet>,
): ProspectSnippet {
  const merged: ProspectSnippet = {
    name: coalesceProspectField(scraped.name, base.name) ?? base.name,
    profileUrl: base.profileUrl,
    searchCardCurrentRoles: base.searchCardCurrentRoles,
  };

  for (const key of MERGE_STRING_KEYS) {
    const scrapedVal = scraped[key] as string | undefined;
    const baseVal = base[key] as string | undefined;
    const v = coalesceProspectField(scrapedVal, baseVal);
    const chosen =
      v ?? (baseVal != null && !isInvalidProspectFieldValue(baseVal)
        ? baseVal.trim()
        : undefined);
    if (chosen) {
      Object.assign(merged, { [key]: chosen });
    }
  }

  const entries = mergeExperienceEntries(
    base.experienceEntries,
    scraped.experienceEntries,
  );
  if (entries?.length) {
    merged.experienceEntries = entries;
  }

  if (scraped.linkedinUrl) {
    merged.linkedinUrl = scraped.linkedinUrl;
    merged.linkedinUrlStatus = scraped.linkedinUrlStatus ?? 'resolved';
  } else if (scraped.linkedinUrlStatus === 'unresolved') {
    merged.linkedinUrlStatus = 'unresolved';
  }

  if (scraped.latestExperience !== undefined) {
    merged.latestExperience = scraped.latestExperience;
  }

  return merged;
}
