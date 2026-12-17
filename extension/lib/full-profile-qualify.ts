import { normalizeProspectForApi } from './normalize-prospect';
import { mergeSearchCardWithFullProfile } from './prospect-field-quality';
import type {
  LatestExperience,
  Prospect,
  ProspectSnippet,
  QualificationContextSent,
  SoftwareProductCandidateDebug,
} from './types';

export const FULL_PROFILE_QUALIFY_LOG_PREFIX = '[full-profile-qualify]';

function coalesceLatestExperience(
  primary: LatestExperience | null | undefined,
  secondary: LatestExperience | null | undefined,
): LatestExperience | undefined {
  const title =
    primary?.title?.trim() || secondary?.title?.trim() || null;
  const company =
    primary?.company?.trim() || secondary?.company?.trim() || null;
  const date = primary?.date?.trim() || secondary?.date?.trim() || null;
  const description =
    primary?.description?.trim() || secondary?.description?.trim() || null;
  if (!title && !company && !date && !description) return undefined;
  return { title, company, date, description };
}

/** Prefer persisted enrichment, then fresh scrape, then merged search-card fields. */
export function mergeEnrichedFullProfileSnippet(
  prospect: Prospect,
  scraped: Partial<ProspectSnippet>,
): ProspectSnippet {
  const merged = mergeSearchCardWithFullProfile(prospect, scraped);

  const about =
    prospect.about?.trim() ||
    scraped.about?.trim() ||
    merged.about?.trim();
  if (about) merged.about = about;

  const latestExperience = coalesceLatestExperience(
    prospect.latestExperience ?? merged.latestExperience,
    scraped.latestExperience,
  );
  if (latestExperience) {
    merged.latestExperience = latestExperience;
  }

  return merged;
}

export function logSoftwareProductCandidateDebug(
  candidates: SoftwareProductCandidateDebug[] | undefined,
): void {
  if (!candidates?.length) return;
  for (const c of candidates) {
    console.log(`[full-profile-candidates] Candidate company: ${c.company}`);
    console.log(`[full-profile-candidates] Candidate role: ${c.role}`);
    console.log(
      `[full-profile-candidates] Current founder/owner: ${c.isFounderOwner ? 'yes' : 'no'}`,
    );
    console.log(
      `[full-profile-candidates] Own software product: ${c.isOwnProduct ? 'yes' : 'no'}`,
    );
    const b2bYes =
      c.b2bEvidenceFlag ??
      (Array.isArray(c.b2bEvidence) ? c.b2bEvidence.length > 0 : Boolean(c.b2bEvidence));
    console.log(`[full-profile-candidates] B2B evidence: ${b2bYes ? 'yes' : 'no'}`);
    console.log(
      `[full-profile-candidates] Evidence snippets: ${JSON.stringify(c.ownProductEvidence ?? c.productEvidence ?? [])}`,
    );
    console.log(
      `[full-profile-candidates] Other-company evidence ignored: ${JSON.stringify(c.otherCompanyEvidenceIgnored ?? [])}`,
    );
    console.log(
      `[full-profile-candidates] Decision: ${c.finalCandidateDecision}`,
    );
  }
}

export function logFinalQualificationPayload(
  sentToApi: ProspectSnippet,
  campaignContext: QualificationContextSent,
): void {
  const payload = {
    sourceContext: 'full_profile' as const,
    name: sentToApi.name,
    headline: sentToApi.headline ?? '',
    about: sentToApi.about ?? '',
    latestExperience: sentToApi.latestExperience ?? null,
    experiences: sentToApi.experienceEntries ?? [],
    campaignContext,
  };

  console.log('FINAL QUALIFICATION PAYLOAD');
  console.log(JSON.stringify(payload, null, 2));
  console.log('FINAL QUALIFICATION PAYLOAD — fields');
  console.log(`name: ${sentToApi.name}`);
  console.log(`headline: ${sentToApi.headline ?? ''}`);
  console.log(`about length: ${(sentToApi.about ?? '').length}`);
  console.log(`about: ${sentToApi.about ?? ''}`);
  console.log(
    `latestExperience.title: ${sentToApi.latestExperience?.title ?? ''}`,
  );
  console.log(
    `latestExperience.company: ${sentToApi.latestExperience?.company ?? ''}`,
  );
  console.log(
    `latestExperience.date: ${sentToApi.latestExperience?.date ?? ''}`,
  );
  console.log(
    `latestExperience.description: ${sentToApi.latestExperience?.description ?? ''}`,
  );
  console.log(
    `experiences count: ${sentToApi.experienceEntries?.length ?? 0}`,
  );
}

export function buildFullProfileQualifyProspect(
  prospect: Prospect,
  scraped: Partial<ProspectSnippet>,
): ProspectSnippet {
  const merged = mergeEnrichedFullProfileSnippet(prospect, scraped);
  return normalizeProspectForApi(merged);
}
