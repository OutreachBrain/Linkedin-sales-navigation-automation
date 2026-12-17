import { qualifyProspectApi } from './api-client';
import {
  buildFullProfileQualifyProspect,
  logFinalQualificationPayload,
  logSoftwareProductCandidateDebug,
  mergeEnrichedFullProfileSnippet,
} from './full-profile-qualify';
import { buildQualificationContext } from './qualification-context';
import { finalizeQualificationResult } from './qualify-policy';
import { applyProfileEnrichment } from './profile-enrichment';
import { applyLinkedInUrlCapture } from './linkedin-url-resolution';
import { hashQualifyPayload } from './payload-hash';
import { toStoredQualification } from './stored-qualification';
import type {
  FullProfileQualificationTrace,
  Prospect,
  ProspectQualifyDebug,
  ProspectSnippet,
  QualificationResult,
  SearchContext,
  Session,
} from './types';

/** Apply scrape enrichment fields before full_profile qualification (does not save). */
export function applyScrapedProfileEnrichment(
  prospect: Prospect,
  scraped: Partial<ProspectSnippet>,
): Prospect {
  const linkedInStatus =
    scraped.linkedinUrlStatus ??
    (scraped.linkedinUrl ? 'resolved' : 'unresolved');
  const withLinkedIn = applyLinkedInUrlCapture(
    prospect,
    scraped.linkedinUrl ?? null,
    linkedInStatus,
  );
  return applyProfileEnrichment(withLinkedIn, {
    about: scraped.about ?? null,
    latestExperience: scraped.latestExperience ?? null,
    visitSucceeded: true,
  });
}

export async function qualifyFullProfileInspect(
  session: Session,
  prospect: Prospect,
  scraped: Partial<ProspectSnippet>,
  searchContext: SearchContext | null = null,
): Promise<{
  merged: ProspectSnippet;
  result: QualificationResult;
  fullProfileQualifyDebug: ProspectQualifyDebug;
  trace: FullProfileQualificationTrace;
}> {
  const merged = mergeEnrichedFullProfileSnippet(prospect, scraped);
  const sentToApi = buildFullProfileQualifyProspect(prospect, scraped);
  const payloadHash = hashQualifyPayload({
    sourceContext: 'full_profile',
    prospect: sentToApi,
  });
  const firstPassDecision =
    prospect.firstPassQualification?.decision ??
    prospect.qualification.decision;

  console.log('[full-profile-qualify] request started', {
    name: prospect.name,
    firstPassDecision,
    fullProfilePayloadHash: payloadHash,
  });

  const qualificationContext = buildQualificationContext(
    session,
    'full_profile',
    'full_profile',
    searchContext,
  );
  logFinalQualificationPayload(sentToApi, qualificationContext);

  const raw = await qualifyProspectApi({
    stage: 'full_profile',
    campaignName: session.campaignName,
    icp: session.icpText,
    mustHave: session.mustHave || undefined,
    exclusions: session.exclusions || undefined,
    minScore: session.minScore,
    calibrationRules: session.calibrationRules,
    prospect: sentToApi,
    searchContext: searchContext ?? undefined,
  });
  const result = finalizeQualificationResult(raw);
  logSoftwareProductCandidateDebug(result.softwareProductCandidates);

  console.log('[full-profile-qualify] response received', {
    name: prospect.name,
    fullProfileDecision: result.decision,
    firstPassDecision,
  });

  const fullProfileQualifyDebug: ProspectQualifyDebug = {
    sourceContext: 'full_profile',
    contextSource: 'full_profile',
    finalStage: 'full_profile',
    sentToApi,
    qualificationContext,
    apiCalls: [
      {
        stage: 'full_profile',
        sourceContext: 'full_profile',
        contextSource: 'full_profile',
        prospect: sentToApi,
        qualificationContext,
      },
    ],
    softwareProductCandidates: result.softwareProductCandidates,
  };

  return {
    merged,
    result,
    fullProfileQualifyDebug,
    trace: {
      firstPassDecision,
      fullProfileRequestStarted: true,
      fullProfilePayloadHash: payloadHash,
      fullProfileResponseReceived: true,
      fullProfileDecision: result.decision,
      finalQualification: result.decision,
    },
  };
}

export function applyFinalQualificationToProspect(
  prospect: Prospect,
  merged: ProspectSnippet,
  result: QualificationResult,
  fullProfileQualifyDebug: ProspectQualifyDebug,
  trace?: FullProfileQualificationTrace,
): Prospect {
  const firstPass =
    prospect.firstPassQualification ??
    toStoredQualification(prospect.qualification, 'search_result_only');
  const finalStored = toStoredQualification(result, 'full_profile');

  const searchCardCompany =
    prospect.searchCardCompany ?? prospect.company ?? merged.company;
  const exportCompany =
    result.qualifyingCompany ??
    (result.decision === 'qualified' ? merged.company : undefined) ??
    prospect.company;
  const exportTitle = result.qualifyingRole ?? merged.title ?? prospect.title;

  let next: Prospect = {
    ...prospect,
    ...merged,
    searchCardCompany,
    qualifyingCompany: result.qualifyingCompany ?? null,
    qualifyingRole: result.qualifyingRole ?? null,
    company: exportCompany ?? merged.company,
    title: exportTitle ?? merged.title,
    firstPassQualification: firstPass,
    finalQualification: finalStored,
    qualification: {
      ...result,
      source: result.source ?? 'ai',
    },
    fullProfileQualifyDebug,
    fullProfileQualificationTrace: trace ?? {
      firstPassDecision: firstPass.decision,
      fullProfileRequestStarted: true,
      fullProfilePayloadHash: hashQualifyPayload(fullProfileQualifyDebug.sentToApi),
      fullProfileResponseReceived: true,
      fullProfileDecision: result.decision,
      finalQualification: finalStored.decision,
    },
  };
  console.log('[full-profile-qualify] final state', {
    name: prospect.name,
    firstPassDecision: firstPass.decision,
    fullProfileDecision: result.decision,
    finalQualification: finalStored.decision,
  });
  if (merged.linkedinUrl !== undefined || merged.linkedinUrlStatus) {
    next = applyLinkedInUrlCapture(
      next,
      merged.linkedinUrl ?? null,
      merged.linkedinUrlStatus ??
        (merged.linkedinUrl ? 'resolved' : next.linkedinUrlStatus ?? 'not_attempted'),
    );
  }
  if (
    prospect.profileEnrichmentStatus &&
    prospect.profileEnrichmentStatus !== 'not_started'
  ) {
    next = {
      ...next,
      about: next.about ?? prospect.about,
      latestExperience: next.latestExperience ?? prospect.latestExperience,
      profileEnrichmentStatus: prospect.profileEnrichmentStatus,
    };
  }
  return next;
}
