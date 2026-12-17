import {
  evaluateB2BSoftwareProductCandidates,
  findSoftwareProductQualifyingCandidate,
  icpRequiresOwnB2BSoftwareProduct,
  logSoftwareProductCandidates,
} from './b2b-software-product-evidence.js';
import {
  hasExplicitCampaignServiceEvidence,
  missingCampaignServiceReason,
  requiresCampaignServiceEvidence,
} from './campaign-evidence.js';
import { enforceQualifiedServiceEvidence } from './full-profile-service-evidence.js';
import {
  applyRoleCompanyAlignment,
  findAlignedQualifyingPair,
  hasCrossCompanyQualificationLeak,
  withQualifyingPairFields,
  type AlignedQualifyingPair,
} from './role-company-alignment.js';
import type { ProspectSnippet, QualificationResult } from './schemas.js';
import {
  hasCompanyLeadershipTitle,
  icpRequiresAgencyLeadership,
  isPractitionerEmployeeNotLeader,
  prospectFullProfileRoleText,
} from './search-card-titles.js';

export function normalizeFullProfileDecision(
  result: QualificationResult,
): QualificationResult {
  if (
    result.decision === 'needs_enrichment' ||
    result.decision === 'needs_company_enrichment'
  ) {
    return {
      ...result,
      decision: 'maybe',
      category: result.category ?? 'C',
      score: result.score ?? 55,
      reason: `${result.reason} (full profile still missing some company detail)`,
      rejectionReason: null,
    };
  }
  return result;
}

function rejectForRole(
  prior: QualificationResult,
  rejectionReason: string,
  reason: string,
): QualificationResult {
  return withQualifyingPairFields(
    {
      ...prior,
      decision: 'rejected',
      score: prior.score ?? 18,
      category: null,
      confidence: Math.max(prior.confidence, 0.9),
      evidence: {
        ...prior.evidence,
        decisionMaker: false,
        industryFit: prior.evidence.industryFit ?? false,
      },
      rejectionReason,
      reason,
    },
    null,
  );
}

export function applyFullProfileProspectRules(
  result: QualificationResult,
  opts: { icp: string; mustHave?: string; prospect: ProspectSnippet },
): QualificationResult {
  let r = normalizeFullProfileDecision(result);
  const roleText = prospectFullProfileRoleText(opts.prospect);
  const alignedPair = findAlignedQualifyingPair(
    opts.prospect,
    opts.icp,
    opts.mustHave,
  );

  if (!icpRequiresAgencyLeadership(opts.icp, opts.mustHave)) {
    return r;
  }

  if (
    alignedPair &&
    (r.decision === 'rejected' || r.decision === 'needs_more_context') &&
    isPractitionerEmployeeNotLeader(roleText) &&
    !hasCompanyLeadershipTitle(roleText)
  ) {
    r = withQualifyingPairFields(
      {
        ...r,
        decision: 'qualified',
        score: r.score ?? 88,
        category: r.category ?? 'B',
        evidence: {
          ...r.evidence,
          decisionMaker: true,
          industryFit: true,
        },
        reason: `Founder/leader of ${alignedPair.company} (${alignedPair.role}) with campaign-aligned service evidence at the same company.`,
        rejectionReason: null,
      },
      alignedPair,
    );
  }

  if (
    isPractitionerEmployeeNotLeader(roleText) &&
    !alignedPair &&
    !hasCompanyLeadershipTitle(roleText)
  ) {
    return rejectForRole(
      r,
      'Employee/practitioner role — not company founder/owner/CEO-level leader',
      `Full-profile titles indicate a practitioner or employee role, not company ownership or senior leadership required by the ICP.`,
    );
  }

  if (
    (r.decision === 'qualified' || r.decision === 'maybe') &&
    r.evidence.decisionMaker === false &&
    !hasCompanyLeadershipTitle(roleText) &&
    !alignedPair
  ) {
    return rejectForRole(
      r,
      'Does not meet company leadership must-have',
      `Supplied profile does not indicate founder, owner, CEO, president, or equivalent company leader at a single current company. ${r.reason}`,
    );
  }

  return r;
}

