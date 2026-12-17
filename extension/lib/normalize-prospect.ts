import type { LatestExperience, ProspectSnippet } from './types';

function normalizeLatestExperienceField(
  experience: LatestExperience | null | undefined,
): LatestExperience | undefined {
  if (!experience) return undefined;
  const normalized: LatestExperience = {
    title: experience.title?.trim() || null,
    company: experience.company?.trim() || null,
    date: experience.date?.trim() || null,
    description: experience.description?.trim() || null,
  };
  if (
    !normalized.title &&
    !normalized.company &&
    !normalized.date &&
    !normalized.description
  ) {
    return undefined;
  }
  return normalized;
}

const API_FIELD_ORDER: (keyof ProspectSnippet)[] = [
  'name',
  'headline',
  'title',
  'company',
  'location',
  'profileUrl',
  'companySize',
  'industry',
  'about',
  'companyDescription',
  'experience',
  'specialties',
];

/** Prospect body as serialized in POST /qualify (omits empty optional fields). */
export function normalizeProspectForApi(snippet: ProspectSnippet): ProspectSnippet {
  const out: ProspectSnippet = {
    name: snippet.name.trim(),
    profileUrl: snippet.profileUrl.trim(),
  };
  for (const key of API_FIELD_ORDER) {
    if (key === 'name' || key === 'profileUrl') continue;
    const raw = snippet[key];
    if (raw == null) continue;
    const text = String(raw).trim();
    if (text.length === 0) continue;
    (out as unknown as Record<string, string>)[key] = text;
  }
  if (snippet.searchCardCurrentRoles?.length) {
    out.searchCardCurrentRoles = snippet.searchCardCurrentRoles;
  }
  if (snippet.experienceEntries?.length) {
    out.experienceEntries = snippet.experienceEntries;
  }
  const latestExperience = normalizeLatestExperienceField(snippet.latestExperience);
  if (latestExperience) {
    out.latestExperience = latestExperience;
  }
  return out;
}

export const PROSPECT_DEBUG_LABELS: Partial<Record<keyof ProspectSnippet, string>> = {
  name: 'Name',
  headline: 'Headline',
  title: 'Title',
  company: 'Company',
  location: 'Location',
  profileUrl: 'Profile URL',
  linkedinUrl: 'LinkedIn URL',
  linkedinUrlStatus: 'LinkedIn URL status',
  companySize: 'Company size',
  industry: 'Industry',
  about: 'About',
  companyDescription: 'Company description',
  experience: 'Experience',
  specialties: 'Specialties',
  searchCardCurrentRoles: 'Search card current roles',
  experienceEntries: 'Experience entries (structured)',
  latestExperience: 'Latest experience (structured)',
};

/** Labels for nested role rows in debug UI. */
export const SEARCH_CARD_ROLE_LABELS = {
  raw: 'Raw line',
  title: 'Title',
  company: 'Company',
  isPrimary: 'Primary display',
} as const;
