import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { selectBuildLoopAction } from './build-loop-action';
import type { BuildState } from './build-workflow';

function decide(
  overrides: Partial<{
    targetReached: boolean;
    unprocessedOnPage: number;
    pendingResolutionCount: number;
    pageFullyHarvested: boolean;
    nextPageEnabled: boolean;
    buildState: BuildState;
  }>,
) {
  return selectBuildLoopAction({
    targetReached: false,
    unprocessedOnPage: 0,
    pendingResolutionCount: 0,
    pageFullyHarvested: false,
    nextPageEnabled: false,
    buildState: 'harvesting_page',
    ...overrides,
  });
}

describe('build loop action selection', () => {
  it('1 — calibration 20 done, 5 unprocessed on page → process then harvest', () => {
    assert.equal(
      decide({ unprocessedOnPage: 5, pageFullyHarvested: false }),
      'process_prospect',
    );
    assert.equal(
      decide({ unprocessedOnPage: 0, pageFullyHarvested: false }),
      'continue_harvest',
    );
    assert.equal(
      decide({
        unprocessedOnPage: 0,
        pageFullyHarvested: true,
        nextPageEnabled: true,
        buildState: 'page_complete',
      }),
      'click_next',
    );
  });

  it('2 — zero unprocessed, page harvested, Next enabled → next-page not pause', () => {
    assert.equal(
      decide({
        unprocessedOnPage: 0,
        pageFullyHarvested: true,
        nextPageEnabled: true,
        buildState: 'page_complete',
      }),
      'click_next',
    );
  });

  it('3 — pending needs_more_context → resolve before page_complete navigation', () => {
    assert.equal(
      decide({
        unprocessedOnPage: 0,
        pageFullyHarvested: true,
        pendingResolutionCount: 2,
        buildState: 'harvesting_page',
      }),
      'resolve_profile',
    );
    assert.equal(
      decide({
        pendingResolutionCount: 1,
        buildState: 'resolving_page_queue',
      }),
      'resolve_profile',
    );
  });

  it('4 — target reached mid-page → finish without Next', () => {
    assert.equal(
      decide({ targetReached: true, nextPageEnabled: true }),
      'finish_target',
    );
  });

  it('5 — last page, no Next → search exhausted', () => {
    assert.equal(
      decide({
        pageFullyHarvested: true,
        nextPageEnabled: false,
        buildState: 'page_complete',
      }),
      'finish_exhausted',
    );
  });

  it('6 — Next navigation uses click_next / wait_next_page states', () => {
    assert.equal(decide({ buildState: 'navigating_to_next_page' }), 'click_next');
    assert.equal(decide({ buildState: 'waiting_for_next_page' }), 'wait_next_page');
  });

  it('7 — reload resume: harvesting_page with unprocessed continues process', () => {
    assert.equal(
      decide({
        buildState: 'harvesting_page',
        unprocessedOnPage: 3,
        pageFullyHarvested: false,
      }),
      'process_prospect',
    );
  });

  it('8 — global dedup: processed prospects do not re-enter process action', () => {
    assert.equal(
      decide({ unprocessedOnPage: 0, pageFullyHarvested: false }),
      'continue_harvest',
    );
  });
});
