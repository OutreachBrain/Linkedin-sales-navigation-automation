export type EvidenceState = true | false | null;

export interface QualificationEvidence {
  decisionMaker: EvidenceState;
  industryFit: EvidenceState;
  geographyFit: EvidenceState;
  companySizeFit: EvidenceState;
}

export type QualificationDecision =
  | 'qualified'
  | 'rejected'
  | 'needs_more_context'
  | 'needs_enrichment'
  | 'needs_company_enrichment'
  | 'maybe';

export type QualificationCategory = 'A' | 'B' | 'C' | null;

export interface SoftwareProductCandidateDebug {
  company: string;
  role: string;
  isCurrent: boolean;
  isFounderOwner: boolean;
  ownProductEvidence?: string[];
  b2bEvidence?: string[] | boolean;
  otherCompanyEvidenceIgnored?: string[];
  productEvidence: string | null;
  productType: string;
  b2bEvidenceFlag?: boolean;
  isOwnProduct: boolean;
  qualifies: boolean;
  finalCandidateDecision: string;
}

export interface QualificationResult {
  decision: QualificationDecision;
  score: number | null;
  confidence: number;
  category: QualificationCategory;
  evidence: QualificationEvidence;
  missingInformation: string[];
  reason: string;
  rejectionReason: string | null;
  qualifyingCompany?: string | null;
  qualifyingRole?: string | null;
  serviceEvidence?: string | null;
  serviceEvidenceSource?:
    | 'headline'
    | 'about'
    | 'experience_description'
    | 'company_description'
    | null;
  /** @deprecated alias for older stored rows */
  rejection_reason?: string | null;
  source?: 'ai' | 'prefilter' | 'override';
  softwareProductCandidates?: SoftwareProductCandidateDebug[];
}

/** Visible current-role line from a Sales Nav search result card. */
export interface SearchCardCurrentRole {
  title?: string;
  company?: string;
  /** Exact visible line text (may be truncated). */
  raw: string;
  isPrimary?: boolean;
}

export interface ExperienceEntry {
  title: string | null;
  company: string | null;
  startDate: string | null;
  endDate: string | null;
  isCurrent: boolean;
  location: string | null;
  description: string | null;
}

export interface LatestExperience {
  title: string | null;
  company: string | null;
  date: string | null;
  description: string | null;
}

export type ProfileEnrichmentStatus =
  | 'not_started'
  | 'enriched'
  | 'partial'
  | 'failed';

export interface ProfileEnrichmentUiState {
  phase: 'idle' | 'resolving' | 'complete';
  resolvingProgress: number;
  resolvingTotal: number;
  enrichedCount: number;
  partialCount: number;
  failedCount: number;
  aboutCapturedCount: number;
  latestExperienceCapturedCount: number;
  inspectingName: string | null;
}

/** Dev trace: first-pass vs full_profile qualification lifecycle. */
export interface FullProfileQualificationTrace {
  firstPassDecision: QualificationDecision;
  fullProfileRequestStarted: boolean;
  fullProfilePayloadHash: string;
  fullProfileResponseReceived: boolean;
  fullProfileDecision: QualificationDecision;
  finalQualification: QualificationDecision;
}

export interface StoredQualification {
  decision: QualificationDecision;
  score: number | null;
  reason: string;
  sourceContext: SourceContext;
  rejectionReason?: string | null;
  category?: QualificationCategory;
  qualifyingCompany?: string | null;
  qualifyingRole?: string | null;
  serviceEvidence?: string | null;
  serviceEvidenceSource?:
    | 'headline'
    | 'about'
    | 'experience_description'
    | 'company_description'
    | null;
}

export type LinkedInUrlStatus = 'not_attempted' | 'resolved' | 'unresolved';

export interface LinkedInUrlUiState {
  phase: 'idle' | 'resolving' | 'complete';
  resolvingProgress: number;
  resolvingTotal: number;
  qualifiedCount: number;
  resolvedCount: number;
  unresolvedCount: number;
  inspectingName: string | null;
}

export interface ProspectSnippet {
  name: string;
  headline?: string;
  title?: string;
  company?: string;
  location?: string;
  profileUrl: string;
  /** Standard https://www.linkedin.com/in/... when captured from Sales Nav menu. */
  linkedinUrl?: string | null;
  linkedinUrlStatus?: LinkedInUrlStatus;
  companySize?: string;
  industry?: string;
  about?: string;
  companyDescription?: string;
  experience?: string;
  specialties?: string;
  /** All visible current roles on the search card (if multiple). */
  searchCardCurrentRoles?: SearchCardCurrentRole[];
  experienceEntries?: ExperienceEntry[];
  latestExperience?: LatestExperience | null;
  profileEnrichmentStatus?: ProfileEnrichmentStatus;
}

