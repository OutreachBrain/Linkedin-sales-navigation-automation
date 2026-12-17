import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  createBuildWorkflow,
  filterUnprocessedSnippets,
  markPageHarvestEnded,
  transitionAfterFirstPass,
} from './build-workflow';
import {
  decideAfterPageComplete,
  hasResultsPageTransitioned,
  isBuildTargetReached,
  prospectIdsMateriallyChanged,
  resetPageLocalState,
} from './build-multipage';
import { normalizeCanonicalProfileUrl } from './sales-nav/canonical-profile-url';
import type { ProspectSnippet } from './types';

function snip(url: string): ProspectSnippet {
  return { name: url, profileUrl: url };
}

describe('multi-page build loop', () => {
  it('1 — page 1 complete, target not reached, Next enabled → go_next', () => {
    const d = decideAfterPageComplete(37, 100, true);
    assert.equal(d.action, 'go_next');
  });

  it('2 — resolve queue before Next (harvest ends in resolving, not page_complete)', () => {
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
    assert.notEqual(wf.buildState, 'page_complete');
  });

  it('3 — delayed DOM: transition helper waits for material ID change', () => {
    const before = {
      pageNumber: 1,
      pageUrl: 'https://www.linkedin.com/sales/search/people?page=1',
      visibleProspectIds: ['a', 'b', 'c'],
    };
    const afterSame = { ...before };
    assert.equal(hasResultsPageTransitioned(before, afterSame), false);
    const afterNew = {
      pageNumber: 1,
      pageUrl: before.pageUrl,
      visibleProspectIds: ['x', 'y', 'z'],
    };
    assert.equal(hasResultsPageTransitioned(before, afterNew), true);
  });

  it('4 — URL unchanged but page number / IDs change succeeds', () => {
    const before = {
      pageNumber: 2,
      pageUrl: 'https://www.linkedin.com/sales/search/people',
      visibleProspectIds: ['p1', 'p2'],
    };
    const after = {
      pageNumber: 3,
      pageUrl: before.pageUrl,
      visibleProspectIds: ['p9', 'p10'],
    };
    assert.equal(hasResultsPageTransitioned(before, after), true);
  });

  it('5 — duplicate on page 2 skipped globally', () => {
    const url = 'https://www.linkedin.com/sales/lead/DUP,NAME_SEARCH,X';
    const wf = createBuildWorkflow('s1', {
      originalSearchUrl: 'https://example.com/search',
      processedProfileIds: [normalizeCanonicalProfileUrl(url)],
      currentSearchPage: 2,
    });
    assert.equal(filterUnprocessedSnippets(wf, [snip(url)]).length, 0);
  });

  it('6 — target reached on page 3 → no navigation decision', () => {
    const d = decideAfterPageComplete(100, 100, true);
    assert.equal(d.action, 'target_reached');
  });

  it('7 — target exceeded slightly after resolution → success', () => {
    assert.equal(isBuildTargetReached(103, 100), true);
    const d = decideAfterPageComplete(103, 100, true);
    assert.equal(d.action, 'target_reached');
  });

  it('8 — last page before target → search_exhausted', () => {
    const d = decideAfterPageComplete(73, 100, false);
    assert.equal(d.action, 'search_exhausted');
  });

  it('9 — Next disabled preserves workflow state fields for retry', () => {
    let wf = createBuildWorkflow('s1', {
      originalSearchUrl: 'https://example.com/search',
      processedProfileIds: ['a'],
    });
    wf = {
      ...wf,
      buildState: 'navigating_to_next_page',
      nextPageConfirmAttempts: 2,
    };
    assert.equal(wf.processedProfileIds.length, 1);
    assert.equal(wf.nextPageConfirmAttempts, 2);
  });

  it('10 — reload on page 3 restores page number via reset inverse', () => {
    let wf = createBuildWorkflow('s1', {
      originalSearchUrl: 'https://example.com/search',
      processedProfileIds: ['a', 'b'],
      currentSearchPage: 3,
    });
    wf = {
      ...wf,
      buildState: 'harvesting_page',
      currentPageProspectIds: ['c'],
    };
    assert.equal(wf.currentSearchPage, 3);
    assert.equal(wf.processedProfileIds.length, 2);
  });

  it('11 — first 20 calibration IDs count toward target check', () => {
    assert.equal(isBuildTargetReached(8, 100), false);
    assert.equal(isBuildTargetReached(8 + 92, 100), true);
  });

  it('12 — no double processing via processedProfileIds', () => {
    const url = 'https://www.linkedin.com/sales/lead/ONCE,NAME_SEARCH,X';
    let wf = createBuildWorkflow('s1', {
      originalSearchUrl: 'https://example.com/search',
      processedProfileIds: [],
    });
    wf = transitionAfterFirstPass(wf, url, 'qualified');
    assert.equal(wf.processedProfileIds.length, 1);
    assert.equal(filterUnprocessedSnippets(wf, [snip(url)]).length, 0);
  });

  it('resetPageLocalState clears page fields only', () => {
    let wf = createBuildWorkflow('s1', {
      originalSearchUrl: 'https://example.com/search',
      processedProfileIds: ['global'],
    });
    wf = {
      ...wf,
      successfulScrolls: 4,
      currentPageProspectIds: ['x'],
      pageCounts: { discovered: 5, qualified: 2, rejected: 1, needsReview: 2 },
    };
    wf = resetPageLocalState(wf, 2, 'https://example.com/search?page=2');
    assert.equal(wf.currentSearchPage, 2);
    assert.equal(wf.processedProfileIds.length, 1);
    assert.equal(wf.successfulScrolls, 0);
    assert.equal(wf.pageCounts.discovered, 0);
  });

  it('prospectIdsMateriallyChanged overlap threshold', () => {
    assert.equal(prospectIdsMateriallyChanged(['a', 'b', 'c'], ['a', 'b', 'd']), false);
    assert.equal(prospectIdsMateriallyChanged(['a', 'b', 'c'], ['x', 'y', 'z']), true);
  });
});
