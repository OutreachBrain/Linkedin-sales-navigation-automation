import { readBuildPageSignals } from '../lib/sales-nav/pagination';
import {
  clickNextResultsPage,
  readPageTransitionSnapshot,
  readPaginationNavState,
} from '../lib/sales-nav/pagination-navigation';
import { waitForNextResultsPageTransition } from '../lib/sales-nav/wait-for-next-results-page';
import { scrollResultsAndWaitForLoad } from '../lib/sales-nav/harvest-scroll';
import { waitForSalesNavSearchReady } from '../lib/sales-nav/wait-for-sales-nav-search-ready';
import {
  countVisibleCandidates,
  extractNextUnprocessed,
  markProfileUrlProcessed,
} from '../lib/sales-nav/parser';
import { scanVisibleProspectSnippets } from '../lib/sales-nav/scan-prospects';
import { runPageDiagnostics } from '../lib/sales-nav/diagnostics';
import { dismissLeadPanelSoft } from '../lib/sales-nav/dismiss-panel';
import { captureLinkedInUrlForLead } from '../lib/sales-nav/capture-linkedin-url';
import { runLinkedInUrlCaptureDebug } from '../lib/sales-nav/linkedin-url-capture-debug';
import { enrichCompany, enrichLeadProfile } from '../lib/sales-nav/enrich';
import { scrapeSalesNavigatorFullProfile } from '../lib/parsers/salesNavigatorProfile';
import { extractProfileEnrichmentFromLeadPanel } from '../lib/parsers/profile-enrichment-extract';
import { ensureLeadPanelOpen } from '../lib/sales-nav/enrich';
import { closeLeadPanelAsync } from '../lib/sales-nav/lead-panel';
import {
  rememberPeopleSearchUrl,
  restorePeopleSearchContext,
} from '../lib/sales-nav/search-context';
import { readSalesNavSearchContext } from '../lib/sales-nav/search-filters';
import { PROCESSED_ATTR } from '../lib/sales-nav/selectors';
import type { ContentRequest, ContentResponse } from '../lib/messaging';

/** URLs handed off to background (committed after processing). */
const committedProfileUrls = new Set<string>();
/** URLs extracted but not yet committed — allows retry if background fails. */
const pendingProfileUrls = new Set<string>();

