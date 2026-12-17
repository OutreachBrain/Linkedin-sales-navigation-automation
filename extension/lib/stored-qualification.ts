import type {
  QualificationResult,
  SourceContext,
  StoredQualification,
} from './types';

export function toStoredQualification(
  result: QualificationResult,
  sourceContext: SourceContext,
): StoredQualification {
  return {
    decision: result.decision,
    score: result.score,
    reason: result.reason,
    sourceContext,
    rejectionReason: result.rejectionReason,
    category: result.category,
    qualifyingCompany: result.qualifyingCompany ?? null,
    qualifyingRole: result.qualifyingRole ?? null,
    serviceEvidence: result.serviceEvidence ?? null,
    serviceEvidenceSource: result.serviceEvidenceSource ?? null,
  };
}

export function storedToQualificationResult(
  stored: StoredQualification,
): QualificationResult {
  return {
    decision: stored.decision,
    score: stored.score,
    confidence: 0.9,
    category: stored.category ?? null,
    evidence: {
      decisionMaker: null,
      industryFit: null,
      geographyFit: null,
      companySizeFit: null,
    },
    missingInformation: [],
    reason: stored.reason,
    rejectionReason: stored.rejectionReason ?? null,
    qualifyingCompany: stored.qualifyingCompany ?? null,
    qualifyingRole: stored.qualifyingRole ?? null,
    serviceEvidence: stored.serviceEvidence ?? null,
    serviceEvidenceSource: stored.serviceEvidenceSource ?? null,
  };
}

export function effectiveQualificationResult(
  prospect: {
    qualification: QualificationResult;
    finalQualification?: StoredQualification;
  },
): QualificationResult {
  if (prospect.finalQualification) {
    return storedToQualificationResult(prospect.finalQualification);
  }
  return prospect.qualification;
}

export function firstPassDisplay(
  prospect: {
    qualification: QualificationResult;
    firstPassQualification?: StoredQualification;
  },
): StoredQualification {
  if (prospect.firstPassQualification) {
    return prospect.firstPassQualification;
  }
  return toStoredQualification(prospect.qualification, 'search_result_only');
}
