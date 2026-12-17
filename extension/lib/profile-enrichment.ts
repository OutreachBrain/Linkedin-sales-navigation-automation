import type { LatestExperience, ProfileEnrichmentStatus, Prospect } from './types';

export function decodeHtmlEntities(text: string): string {
  if (!text.includes('&')) return text;
  if (typeof document !== 'undefined') {
    const el = document.createElement('textarea');
    el.innerHTML = text;
    return el.value;
  }
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

const ABOUT_UI_SUFFIX =
  /\s+(?:Show more|See more|Show less|See all|…\s*Show more)\s*\.?\s*$/i;

/** Full-profile About text cleanup (not search-card preview). */
export function cleanFullProfileAboutText(raw: string): string | null {
  let t = decodeHtmlEntities(raw).replace(/\r\n/g, '\n');
  t = t.replace(/^About:\s*/i, '');
  t = t.replace(ABOUT_UI_SUFFIX, '');
  t = t.replace(/\n{3,}/g, '\n\n').trim();
  if (!t || /^about$/i.test(t)) return null;
  return t;
}

/** Drop LinkedIn duration suffix: `Jul 2021–Present · 5 yrs 4 mos` → `Jul 2021–Present`. */
export function stripDurationFromDateLine(raw: string): string | null {
  const t = raw.trim();
  if (!t) return null;
  const parts = t.split(/\s*·\s*/);
  if (parts.length >= 2 && /\d+\s*(yrs?|mos?|months?|years?)\b/i.test(parts[1]!)) {
    return parts[0]!.trim() || null;
  }
  return t;
}

export function hasAboutContent(about: string | null | undefined): boolean {
  return typeof about === 'string' && about.trim().length > 0;
}

export function hasLatestExperienceContent(
  latest: LatestExperience | null | undefined,
): boolean {
  if (!latest) return false;
  return Boolean(
    (latest.title && latest.title.trim()) ||
      (latest.company && latest.company.trim()),
  );
}

export function deriveProfileEnrichmentStatus(
  about: string | null | undefined,
  latestExperience: LatestExperience | null | undefined,
  visitSucceeded: boolean,
): ProfileEnrichmentStatus {
  if (!visitSucceeded) return 'failed';
  const hasAbout = hasAboutContent(about);
  const hasExp = hasLatestExperienceContent(latestExperience);
  if (hasAbout && hasExp) return 'enriched';
  if (hasAbout || hasExp) return 'partial';
  return 'partial';
}

export function applyProfileEnrichment(
  prospect: Prospect,
  input: {
    about?: string | null;
    latestExperience?: LatestExperience | null;
    visitSucceeded: boolean;
  },
): Prospect {
  if (!input.visitSucceeded) {
    if (prospect.profileEnrichmentStatus === 'enriched') {
      return prospect;
    }
    return {
      ...prospect,
      profileEnrichmentStatus: 'failed',
    };
  }

  const about =
    input.about !== undefined
      ? input.about
      : prospect.about ?? null;
  const latestExperience =
    input.latestExperience !== undefined
      ? input.latestExperience
      : prospect.latestExperience ?? null;

  const status = deriveProfileEnrichmentStatus(
    about,
    latestExperience,
    input.visitSucceeded,
  );

  return {
    ...prospect,
    about: about ?? undefined,
    latestExperience: latestExperience ?? undefined,
    profileEnrichmentStatus: status,
  };
}

export function needsProfileEnrichmentVisit(prospect: Prospect): boolean {
  return prospect.profileEnrichmentStatus !== 'enriched';
}

export function buildProfileEnrichmentQueue(prospects: Prospect[]): string[] {
  const urls: string[] = [];
  const seen = new Set<string>();
  for (const p of prospects) {
    if (!needsProfileEnrichmentVisit(p)) continue;
    const url = p.profileUrl;
    if (!url || seen.has(url)) continue;
    seen.add(url);
    urls.push(url);
  }
  return urls;
}

export interface ProfileEnrichmentAggregateStats {
  totalInQueue: number;
  progress: number;
  enrichedCount: number;
  partialCount: number;
  failedCount: number;
  aboutCapturedCount: number;
  latestExperienceCapturedCount: number;
}

export function computeProfileEnrichmentStats(
  prospects: Prospect[],
): ProfileEnrichmentAggregateStats {
  let enrichedCount = 0;
  let partialCount = 0;
  let failedCount = 0;
  let aboutCapturedCount = 0;
  let latestExperienceCapturedCount = 0;

  for (const p of prospects) {
    const status = p.profileEnrichmentStatus ?? 'not_started';
    if (status === 'enriched') enrichedCount += 1;
    else if (status === 'partial') partialCount += 1;
    else if (status === 'failed') failedCount += 1;
    if (hasAboutContent(p.about)) aboutCapturedCount += 1;
    if (hasLatestExperienceContent(p.latestExperience)) {
      latestExperienceCapturedCount += 1;
    }
  }

  return {
    totalInQueue: 0,
    progress: 0,
    enrichedCount,
    partialCount,
    failedCount,
    aboutCapturedCount,
    latestExperienceCapturedCount,
  };
}