function softwareProductPairFromCandidate(
  candidate: NonNullable<ReturnType<typeof findSoftwareProductQualifyingCandidate>>,
): AlignedQualifyingPair {
  return {
    company: candidate.company,
    role: candidate.role,
    serviceEvidence: candidate.productEvidence ?? '',
    serviceEvidenceSource: 'about',
  };
}

export function enforceFullProfileEvidenceRules(
  result: QualificationResult,
  opts: { icp: string; mustHave?: string; prospect: ProspectSnippet },
): QualificationResult {
  let r = applyFullProfileProspectRules(result, opts);

  const softwareIcp = icpRequiresOwnB2BSoftwareProduct(opts.icp, opts.mustHave);
  const softwareCandidates = softwareIcp
    ? evaluateB2BSoftwareProductCandidates(
        opts.prospect,
        opts.icp,
        opts.mustHave,
      )
    : [];
  logSoftwareProductCandidates(softwareCandidates);
  const softwareWinner = softwareIcp
    ? findSoftwareProductQualifyingCandidate(
        opts.prospect,
        opts.icp,
        opts.mustHave,
      )
    : null;

  if (r.decision === 'rejected') {
    const out = applyRoleCompanyAlignment(r, opts);
    return softwareCandidates.length
      ? { ...out, softwareProductCandidates: softwareCandidates }
      : out;
  }

  const needsIndustry = requiresCampaignServiceEvidence(opts.icp, opts.mustHave);
  let alignedPair = findAlignedQualifyingPair(
    opts.prospect,
    opts.icp,
    opts.mustHave,
  );
  if (softwareIcp && softwareWinner && !alignedPair) {
    alignedPair = softwareProductPairFromCandidate(softwareWinner);
  }
  const roleText = prospectFullProfileRoleText(opts.prospect);

  if (
    softwareIcp &&
    r.decision === 'qualified' &&
    !softwareWinner
  ) {
    const primary =
      softwareCandidates.find((c) =>
        c.company.toLowerCase() === (opts.prospect.company ?? '').toLowerCase(),
      ) ?? softwareCandidates[0];
    if (
      primary?.productType === 'it_services' ||
      primary?.productType === 'non_software_company' ||
      (primary?.finalCandidateDecision === 'rejected' && !primary.isOwnProduct)
    ) {
      r = rejectForRole(
        r,
        'IT/software services company — no own qualifying software product evidenced',
        primary?.productType === 'non_software_company'
          ? 'Profile describes a non-software venture (education, media, podcast, community) rather than an own B2B software/SaaS product company.'
          : 'Profile describes software/IT services for clients (implementation, custom development, integrations) rather than operating its own B2B software product.',
      );
    }
  }

  if (r.decision === 'qualified') {
    if (needsIndustry && !alignedPair && !hasExplicitCampaignServiceEvidence(
      opts.prospect,
      opts.icp,
      opts.mustHave,
    )) {
      return applyRoleCompanyAlignment(
        {
          ...r,
          decision: 'needs_more_context',
          score: null,
          category: null,
          evidence: { ...r.evidence, industryFit: null },
          reason: missingCampaignServiceReason(
            opts.prospect,
            opts.icp,
            opts.mustHave,
            roleText,
          ),
          rejectionReason: null,
        },
        opts,
      );
    }
    if (needsIndustry && alignedPair) {
      r = withQualifyingPairFields(
        {
          ...r,
          evidence: { ...r.evidence, industryFit: true, decisionMaker: true },
        },
        alignedPair,
      );
    } else if (needsIndustry && r.evidence.industryFit !== true) {
      return applyRoleCompanyAlignment(
        {
          ...r,
          decision: 'needs_more_context',
          score: null,
          category: null,
          reason: `Industry/service fit not positively confirmed for one aligned company-role pair. ${r.reason}`,
          rejectionReason: null,
        },
        opts,
      );
    }
    if (
      icpRequiresAgencyLeadership(opts.icp, opts.mustHave) &&
      !alignedPair &&
      hasCrossCompanyQualificationLeak(opts.prospect, opts.icp, opts.mustHave)
    ) {
      return applyRoleCompanyAlignment(
        rejectForRole(
          r,
          'Leadership and service evidence refer to different companies',
          'Leadership/decision-maker evidence and campaign service-fit evidence must refer to the same current company.',
        ),
        opts,
      );
    }
  }

  if (softwareIcp && r.decision === 'qualified' && !softwareWinner) {
    const primary =
      softwareCandidates.find((c) =>
        c.company.toLowerCase() === (opts.prospect.company ?? '').toLowerCase(),
      ) ?? softwareCandidates[0];
    if (
      primary?.finalCandidateDecision === 'needs_more_context' ||
      primary?.productType === 'ambiguous_platform' ||
      primary?.productType === 'network_or_media_platform'
    ) {
      r = {
        ...r,
        decision: 'needs_more_context',
        score: null,
        category: null,
        evidence: { ...r.evidence, industryFit: null },
        reason: `Supplied profile does not clearly show ${primary?.company ?? 'the company'} operates its own B2B software product (not a generic network/community platform). ${r.reason}`,
        rejectionReason: null,
      };
    } else if (needsIndustry) {
      r = {
        ...r,
        decision: 'needs_more_context',
        score: null,
        category: null,
        evidence: { ...r.evidence, industryFit: null },
        reason: missingCampaignServiceReason(
          opts.prospect,
          opts.icp,
          opts.mustHave,
          roleText,
        ),
        rejectionReason: null,
      };
    }
  }

  if (softwareIcp && r.decision === 'needs_more_context' && !softwareWinner) {
    const primary =
      softwareCandidates.find((c) =>
        c.company.toLowerCase() === (opts.prospect.company ?? '').toLowerCase(),
      ) ?? softwareCandidates[0];
    if (
      primary?.productType === 'non_software_company' ||
      primary?.productType === 'it_services' ||
      (primary?.finalCandidateDecision === 'rejected' && !primary.isOwnProduct)
    ) {
      r = rejectForRole(
        r,
        primary?.productType === 'it_services'
          ? 'IT/software services company — no own qualifying software product evidenced'
          : 'No own B2B software product evidenced for this company',
        primary?.productType === 'it_services'
          ? 'Profile describes software/IT services for clients (implementation, custom development, integrations) rather than operating its own B2B software product.'
          : 'Supplied profile does not show the current company operates its own B2B software/SaaS product (other-company SaaS experience does not qualify this company).',
      );
    }
  }

  if (
    softwareIcp &&
    r.decision === 'needs_more_context' &&
    softwareWinner
  ) {
    alignedPair = softwareProductPairFromCandidate(softwareWinner);
    r = withQualifyingPairFields(
      {
        ...r,
        decision: 'qualified',
        score: r.score != null && r.score >= 85 ? r.score : 90,
        category: r.category ?? 'B',
        evidence: {
          ...r.evidence,
          decisionMaker: true,
          industryFit: true,
        },
        missingInformation: [],
        reason: `Founder/leader at ${softwareWinner.company} with own B2B software product evidence: ${softwareWinner.productEvidence}`,
        rejectionReason: null,
      },
      alignedPair,
    );
  }

  if (
    r.decision === 'needs_more_context' &&
    needsIndustry &&
    alignedPair
  ) {
    r = withQualifyingPairFields(
      {
        ...r,
        decision: 'qualified',
        score: r.score != null && r.score >= 85 ? r.score : 92,
        category: r.category ?? 'B',
        evidence: {
          ...r.evidence,
          decisionMaker: true,
          industryFit: true,
        },
        reason: `Founder/leader of ${alignedPair.company} (${alignedPair.role}) with service evidence at the same company: ${alignedPair.serviceEvidence}`,
        rejectionReason: null,
      },
      alignedPair,
    );
  }

  r = applyRoleCompanyAlignment(r, opts);
  r = enforceQualifiedServiceEvidence(r, opts);
  return softwareCandidates.length
    ? { ...r, softwareProductCandidates: softwareCandidates }
    : r;
}
