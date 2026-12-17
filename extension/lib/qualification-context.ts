import type {
  QualificationContextSent,
  QualifyStage,
  SearchContext,
  Session,
  SourceContext,
} from './types';

export type { QualificationContextSent };

export function buildQualificationContext(
  session: Session,
  stage: QualifyStage,
  sourceContext: SourceContext,
  searchContext?: SearchContext | null,
): QualificationContextSent {
  return {
    campaignName: session.campaignName,
    icp: session.icpText,
    mustHave: session.mustHave ?? '',
    exclusions: session.exclusions ?? '',
    minScore: session.minScore,
    sourceContext,
    stage,
    searchContext: searchContext ?? null,
  };
}
