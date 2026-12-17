import { qualifyProspectApi } from './api-client';
import { normalizeProspectForApi } from './normalize-prospect';
import { runPreFilter } from './pre-filter';
import { finalizeQualificationResult } from './qualify-policy';
import { buildQualificationContext } from './qualification-context';
import type {
  ProspectQualifyDebug,
  ProspectSnippet,
  QualificationResult,
  QualifyApiCallDebug,
  QualifyStage,
  SearchContext,
  Session,
  SourceContext,
} from './types';

/** Re-enable profile/company enrichment stages when ready. */
const AUTO_PROFILE_ENRICHMENT = false;

export interface QualifyPipelineDeps {
  enrichProfile: (profileUrl: string) => Promise<Partial<ProspectSnippet>>;
  enrichCompany: (profileUrl: string) => Promise<Partial<ProspectSnippet>>;
  getSearchContext?: () => Promise<SearchContext | null>;
  onDebug?: (payload: { stage: QualifyStage; prospect: string; result: unknown }) => void;
}

export interface QualifyPipelineOutcome {
  result: QualificationResult;
  snippet: ProspectSnippet;
  qualifyDebug: ProspectQualifyDebug;
}

function sourceContextForStage(stage: QualifyStage): SourceContext {
  if (stage === 'search_card') return 'search_result_only';
  if (stage === 'full_profile') return 'full_profile';
  return 'full_profile_context';
}

async function callStage(
  session: Session,
  stage: QualifyStage,
  prospect: ProspectSnippet,
  searchContext: SearchContext | null,
): Promise<QualificationResult> {
  return qualifyProspectApi({
    stage,
    campaignName: session.campaignName,
    icp: session.icpText,
    mustHave: session.mustHave || undefined,
    exclusions: session.exclusions || undefined,
    minScore: session.minScore,
    calibrationRules: session.calibrationRules,
    prospect,
    searchContext: searchContext ?? undefined,
  });
}

function mergeSnippet(
  base: ProspectSnippet,
  extra: Partial<ProspectSnippet>,
): ProspectSnippet {
  return {
    ...base,
    ...Object.fromEntries(
      Object.entries(extra).filter(([, v]) => v != null && v !== ''),
    ),
  };
}

function recordApiCall(
  session: Session,
  apiCalls: QualifyApiCallDebug[],
  stage: QualifyStage,
  snippet: ProspectSnippet,
  searchContext: SearchContext | null,
): ProspectSnippet {
  const normalized = normalizeProspectForApi(snippet);
  const sourceContext = sourceContextForStage(stage);
  apiCalls.push({
    stage,
    sourceContext,
    contextSource: sourceContext,
    prospect: normalized,
    qualificationContext: buildQualificationContext(
      session,
      stage,
      sourceContext,
      searchContext,
    ),
  });
  return normalized;
}

function buildQualifyDebug(
  finalStage: QualifyStage | null,
  lastSent: ProspectSnippet,
  apiCalls: QualifyApiCallDebug[],
  extra?: Partial<ProspectQualifyDebug>,
): ProspectQualifyDebug {
  const sourceContext: SourceContext =
    finalStage == null || finalStage === 'search_card'
      ? 'search_result_only'
      : 'full_profile_context';
  const lastCall = apiCalls.at(-1);
  return {
    sourceContext,
    contextSource: sourceContext,
    finalStage,
    sentToApi: lastSent,
    apiCalls,
    qualificationContext: lastCall?.qualificationContext,
    ...extra,
  };
}

export async function runQualificationPipeline(
  session: Session,
  initialSnippet: ProspectSnippet,
  deps: QualifyPipelineDeps,
): Promise<QualifyPipelineOutcome> {
  let snippet = { ...initialSnippet };
  const apiCalls: QualifyApiCallDebug[] = [];
  const searchContext = deps.getSearchContext
    ? await deps.getSearchContext().catch(() => null)
    : null;

  const pre = runPreFilter(snippet, session.exclusions);
  if (pre) {
    const sentToApi = normalizeProspectForApi(snippet);
    return {
      result: finalizeQualificationResult(pre),
      snippet,
      qualifyDebug: buildQualifyDebug(null, sentToApi, [], { prefilter: true }),
    };
  }

  let result = await callStage(session, 'search_card', snippet, searchContext);
  const lastSent = recordApiCall(
    session,
    apiCalls,
    'search_card',
    snippet,
    searchContext,
  );
  deps.onDebug?.({ stage: 'search_card', prospect: snippet.name, result });

  if (result.decision === 'needs_more_context') {
    return {
      result: finalizeQualificationResult(result),
      snippet,
      qualifyDebug: buildQualifyDebug('search_card', lastSent, apiCalls),
    };
  }

  if (!AUTO_PROFILE_ENRICHMENT) {
    if (result.decision === 'needs_enrichment') {
      result = {
        ...result,
        decision: 'needs_more_context',
        score: null,
        category: null,
      };
    }
    return {
      result: finalizeQualificationResult(result),
      snippet,
      qualifyDebug: buildQualifyDebug('search_card', lastSent, apiCalls),
    };
  }

  if (result.decision === 'needs_enrichment') {
    const extra = await deps.enrichProfile(snippet.profileUrl);
    snippet = mergeSnippet(snippet, extra);
    result = await callStage(session, 'profile_enriched', snippet, searchContext);
    recordApiCall(session, apiCalls, 'profile_enriched', snippet, searchContext);
    deps.onDebug?.({ stage: 'profile_enriched', prospect: snippet.name, result });
  }

  if (AUTO_PROFILE_ENRICHMENT && result.decision === 'needs_company_enrichment') {
    const extra = await deps.enrichCompany(snippet.profileUrl);
    snippet = mergeSnippet(snippet, extra);
    result = await callStage(session, 'company_enriched', snippet, searchContext);
    recordApiCall(session, apiCalls, 'company_enriched', snippet, searchContext);
    deps.onDebug?.({ stage: 'company_enriched', prospect: snippet.name, result });
  }

  const finalStage: QualifyStage =
    apiCalls.at(-1)?.stage ?? 'search_card';
  return {
    result: finalizeQualificationResult(result),
    snippet,
    qualifyDebug: buildQualifyDebug(
      finalStage,
      normalizeProspectForApi(snippet),
      apiCalls,
    ),
  };
}