export default defineContentScript({
  matches: ['https://www.linkedin.com/sales/*'],
  runAt: 'document_idle',
  registration: 'manifest',
  main() {
    console.log('[PQ] Sales Nav content script ready');
    rememberPeopleSearchUrl();
    chrome.runtime
      .sendMessage({
        type: 'CONTENT_SCRIPT_READY',
        url: location.href,
      })
      .catch(() => undefined);

    chrome.runtime.onMessage.addListener(
      (message: unknown, _sender, sendResponse) => {
        const req = message as ContentRequest;

        const runAsync = async () => {
          if (req.type === 'PING') {
            return {
              ok: true as const,
              snippet: null,
              pageUrl: location.href,
            };
          }

          if (req.type === 'CLEAR_PROCESSED') {
            committedProfileUrls.clear();
            pendingProfileUrls.clear();
            document
              .querySelectorAll(`[${PROCESSED_ATTR}="1"]`)
              .forEach((el) => el.removeAttribute(PROCESSED_ATTR));
            void closeLeadPanelAsync();
            return { ok: true as const, snippet: null };
          }

          if (req.type === 'MARK_PROCESSED') {
            pendingProfileUrls.delete(req.profileUrl);
            markProfileUrlProcessed(req.profileUrl, committedProfileUrls);
            return { ok: true as const, snippet: null };
          }

          if (req.type === 'RELEASE_PENDING') {
            pendingProfileUrls.delete(req.profileUrl);
            return { ok: true as const, snippet: null };
          }

          if (req.type === 'DIAGNOSTICS') {
            return {
              ok: true as const,
              diagnostics: runPageDiagnostics(),
            };
          }

          if (req.type === 'PAGE_STATS') {
            const seen = new Set([
              ...committedProfileUrls,
              ...pendingProfileUrls,
            ]);
            const stats = countVisibleCandidates(document, seen);
            return {
              ok: true as const,
              stats: {
                ...stats,
                seenCount: committedProfileUrls.size,
                pendingCount: pendingProfileUrls.size,
              },
            };
          }

          if (req.type === 'GET_BUILD_PAGE_SIGNALS') {
            rememberPeopleSearchUrl();
            return {
              ok: true as const,
              buildPageSignals: readBuildPageSignals(document),
            };
          }

          if (req.type === 'GET_PAGINATION_NAV_STATE') {
            rememberPeopleSearchUrl();
            return {
              ok: true as const,
              paginationNav: readPaginationNavState(document),
            };
          }

          if (req.type === 'GET_PAGE_TRANSITION_SNAPSHOT') {
            rememberPeopleSearchUrl();
            return {
              ok: true as const,
              pageTransitionSnapshot: readPageTransitionSnapshot(document),
            };
          }

          if (req.type === 'GO_TO_NEXT_RESULTS_PAGE') {
            rememberPeopleSearchUrl();
            const nextPageClick = clickNextResultsPage(document);
            return { ok: true as const, nextPageClick };
          }

          if (req.type === 'WAIT_FOR_NEXT_RESULTS_PAGE') {
            rememberPeopleSearchUrl();
            const nextPageTransition = await waitForNextResultsPageTransition(
              document,
              req.before,
              req.timeoutMs,
            );
            return { ok: true as const, nextPageTransition };
          }

          if (
            req.type === 'WAIT_FOR_SALES_NAV_SEARCH_READY' ||
            req.type === 'WAIT_PEOPLE_SEARCH_READY'
          ) {
            const readiness = await waitForSalesNavSearchReady(
              document,
              req.type === 'WAIT_FOR_SALES_NAV_SEARCH_READY'
                ? req.timeoutMs
                : undefined,
            );
            rememberPeopleSearchUrl();
            return { ok: true as const, searchReadiness: readiness };
          }

          if (req.type === 'GET_SEARCH_CONTEXT') {
            rememberPeopleSearchUrl();
            return {
              ok: true as const,
              searchContext: readSalesNavSearchContext(document),
            };
          }

          if (req.type === 'SCAN_VISIBLE_PROSPECTS') {
            rememberPeopleSearchUrl();
            return {
              ok: true as const,
              snippets: scanVisibleProspectSnippets(document),
            };
          }

          if (
            req.type === 'SCROLL_SEARCH_RESULTS' ||
            req.type === 'SCROLL_RESULTS_FOR_MORE'
          ) {
            rememberPeopleSearchUrl();
            const { scroll, domChanged } =
              await scrollResultsAndWaitForLoad(document);
            return { ok: true as const, scroll: { ...scroll, domChanged } };
          }

          if (req.type === 'EXTRACT_NEXT') {
            const seen = new Set([
              ...committedProfileUrls,
              ...pendingProfileUrls,
            ]);
            rememberPeopleSearchUrl();
            const hit = extractNextUnprocessed(document, seen);
            if (hit) {
              pendingProfileUrls.add(hit.snippet.profileUrl);
            }
            return {
              ok: true as const,
              snippet: hit?.snippet ?? null,
              needsStage2: false,
            };
          }

          if (req.type === 'ENRICH_PROFILE') {
            const extra = await enrichLeadProfile(req.profileUrl);
            return { ok: true as const, snippet: extra };
          }

          if (req.type === 'ENRICH_COMPANY') {
            const extra = await enrichCompany(req.profileUrl);
            return { ok: true as const, snippet: extra };
          }

          if (req.type === 'DISMISS_LEAD_PANEL') {
            const { panelStillOpen } = await dismissLeadPanelSoft();
            return { ok: true as const, snippet: null, panelStillOpen };
          }

          if (req.type === 'RESTORE_PEOPLE_SEARCH') {
            await restorePeopleSearchContext();
            return { ok: true as const, snippet: null };
          }

          if (req.type === 'TEST_CAPTURE_LINKEDIN_URL') {
            const linkedInCaptureDebug = await runLinkedInUrlCaptureDebug();
            return { ok: true as const, linkedInCaptureDebug };
          }

          if (req.type === 'CAPTURE_LINKEDIN_URL') {
            const capture = await captureLinkedInUrlForLead(req.profileUrl);
            await dismissLeadPanelSoft();
            return {
              ok: true as const,
              linkedinUrl: capture.linkedinUrl,
              linkedinUrlStatus: capture.linkedinUrlStatus,
            };
          }

          if (req.type === 'SCRAPE_FULL_PROFILE') {
            const scraped = await scrapeSalesNavigatorFullProfile(
              req.profileUrl,
            );
            await dismissLeadPanelSoft();
            return {
              ok: true as const,
              snippet: {
                profileUrl: req.profileUrl,
                name: scraped.name ?? '',
                ...scraped,
              },
            };
          }

          if (req.type === 'ENRICH_PROFILE_FIELDS') {
            const panel = await ensureLeadPanelOpen(req.profileUrl);
            const { about, latestExperience } =
              await extractProfileEnrichmentFromLeadPanel(panel);
            await dismissLeadPanelSoft();
            return {
              ok: true as const,
              about,
              latestExperience,
            };
          }

          return { ok: false as const, error: 'Unknown message' };
        };

        runAsync()
          .then(sendResponse)
          .catch((err) => {
            sendResponse({
              ok: false,
              error: err instanceof Error ? err.message : 'Content script error',
            });
          });

        return true;
      },
    );
  },
});
