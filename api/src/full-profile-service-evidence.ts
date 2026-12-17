import {
  requiresCampaignServiceEvidence,
} from './campaign-evidence.js';
import { icpRequiresOwnB2BSoftwareProduct } from './b2b-software-product-evidence.js';
import {
  findAlignedQualifyingPair,
  withQualifyingPairFields,
} from './role-company-alignment.js';
import type { ProspectSnippet, QualificationResult } from './schemas.js';
import {
  collectCurrentCompanyNames,
  serviceEvidenceMatchesQualifyingCompany,
} from './service-evidence-company-alignment.js';
import {
  isSubstantiveCampaignServiceEvidence,
  type ServiceEvidenceSource,
} from './service-evidence-validation.js';

const VALID_SOURCES = new Set<ServiceEvidenceSource>([
  'headline',
  'about',
  'experience_description',
  'company_description',
]);

function isValidSource(
  value: string | null | undefined,
): value is ServiceEvidenceSource {
  return value != null && VALID_SOURCES.has(value as ServiceEvidenceSource);
}

/** Full-profile qualified requires substantive serviceEvidence + serviceEvidenceSource. */
export function enforceQualifiedServiceEvidence(
  result: QualificationResult,
  opts: { icp: string; mustHave?: string; prospect: ProspectSnippet },
): QualificationResult {
  if (result.decision !== 'qualified') {
    return result;
  }
  if (
    icpRequiresOwnB2BSoftwareProduct(opts.icp, opts.mustHave) ||
    !requiresCampaignServiceEvidence(opts.icp, opts.mustHave)
  ) {
    return result;
  }

  const pair = findAlignedQualifyingPair(
    opts.prospect,
    opts.icp,
    opts.mustHave,
  );

  if (pair) {
    return withQualifyingPairFields(
      {
        ...result,
        evidence: {
          ...result.evidence,
          industryFit: true,
          decisionMaker: true,
        },
        reason: `Founder/leader of ${pair.company} (${pair.role}) with service evidence at the same company: ${pair.serviceEvidence}`,
        rejectionReason: null,
      },
      pair,
    );
  }

  const evidence = result.serviceEvidence?.trim() ?? '';
  const source = result.serviceEvidenceSource;
  const qualifyingCompany =
    result.qualifyingCompany?.trim() ?? opts.prospect.company?.trim() ?? '';
  const currentCompanies = collectCurrentCompanyNames(opts.prospect);
  const modelOk =
    evidence.length > 0 &&
    isValidSource(source) &&
    isSubstantiveCampaignServiceEvidence(evidence, opts.icp, opts.mustHave) &&
    (!qualifyingCompany ||
      serviceEvidenceMatchesQualifyingCompany(
        evidence,
        qualifyingCompany,
        currentCompanies,
      ));

  if (modelOk) {
    return {
      ...result,
      serviceEvidence: evidence,
      serviceEvidenceSource: source,
    };
  }

  const couldResolve =
    result.decision === 'qualified' &&
    (result.missingInformation.length > 0 ||
      /unclear|unknown|not confirm|could not|insufficient/i.test(result.reason));

  return {
    ...result,
    decision: couldResolve ? 'needs_more_context' : 'rejected',
    score: null,
    category: null,
    qualifyingCompany: result.qualifyingCompany ?? null,
    qualifyingRole: result.qualifyingRole ?? null,
    serviceEvidence: null,
    serviceEvidenceSource: null,
    evidence: {
      ...result.evidence,
      industryFit: false,
    },
    rejectionReason: couldResolve
      ? null
      : 'No substantive evidence that the qualifying company offers campaign-required services',
    reason: couldResolve
      ? 'Leadership may be present, but supplied profile lacks substantive evidence that the same company delivers the campaign-required client-facing services.'
      : 'Supplied service evidence is generic (role title, biography, or non-service sales language) and does not establish that the company offers campaign-required services.',
  };
}
