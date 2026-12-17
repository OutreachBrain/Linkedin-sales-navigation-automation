import {
  hasExplicitCampaignServiceEvidence,
  missingCampaignServiceReason,
  requiresCampaignServiceEvidence,
} from './campaign-evidence.js';
import type { ProspectSnippet, QualificationResult } from './schemas.js';
import {
  hasCompanyLeadershipTitle,
  icpRequiresAgencyLeadership,
  isPractitionerEmployeeNotLeader,
  prospectRoleText,
} from './search-card-titles.js';

/** @deprecated use requiresCampaignServiceEvidence */
export function requiresIndustryServiceEvidence(
  icp: string,
  mustHave?: string,
): boolean {
  return requiresCampaignServiceEvidence(icp, mustHave);
}

export function normalizeSearchCardDecision(
  result: QualificationResult,
): QualificationResult {
  if (
    result.decision === 'needs_enrichment' ||
    result.decision === 'needs_company_enrichment'
  ) {
    return {
      ...result,
      decision: 'needs_more_context',
      score: null,
      category: null,
    };
  }
  return result;
}

function rejectForRole(
  prior: QualificationResult,
  rejectionReason: string,
  reason: string,
): QualificationResult {
  return {
    ...prior,
    decision: 'rejected',
    score: prior.score ?? 18,
    category: null,
    confidence: Math.max(prior.confidence, 0.9),
    evidence: {
      ...prior.evidence,
      decisionMaker: false,
      industryFit: prior.evidence.industryFit ?? true,
    },
    rejectionReason,
    reason,
  };
}

export function applySearchCardProspectRules(
  result: QualificationResult,
  opts: { icp: string; mustHave?: string; prospect: ProspectSnippet },
): QualificationResult {
  let r = normalizeSearchCardDecision(result);
  const roleText = prospectRoleText(opts.prospect);

  if (!icpRequiresAgencyLeadership(opts.icp, opts.mustHave)) {
    return r;
  }

  if (isPractitionerEmployeeNotLeader(roleText)) {
    return rejectForRole(
      r,
      'Employee/practitioner role — not company founder/owner/CEO-level leader',
      `Search-card title indicates a practitioner or employee role (${opts.prospect.title ?? roleText}), not company ownership or senior leadership required by the ICP.`,
    );
  }

  if (
    (r.decision === 'needs_more_context' || r.decision === 'qualified') &&
    r.evidence.decisionMaker === false &&
    !hasCompanyLeadershipTitle(roleText)
  ) {
    return rejectForRole(
      r,
      'Does not meet company leadership must-have',
      `Supplied title/headline does not indicate founder, owner, CEO, president, or equivalent company leader. ${r.reason}`,
    );
  }

  return r;
}

function filterNonHardMissingInformation(missing: string[]): string[] {
  return missing.filter(
    (m) =>
      !/company size|headcount|employee count|number of employees/i.test(m),
  );
}

function needsMoreContextMissingIndustryService(
  prior: QualificationResult,
  opts: { icp: string; mustHave?: string; prospect: ProspectSnippet },
): QualificationResult {
  const missing = filterNonHardMissingInformation(prior.missingInformation);
  return {
    ...prior,
    decision: 'needs_more_context',
    score: null,
    category: null,
    evidence: {
      ...prior.evidence,
      industryFit: null,
    },
    missingInformation: missing.length
      ? missing
      : ['Campaign service/industry criteria not explicitly confirmed in search-card fields'],
    reason: missingCampaignServiceReason(
      opts.prospect,
      opts.icp,
      opts.mustHave,
      prospectRoleText(opts.prospect),
    ),
    rejectionReason: null,
  };
}

function refineSearchCardNeedsMoreContext(
  result: QualificationResult,
  opts: { icp: string; mustHave?: string; prospect: ProspectSnippet },
): QualificationResult {
  if (result.decision !== 'needs_more_context') return result;
  if (!requiresCampaignServiceEvidence(opts.icp, opts.mustHave)) {
    return result;
  }
  if (hasExplicitCampaignServiceEvidence(opts.prospect, opts.icp, opts.mustHave)) {
    return result;
  }

  const missing = filterNonHardMissingInformation(result.missingInformation);
  return {
    ...result,
    score: null,
    category: null,
    evidence: { ...result.evidence, industryFit: null },
    missingInformation: missing.length
      ? missing
      : ['Campaign service/industry criteria not explicitly confirmed in search-card fields'],
    reason: missingCampaignServiceReason(
      opts.prospect,
      opts.icp,
      opts.mustHave,
      prospectRoleText(opts.prospect),
    ),
    rejectionReason: null,
  };
}

function mustConfirmIndustryInSuppliedFields(
  opts: { icp: string; mustHave?: string; prospect?: ProspectSnippet },
  result: QualificationResult,
): QualificationResult | null {
  if (!requiresCampaignServiceEvidence(opts.icp, opts.mustHave)) {
    return null;
  }
  if (!opts.prospect) return null;
  if (result.evidence.industryFit === true) {
    return null;
  }
  if (
    hasExplicitCampaignServiceEvidence(
      opts.prospect,
      opts.icp,
      opts.mustHave,
    )
  ) {
    return null;
  }
  return needsMoreContextMissingIndustryService(result, {
    icp: opts.icp,
    mustHave: opts.mustHave,
    prospect: opts.prospect,
  });
}

export function enforceSearchCardEvidenceRules(
  result: QualificationResult,
  opts: { icp: string; mustHave?: string; prospect?: ProspectSnippet },
): QualificationResult {
  let r = opts.prospect
    ? applySearchCardProspectRules(result, {
        icp: opts.icp,
        mustHave: opts.mustHave,
        prospect: opts.prospect,
      })
    : normalizeSearchCardDecision(result);

  if (r.decision === 'rejected') {
    return r;
  }

  if (r.decision === 'needs_more_context') {
    return opts.prospect
      ? refineSearchCardNeedsMoreContext(r, {
          icp: opts.icp,
          mustHave: opts.mustHave,
          prospect: opts.prospect,
        })
      : r;
  }

  if (r.decision !== 'qualified') {
    return r;
  }

  const industryBlock = mustConfirmIndustryInSuppliedFields(opts, r);
  if (industryBlock) {
    return industryBlock;
  }

  const needsIndustry = requiresCampaignServiceEvidence(opts.icp, opts.mustHave);

  if (needsIndustry && r.evidence.industryFit !== true) {
    if (opts.prospect) {
      return needsMoreContextMissingIndustryService(r, {
        icp: opts.icp,
        mustHave: opts.mustHave,
        prospect: opts.prospect,
      });
    }
    return {
      ...r,
      decision: 'needs_more_context',
      score: null,
      category: null,
      reason: missingCampaignServiceReason(
        opts.prospect ?? { name: 'Prospect', profileUrl: '' },
        opts.icp,
        opts.mustHave,
        opts.prospect ? prospectRoleText(opts.prospect) : undefined,
      ),
      rejectionReason: null,
    };
  }

  if (r.evidence.decisionMaker === false) {
    return rejectForRole(
      r,
      'Does not meet company leadership must-have',
      `Decision-maker / ownership requirement not met from search-card evidence. ${r.reason}`,
    );
  }

  if (
    r.score != null &&
    r.score >= 90 &&
    needsIndustry &&
    opts.prospect &&
    !hasExplicitCampaignServiceEvidence(
      opts.prospect,
      opts.icp,
      opts.mustHave,
    )
  ) {
    return needsMoreContextMissingIndustryService(r, {
      icp: opts.icp,
      mustHave: opts.mustHave,
      prospect: opts.prospect,
    });
  }

  return r;
}
