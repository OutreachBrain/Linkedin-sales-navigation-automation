import type { ProspectSnippet } from './schemas.js';
import {
  collectProspectEvidenceText,
  extractCampaignMatchPhrases,
  hasExplicitCampaignServiceEvidence,
} from './campaign-evidence.js';

export {
  stripCompanyNameFromText,
  escapeRegExp,
  collectProspectEvidenceText,
  extractCampaignMatchPhrases,
} from './campaign-evidence.js';

/**
 * @deprecated Use hasExplicitCampaignServiceEvidence with icp/mustHave from the request.
 */
export function hasExplicitRecruitingServiceEvidence(
  prospect: ProspectSnippet,
  icp?: string,
  mustHave?: string,
): boolean {
  if (icp) {
    return hasExplicitCampaignServiceEvidence(prospect, icp, mustHave);
  }
  const legacyRecruitmentIcp =
    'recruitment staffing executive search talent placement agency services';
  return hasExplicitCampaignServiceEvidence(
    prospect,
    legacyRecruitmentIcp,
    mustHave,
  );
}
