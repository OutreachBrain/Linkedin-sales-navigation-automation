import type { LinkedInUrlCaptureDebugReport } from './sales-nav/linkedin-url-capture-debug';
import type { PoorSearchAnalysis, Prospect, ProspectSnippet, Session, SessionDraft } from './types';

export type BgRequest =
  | { type: 'GET_SESSION' }
  | { type: 'HEALTH_CHECK' }
  | { type: 'CREATE_SESSION'; draft: SessionDraft }
  | { type: 'START_CALIBRATION' }
  | { type: 'CONTINUE_TO_BUILD' }
  | { type: 'CONTINUE_ANYWAY' }
  | { type: 'PAUSE' }
  | { type: 'RESUME' }
  | { type: 'STOP' }
  | { type: 'CLEAR_SESSION' }
  | { type: 'QUALIFY_TEST'; prospect: ProspectSnippet }
  | {
      type: 'OVERRIDE_CALIBRATION';
      profileUrl: string;
      decision: 'qualified' | 'maybe' | 'rejected';
      why?: string;
    }
  // decision for override stays terminal qualified | maybe | rejected
  | { type: 'GET_CALIBRATION_PROSPECTS' }
  | { type: 'GET_QUALIFIED_PROSPECTS' }
  | { type: 'RUN_REJECTION_ANALYSIS' }
  | { type: 'INSPECT_PROFILE'; profileUrl: string }
  | { type: 'TEST_SEARCH_PAGE_SCROLL' }
  | { type: 'TEST_CAPTURE_LINKEDIN_URL' };

export type BgResponse =
  | { ok: true; session: Session | null }
  | { ok: true; health: { ok: boolean } }
  | { ok: true; result?: unknown }
  | { ok: true; prospects: Prospect[]; linkedInExportNote?: string }
  | { ok: true; prospect: Prospect }
  | { ok: true; analysis: PoorSearchAnalysis }
  | {
      ok: true;
      scroll: {
        scrolled: boolean;
        method: string;
        scrollTarget: string;
        beforeScrollTop: number;
        afterScrollTop: number;
        scrollHeight: number;
        clientHeight: number;
        moved: boolean;
        domChanged?: boolean;
        leadsMoved?: boolean;
      };
    }
  | { ok: true; linkedInCaptureDebug: LinkedInUrlCaptureDebugReport }
  | { ok: false; error: string };

export type ContentRequest =
  | { type: 'EXTRACT_NEXT' }
  | { type: 'GET_SEARCH_CONTEXT' }
  | { type: 'SCAN_VISIBLE_PROSPECTS' }
  | { type: 'SCROLL_SEARCH_RESULTS' }
  | { type: 'SCROLL_RESULTS_FOR_MORE' }
  | { type: 'GET_BUILD_PAGE_SIGNALS' }
  | { type: 'WAIT_PEOPLE_SEARCH_READY' }
  | { type: 'WAIT_FOR_SALES_NAV_SEARCH_READY'; timeoutMs?: number }
  | { type: 'PING' }
  | { type: 'CLEAR_PROCESSED' }
  | { type: 'PAGE_STATS' }
  | { type: 'ENRICH_PROFILE'; profileUrl: string }
  | { type: 'ENRICH_COMPANY'; profileUrl: string }
  | { type: 'MARK_PROCESSED'; profileUrl: string }
  | { type: 'RELEASE_PENDING'; profileUrl: string }
  | { type: 'DIAGNOSTICS' }
  | { type: 'DISMISS_LEAD_PANEL' }
  | { type: 'SCRAPE_FULL_PROFILE'; profileUrl: string }
  | { type: 'ENRICH_PROFILE_FIELDS'; profileUrl: string }
  | { type: 'CAPTURE_LINKEDIN_URL'; profileUrl: string }
  | { type: 'TEST_CAPTURE_LINKEDIN_URL' }
  | { type: 'RESTORE_PEOPLE_SEARCH' }
  | { type: 'GET_PAGINATION_NAV_STATE' }
  | { type: 'GET_PAGE_TRANSITION_SNAPSHOT' }
  | { type: 'GO_TO_NEXT_RESULTS_PAGE' }
  | {
      type: 'WAIT_FOR_NEXT_RESULTS_PAGE';
      before: {
        pageNumber: number | null;
        pageUrl: string;
        visibleProspectIds: string[];
      };
      timeoutMs?: number;
    };

export type ContentResponse =
  | {
      ok: true;
      snippet?: ProspectSnippet | null;
      snippets?: ProspectSnippet[];
      domChanged?: boolean;
      scroll?: {
        scrolled: boolean;
        method: string;
        scrollTarget: string;
        beforeScrollTop: number;
        afterScrollTop: number;
        scrollHeight: number;
        clientHeight: number;
        moved: boolean;
        domChanged?: boolean;
        leadsMoved?: boolean;
      };
      searchContext?: {
        geography?: string | null;
        companyHeadcount?: string | null;
        industry?: string | null;
        titleFilters?: string[];
        rawFilterLabels?: string[];
      } | null;
      buildPageSignals?: {
        paginationExists: boolean;
        paginationVisible: boolean;
        paginationReached: boolean;
        scrollNearBottom: boolean;
        scrollMetrics: {
          scrollContainer: string;
          scrollTop: number;
          clientHeight: number;
          scrollHeight: number;
          distanceFromBottom: number;
          atBottom: boolean;
        };
      };
      paginationNav?: {
        nextPageExists: boolean;
        nextPageEnabled: boolean;
        currentPageNumber: number | null;
      };
      pageTransitionSnapshot?: {
        pageNumber: number | null;
        pageUrl: string;
        visibleProspectIds: string[];
      };
      nextPageClick?: { clicked: boolean; error?: string };
      nextPageTransition?: {
        changed: boolean;
        after: {
          pageNumber: number | null;
          pageUrl: string;
          visibleProspectIds: string[];
        };
        waitedMs: number;
      };
      searchReadiness?: {
        ready: boolean;
        urlOk: boolean;
        containerFound: boolean;
        cardCount: number;
        scrollTargetFound: boolean;
        url: string;
        waitedMs: number;
        scrollTargetDescription: string;
        failedCondition: string | null;
      };
      pageUrl?: string;
      needsStage2?: boolean;
      stats?: {
        totalRows: number;
        unprocessed: number;
        leadRows?: number;
        seenCount?: number;
        pendingCount?: number;
      };
      diagnostics?: {
        pageUrl: string;
        leadRows: number;
        leadLinks: number;
        sampleNames: string[];
      };
      panelStillOpen?: boolean;
      linkedinUrl?: string | null;
      linkedinUrlStatus?: 'not_attempted' | 'resolved' | 'unresolved';
      linkedInCaptureDebug?: LinkedInUrlCaptureDebugReport;
      about?: string | null;
      latestExperience?: import('./types').LatestExperience | null;
    }
  | { ok: false; error: string };

export async function sendToBackground(req: BgRequest): Promise<BgResponse> {
  return chrome.runtime.sendMessage(req) as Promise<BgResponse>;
}

export async function sendToActiveTab(
  req: ContentRequest,
): Promise<ContentResponse> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) {
    return { ok: false, error: 'No active tab' };
  }
  return chrome.tabs.sendMessage(tab.id, req) as Promise<ContentResponse>;
}