export interface Prospect extends ProspectSnippet {
  id: string;
  sessionId: string;
  /** Sales Navigator lead URL (search card / lead panel). */
  salesNavigatorUrl?: string;
  /** Company shown on the Sales Nav search card when first discovered. */
  searchCardCompany?: string;
  /** Current company that satisfied full-profile ICP (may differ from search card). */
  qualifyingCompany?: string | null;
  qualifyingRole?: string | null;
  /** Sales Navigator results page this prospect was discovered on (build mode). */
  searchPageNumber?: number;
  /** Effective decision for export/stats (final if present, else first pass). */
  qualification: QualificationResult;
  firstPassQualification?: StoredQualification;
  finalQualification?: StoredQualification;
  createdAt: string;
  userOverride?: boolean;
  /** Dev-only: first-pass payload sent to qualification API. */
  qualifyDebug?: ProspectQualifyDebug;
  /** Dev-only: full_profile inspect payload sent to POST /qualify. */
  fullProfileQualifyDebug?: ProspectQualifyDebug;
  /** Dev-only: full_profile vs first-pass decision trace. */
  fullProfileQualificationTrace?: FullProfileQualificationTrace;
  profileEnrichmentStatus?: ProfileEnrichmentStatus;
}

export type SessionPhase =
  | 'define'
  | 'calibration'
  | 'running'
  | 'paused'
  | 'stopped'
  | 'poor_search'
  | 'completed';

export type SessionStatus = SessionPhase;

export interface PoorSearchAnalysis {
  categories: { label: string; count: number }[];
  diagnosis: string;
  filterSuggestions: {
    titles: { add: string[]; exclude: string[] };
    headcount?: string;
    industry?: string;
  };
}

export interface CalibrationUiState {
  workflowPhase:
    | 'harvesting'
    | 'qualifying_sample'
    | 'resolving_sample_context'
    | 'resolving_sample_linkedin_urls'
    | 'sample_complete'
    /** @deprecated legacy persisted values */
    | 'first_pass'
    | 'first_pass_complete'
    | 'resolving'
    | 'complete';
  harvestProgress: number;
  harvestTarget: number;
  pageExhausted: boolean;
  harvestLoadingMore: boolean;
  harvestStatus: 'active' | 'scroll_failed' | 'page_exhausted' | 'target_reached';
  scrollAttempts: number;
  successfulScrolls: number;
  lastScanNewCount: number;
  firstPassProgress: number;
  firstPassTotal: number;
  firstPassCounts: {
    qualified: number;
    needsMoreContext: number;
    rejected: number;
  } | null;
  resolvingProgress: number;
  resolvingTotal: number;
  sampleLinkedInResolvingProgress: number;
  sampleLinkedInResolvingTotal: number;
  inspectingName: string | null;
  sampleLinkedInStats: {
    sampleQualified: number;
    urlsResolved: number;
    urlsUnresolved: number;
    urlsNotAttempted: number;
  } | null;
  finalCounts: {
    checked: number;
    qualified: number;
    maybe: number;
    rejected: number;
  } | null;
  finalYieldPct: number | null;
  sampleComplete: boolean;
}

export interface BuildUiState {
  buildState:
    | 'idle'
    | 'returning_to_search'
    | 'waiting_for_search_dom'
    | 'harvesting_page'
    | 'resolving_page_queue'
    | 'page_complete'
    | 'navigating_to_next_page'
    | 'waiting_for_next_page'
    | 'target_reached'
    | 'search_exhausted'
    | 'paused'
    | 'error';
  currentSearchPage: number;
  targetQualified: number;
  finalQualifiedCount: number;
  sessionChecked: number;
  sessionMaybe: number;
  sessionRejected: number;
  pagesProcessed: number;
  returningToSearch: boolean;
  waitingForSearchDom: boolean;
  searchReadinessLog: string[];
  lastReadinessCardCount: number | null;
  pageCounts: {
    discovered: number;
    qualified: number;
    rejected: number;
    needsReview: number;
  };
  scanningCurrentPage: boolean;
  loadingMoreProspects: boolean;
  currentPageScanned: boolean;
  resolvingProgress: number;
  resolvingTotal: number;
  inspectingName: string | null;
  paginationDetected: boolean;
  paginationExists: boolean;
  paginationReached: boolean;
  pageComplete: boolean;
  targetReached: boolean;
  searchExhausted: boolean;
  loadingNextPage: boolean;
  endOfPageReached: boolean;
  scrollAttempts: number;
  successfulScrolls: number;
  lastScanNewCount: number;
  harvestStatus: 'active' | 'scroll_failed';
  searchDomReady: boolean;
  visibleCards: number;
  alreadyProcessedVisible: number;
  scrollContainerHint: string;
  distanceFromBottom: number | null;
  atBottom: boolean;
  harvestDebug: {
    searchDomReady: boolean;
    visibleCards: number;
    knownOnPage: number;
    newCards: number;
    paginationExists: boolean;
    paginationVisible: boolean;
    scrollContainer: string;
    scrollTop: number;
    clientHeight: number;
    scrollHeight: number;
    distanceFromBottom: number | null;
    atBottom: boolean;
    scrollAttempts: number;
    successfulScrolls: number;
  };
}

