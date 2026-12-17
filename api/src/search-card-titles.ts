import type { ProspectSnippet } from './schemas.js';
import {
  hasExplicitCampaignServiceEvidence,
} from './campaign-evidence.js';

const LEADERSHIP_ICP =
  /founder|co-?founder|\bowner\b|\bceo\b|chief executive|\bpresident\b|senior company leader|agency owner|lead the company|equivalent senior company leader|decision maker|managing partner/i;

const LEADERSHIP_TITLE =
  /\b(co-?founder|founder|\bowner\b|\bceo\b|chief executive officer|\bpresident\b|managing partner)\b/i;

export function prospectRoleText(prospect: ProspectSnippet): string {
  return [prospect.title, prospect.headline, prospect.name]
    .filter(Boolean)
    .join(' ');
}

/** Titles from headline, primary title, and structured current experience rows. */
export function prospectFullProfileRoleText(prospect: ProspectSnippet): string {
  const fromExperience =
    prospect.experienceEntries
      ?.filter((e) => e.isCurrent)
      .map((e) => [e.title, e.company].filter(Boolean).join(' @ '))
      .join(' ') ?? '';
  const fromLatest = prospect.latestExperience
    ? [prospect.latestExperience.title, prospect.latestExperience.company]
        .filter(Boolean)
        .join(' @ ')
    : '';
  return [prospect.title, prospect.headline, fromExperience, fromLatest, prospect.name]
    .filter(Boolean)
    .join(' ');
}

function entryCampaignServiceEvidence(
  prospect: ProspectSnippet,
  icp: string,
  mustHave: string | undefined,
  title: string | null | undefined,
  company: string | null | undefined,
  description: string | null | undefined,
): boolean {
  const slice: ProspectSnippet = {
    ...prospect,
    title: title ?? undefined,
    company: company ?? undefined,
    about: description ?? undefined,
    experience: description ?? undefined,
  };
  return hasExplicitCampaignServiceEvidence(slice, icp, mustHave);
}

/** Leadership at a firm with explicit campaign-aligned service evidence in supplied fields. */
export function hasLeadershipWithCampaignServiceEvidence(
  prospect: ProspectSnippet,
  icp: string,
  mustHave?: string,
): boolean {
  const entries = prospect.experienceEntries?.filter((e) => e.isCurrent) ?? [];
  for (const entry of entries) {
    const role = [entry.title, entry.company].filter(Boolean).join(' ');
    if (
      hasCompanyLeadershipTitle(role) &&
      entryCampaignServiceEvidence(
        prospect,
        icp,
        mustHave,
        entry.title,
        entry.company,
        entry.description,
      )
    ) {
      return true;
    }
  }
  if (
    hasCompanyLeadershipTitle(prospectFullProfileRoleText(prospect)) &&
    hasExplicitCampaignServiceEvidence(prospect, icp, mustHave)
  ) {
    return true;
  }
  return false;
}

/** @deprecated use hasLeadershipWithCampaignServiceEvidence */
export function hasLeadershipAtRecruitingFirm(
  prospect: ProspectSnippet,
  icp?: string,
  mustHave?: string,
): boolean {
  const icpText =
    icp ??
    'recruitment staffing executive search talent placement agency services';
  return hasLeadershipWithCampaignServiceEvidence(prospect, icpText, mustHave);
}

export function icpRequiresAgencyLeadership(
  icp: string,
  mustHave?: string,
): boolean {
  return LEADERSHIP_ICP.test(`${icp}\n${mustHave ?? ''}`);
}

export function hasCompanyLeadershipTitle(text: string): boolean {
  return LEADERSHIP_TITLE.test(text);
}

/**
 * Title indicates a non-leadership practitioner/employee role (generic — not industry-specific).
 */
export function isPractitionerEmployeeNotLeader(text: string): boolean {
  const practitioner =
    /\b(consultant|specialist|coordinator|representative|associate|analyst|recruiter|headhunter)\b|\bexecutive search consultant\b|\btalent acquisition\b/i;
  if (!practitioner.test(text)) return false;
  if (hasCompanyLeadershipTitle(text)) return false;
  return true;
}

/** @deprecated use isPractitionerEmployeeNotLeader */
export function isRecruitmentEmployeeNotLeader(text: string): boolean {
  return isPractitionerEmployeeNotLeader(text);
}
