import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  createBuildWorkflow,
  filterUnprocessedSnippets,
  markPageHarvestEnded,
  markProspectAlreadyProcessed,
  recordBuildPostScrollScan,
  restoreBuildWorkflowProgress,
  scanVisibleHarvestStats,
  shouldStopPageHarvest,
  transitionAfterFirstPass,
} from './build-workflow';
import { normalizeCanonicalProfileUrl } from './sales-nav/canonical-profile-url';
import type { ProspectSnippet } from './types';

function snip(url: string): ProspectSnippet {
  return { name: url, profileUrl: url };
}

describe('Continue to build — page harvest', () => {
  const first20 = Array.from({ length: 20 }, (_, i) =>
    snip(`https://www.linkedin.com/sales/lead/C${i},NAME_SEARCH,X`),
  );

  it('1 — calibration first 20 are skipped on Continue', () => {
    const wf = createBuildWorkflow('s1', {
      originalSearchUrl: 'https://www.linkedin.com/sales/search/people',
      processedProfileIds: first20.map((s) =>
        normalizeCanonicalProfileUrl(s.profileUrl),
      ),
    });
    const pending = filterUnprocessedSnippets(wf, first20);
    assert.equal(pending.length, 0);
  });

  it('2 — discovers prospect 21+ while scrolling', () => {
    let wf = createBuildWorkflow('s1', {
      originalSearchUrl: 'https://example.com/search',
      processedProfileIds: first20.map((s) =>
        normalizeCanonicalProfileUrl(s.profileUrl),
      ),
    });
    const p21 = snip('https://www.linkedin.com/sales/lead/P21,NAME_SEARCH,X');
    const pending = filterUnprocessedSnippets(wf, [...first20, p21]);
    assert.equal(pending.length, 1);
    assert.equal(pending[0]!.profileUrl, p21.profileUrl);
    wf = transitionAfterFirstPass(wf, p21.profileUrl, 'qualified');
    assert.equal(wf.pageCounts.discovered, 1);
  });

  it('3 — keeps scrolling across lazy-load cycles (no early stop)', () => {
    let wf = createBuildWorkflow('s1', {
      originalSearchUrl: 'https://example.com/search',
      processedProfileIds: [],
    });
    const stop = shouldStopPageHarvest(wf, {
      paginationReached: false,
      scrollNearBottom: false,
    });
    assert.equal(stop.stop, false);
    wf = recordBuildPostScrollScan(wf, 0, {
      actuallyAtBottom: false,
      scrollHeight: 4000,
      distanceFromBottom: 2500,
    });
    assert.equal(wf.consecutiveNoGrowthAfterScroll, 1);
    const stop2 = shouldStopPageHarvest(wf, {
      paginationReached: false,
      scrollNearBottom: false,
    });
    assert.equal(stop2.stop, false);
  });

  it('4 — one empty scan does not stop the workflow', () => {
    const wf = createBuildWorkflow('s1', {
      originalSearchUrl: 'https://example.com/search',
      processedProfileIds: first20.map((s) => s.profileUrl),
    });
    const stop = shouldStopPageHarvest(wf, {
      paginationReached: false,
      scrollNearBottom: false,
    });
    assert.equal(stop.stop, false);
  });

  it('5 — pagination reached in viewport stops harvesting', () => {
    let wf = createBuildWorkflow('s1', {
      originalSearchUrl: 'https://example.com/search',
      processedProfileIds: [],
    });
    const stop = shouldStopPageHarvest(wf, {
      paginationReached: true,
      scrollNearBottom: true,
    });
    assert.equal(stop.stop, true);
    assert.equal(stop.reason, 'pagination');
    wf = markPageHarvestEnded(wf, 'pagination');
    assert.equal(wf.paginationDetected, true);
    assert.equal(wf.buildState, 'page_complete');
  });

  it('6 — bottom + stable post-scroll no-growth stops when pagination missing', () => {
    let wf = createBuildWorkflow('s1', {
      originalSearchUrl: 'https://example.com/search',
      processedProfileIds: [],
    });
    wf = { ...wf, successfulScrolls: 2, lastScrollHeight: 5000 };
    const bottom = {
      actuallyAtBottom: true,
      scrollHeight: 5000,
      distanceFromBottom: 0,
    };
    wf = recordBuildPostScrollScan(wf, 0, bottom);
    wf = recordBuildPostScrollScan(wf, 0, bottom);
    const stop = shouldStopPageHarvest(wf, {
      paginationReached: false,
      scrollNearBottom: true,
    });
    assert.equal(stop.stop, true);
    assert.equal(stop.reason, 'exhausted');
  });

  it('12 — calibration 20 visible + pagination exists off-screen → keep scrolling', () => {
    const processed = first20.map((s) =>
      normalizeCanonicalProfileUrl(s.profileUrl),
    );
    const wf = createBuildWorkflow('s1', {
      originalSearchUrl: 'https://example.com/search',
      processedProfileIds: processed,
    });
    const visible = first20.slice(0, 4);
    const stats = scanVisibleHarvestStats(wf, visible);
    assert.equal(stats.visibleCards, 4);
    assert.equal(stats.alreadyProcessed, 4);
    assert.equal(stats.newProspects, 0);

    const stop = shouldStopPageHarvest(wf, {
      paginationReached: false,
      scrollNearBottom: false,
    });
    assert.equal(stop.stop, false);
    assert.equal(wf.buildState, 'returning_to_search');

    const p21 = snip('https://www.linkedin.com/sales/lead/P21,NAME_SEARCH,X');
    const afterScroll = filterUnprocessedSnippets(wf, [...visible, p21]);
    assert.equal(afterScroll.length, 1);
    let wf2 = transitionAfterFirstPass(wf, p21.profileUrl, 'qualified');
    assert.equal(wf2.pageCounts.discovered, 1);
  });

  it('7 — needs_more_context queued without ending harvest', () => {
    let wf = createBuildWorkflow('s1', {
      originalSearchUrl: 'https://example.com/search',
      processedProfileIds: first20.map((s) => s.profileUrl),
    });
    const p21 = 'https://www.linkedin.com/sales/lead/NMC,NAME_SEARCH,X';
    wf = transitionAfterFirstPass(wf, p21, 'needs_more_context');
    assert.equal(wf.pageCounts.needsReview, 1);
    assert.equal(wf.buildState, 'returning_to_search');
    assert.equal(wf.currentPageNeedsContextQueue.length, 1);
    assert.equal(wf.currentPageNeedsContextQueue[0]!.searchPageNumber, 1);
  });

  it('8 — pagination reached then resolve queue state', () => {
    let wf = createBuildWorkflow('s1', {
      originalSearchUrl: 'https://example.com/search',
      processedProfileIds: [],
    });
    wf = transitionAfterFirstPass(
      wf,
      'https://www.linkedin.com/sales/lead/A,NAME_SEARCH,X',
      'needs_more_context',
    );
    wf = { ...wf, buildState: 'harvesting_page' };
    wf = markPageHarvestEnded(wf, 'pagination');
    assert.equal(wf.buildState, 'resolving_page_queue');
  });

  it('9 — markProspectAlreadyProcessed skips re-qualify IDs', () => {
    const url = 'https://www.linkedin.com/sales/lead/X,NAME_SEARCH,X';
    let wf = createBuildWorkflow('s1', {
      originalSearchUrl: 'https://example.com/search',
      processedProfileIds: [url],
    });
    wf = markProspectAlreadyProcessed(wf, url);
    assert.equal(wf.processedProfileIds.length, 1);
  });

  it('10 — reload restore keeps processed prospect IDs', () => {
    const processed = first20.map((s) => s.profileUrl);
    const wf = createBuildWorkflow('s1', {
      originalSearchUrl: 'https://example.com/search',
      processedProfileIds: processed,
    });
    assert.equal(wf.processedProfileIds.length, 20);
    assert.deepEqual(
      filterUnprocessedSnippets(wf, first20).length,
      0,
    );
  });

  it('11 — restore preserves resolution cursor', () => {
    const wf = restoreBuildWorkflowProgress({
      ...createBuildWorkflow('s1', {
        originalSearchUrl: 'https://example.com/search',
        processedProfileIds: [],
      }),
      buildState: 'resolving_page_queue',
      currentPageNeedsContextQueue: [
        { profileUrl: 'a', searchPageNumber: 1 },
        { profileUrl: 'b', searchPageNumber: 1 },
      ],
      currentResolutionIndex: 1,
    });
    assert.equal(wf.currentResolutionIndex, 1);
  });

  it('13 — no-move at bottom ends page harvest, not scroll_failed', () => {
    let wf = createBuildWorkflow('s1', {
      originalSearchUrl: 'https://example.com/search',
      processedProfileIds: [],
    });
    wf = { ...wf, buildState: 'harvesting_page', harvestStatus: 'active' };
    wf = markPageHarvestEnded(wf, 'exhausted');
    assert.equal(wf.currentPageEndReached, true);
    assert.equal(wf.buildState, 'page_complete');
    assert.notEqual(wf.harvestStatus, 'scroll_failed');
  });
});