export interface Session {
  id: string;
  campaignName: string;
  icpText: string;
  mustHave: string;
  exclusions: string;
  calibrationRules: string[];
  minScore: number;
  targetCount: number;
  phase: SessionPhase;
  status: SessionStatus;
  startedAt: string;
  checked: number;
  qualified: number;
  rejected: number;
  maybe: number;
  countA: number;
  countB: number;
  yieldPct: number;
  calibrationProcessed: number;
  calibrationOverrides: number;
  batchYields: number[];
  currentBatchChecked: number;
  skipNextQualityGate: boolean;
  poorSearchAnalysis?: PoorSearchAnalysis;
  lastError?: string;
  debugLastQualify?: { request: unknown; response: unknown };
  /** Live calibration sample workflow (first pass + auto resolve). */
  calibrationUi?: CalibrationUiState;
  /** Live build (current-page harvest + resolve) workflow. */
  buildUi?: BuildUiState;
  /** LinkedIn /in/ URL resolution for qualified export rows. */
  linkedinUrlUi?: LinkedInUrlUiState;
  /** Post-build About + latest experience enrichment. */
  profileEnrichmentUi?: ProfileEnrichmentUiState;
  /** Derived from persisted prospects (GET_SESSION only). */
  campaignStatsDebug?: {
    persistedUniqueProspects: number;
    withFirstPass: number;
    withFinalQualification: number;
    effectiveQualified: number;
    effectiveMaybe: number;
    effectiveRejected: number;
    unresolved: number;
  };
  /** First calibration sample stats (derived, not authoritative). */
  calibrationSampleStats?: {
    totalChecked: number;
    totalQualified: number;
    totalMaybe: number;
    totalRejected: number;
    yieldPct: number;
  };
}

export interface SessionDraft {
  campaignName: string;
  icpText: string;
  mustHave?: string;
  exclusions?: string;
  minScore?: number;
  targetCount?: number;
}

export type QualifyStage =
  | 'search_card'
  | 'profile_enriched'
  | 'company_enriched'
  | 'full_profile';

/** Whether the deciding API call used list-row data only or enriched profile/company fields. */
export type SourceContext =
  | 'search_result_only'
  | 'full_profile_context'
  | 'full_profile';

/** @deprecated use SourceContext */
export type QualifyContextSource = SourceContext;

/** Visible Sales Navigator search filters (supporting context for qualify API). */
export interface SearchContext {
  geography?: string | null;
  companyHeadcount?: string | null;
  industry?: string | null;
  titleFilters?: string[];
  rawFilterLabels?: string[];
}

export interface QualificationContextSent {
  campaignName: string;
  icp: string;
  mustHave: string;
  exclusions: string;
  minScore: number;
  sourceContext: SourceContext;
  stage: QualifyStage;
  searchContext?: SearchContext | null;
}

export interface QualifyApiCallDebug {
  stage: QualifyStage;
  sourceContext: SourceContext;
  /** @deprecated use sourceContext */
  contextSource?: SourceContext;
  prospect: ProspectSnippet;
  qualificationContext?: QualificationContextSent;
}

/** Temporary dev trace of what was sent to POST /qualify. */
export interface ProspectQualifyDebug {
  sourceContext: SourceContext;
  /** @deprecated use sourceContext */
  contextSource?: SourceContext;
  /** Stage of the API call that produced the stored qualification (null = prefilter). */
  finalStage: QualifyStage | null;
  /** Normalized prospect on the final AI call (or search row if prefilter). */
  sentToApi: ProspectSnippet;
  apiCalls: QualifyApiCallDebug[];
  /** Campaign fields sent on the final API call (when not prefilter). */
  qualificationContext?: QualificationContextSent;
  prefilter?: boolean;
  softwareProductCandidates?: SoftwareProductCandidateDebug[];
}
