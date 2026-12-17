import type { QualificationResult, Session } from './types';

const EMPTY_EVIDENCE = {
  decisionMaker: null,
  industryFit: null,
  geographyFit: null,
  companySizeFit: null,
} as const;

export function scoreToCategory(
  score: number,
): NonNullable<QualificationResult['category']> {
  if (score >= 85) return 'A';
  if (score >= 70) return 'B';
  return 'C';
}

/** Map pipeline output to a stored/counted result for session stats and CSV. */
export function finalizeQualificationResult(
  result: QualificationResult,
): QualificationResult {
  if (result.decision === 'needs_more_context') {
    return {
      ...result,
      category: null,
      score: result.score ?? null,
      rejectionReason: null,
    };
  }

  if (
    result.decision === 'needs_enrichment' ||
    result.decision === 'needs_company_enrichment'
  ) {
    return {
      ...result,
      decision: 'maybe',
      category: 'C',
      score: result.score ?? 55,
      reason: `${result.reason} (insufficient evidence after enrichment steps)`,
      rejectionReason: null,
    };
  }

  if (result.decision === 'qualified' && result.score != null) {
    const category = result.category ?? scoreToCategory(result.score);
    return { ...result, category };
  }

  if (result.decision === 'rejected') {
    return {
      ...result,
      category: null,
      score: result.score ?? 25,
    };
  }

  if (result.decision === 'maybe') {
    return {
      ...result,
      category: result.category ?? 'C',
      score: result.score ?? 55,
    };
  }

  return result;
}

export function shouldPersistQualified(
  result: QualificationResult,
  session: Session,
): boolean {
  if (result.decision !== 'qualified') return false;
  if (result.score == null || result.score < session.minScore) return false;
  return result.category === 'A' || result.category === 'B';
}

export function isCountedAsQualified(result: QualificationResult): boolean {
  return (
    result.decision === 'qualified' &&
    (result.category === 'A' || result.category === 'B')
  );
}

export function isCountedAsRejected(result: QualificationResult): boolean {
  return result.decision === 'rejected';
}

export function isCountedAsMaybe(result: QualificationResult): boolean {
  return (
    result.decision === 'maybe' || result.decision === 'needs_more_context'
  );
}

export function defaultEvidence(): QualificationResult['evidence'] {
  return { ...EMPTY_EVIDENCE };
}
