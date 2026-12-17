import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { BuildPageSignals } from './pagination';
import type { ScrollSearchResultsResult } from './scroll-search-results';
import { scrollSearchResultsWithRetry } from './scroll-with-retry';

function scrollResult(
  overrides: Partial<ScrollSearchResultsResult> = {},
): ScrollSearchResultsResult {
  return {
    scrolled: false,
    method: 'none',
    scrollTarget: 'test',
    beforeScrollTop: 0,
    afterScrollTop: 0,
    scrollHeight: 1000,
    clientHeight: 400,
    moved: false,
    ...overrides,
  };
}

function signals(
  overrides: Partial<BuildPageSignals> & {
    distanceFromBottom?: number;
    atBottom?: boolean;
  } = {},
): BuildPageSignals {
  const distanceFromBottom = overrides.distanceFromBottom ?? 800;
  const atBottom = overrides.atBottom ?? distanceFromBottom <= 200;
  return {
    paginationExists: false,
    paginationVisible: false,
    paginationReached: overrides.paginationReached ?? false,
    scrollNearBottom: overrides.scrollNearBottom ?? atBottom,
    scrollMetrics: {
      scrollContainer: 'div#results',
      scrollTop: 100,
      clientHeight: 400,
      scrollHeight: 100 + 400 + distanceFromBottom,
      distanceFromBottom,
      atBottom,
    },
  };
}

describe('scrollSearchResultsWithRetry', () => {
  it('succeeds on second try', async () => {
    let calls = 0;
    const result = await scrollSearchResultsWithRetry({
      scrollOnce: async () => {
        calls += 1;
        if (calls === 1) return scrollResult({ moved: false });
        return scrollResult({
          moved: true,
          scrolled: true,
          method: 'container',
          beforeScrollTop: 0,
          afterScrollTop: 400,
        });
      },
      getPageSignals: async () => signals({ distanceFromBottom: 900 }),
      sleep: async () => undefined,
    });
    assert.equal(result.moved, true);
    assert.equal(result.pageExhausted, false);
    assert.equal(result.attempts, 2);
    assert.equal(calls, 2);
  });

  it('does not short-circuit on soft at-bottom — retries then exhausts', async () => {
    let calls = 0;
    const result = await scrollSearchResultsWithRetry({
      scrollOnce: async () => {
        calls += 1;
        return scrollResult({ moved: false });
      },
      getPageSignals: async () =>
        signals({ distanceFromBottom: 0, atBottom: true }),
      sleep: async () => undefined,
    });
    assert.equal(result.moved, false);
    assert.equal(result.pageExhausted, true);
    assert.equal(calls, 4);
  });

  it('short-circuits early when pagination reached', async () => {
    let calls = 0;
    const result = await scrollSearchResultsWithRetry({
      scrollOnce: async () => {
        calls += 1;
        return scrollResult({ moved: false });
      },
      getPageSignals: async () =>
        signals({
          distanceFromBottom: 50,
          paginationReached: true,
          atBottom: true,
        }),
      sleep: async () => undefined,
    });
    assert.equal(result.pageExhausted, true);
    assert.equal(result.moved, false);
    assert.equal(calls, 1);
  });

  it('exhausts retries as failure when still mid-list', async () => {
    let calls = 0;
    const result = await scrollSearchResultsWithRetry({
      scrollOnce: async () => {
        calls += 1;
        return scrollResult({ moved: false });
      },
      getPageSignals: async () => signals({ distanceFromBottom: 1200 }),
      sleep: async () => undefined,
    });
    assert.equal(result.moved, false);
    assert.equal(result.pageExhausted, false);
    assert.equal(calls, 4);
    assert.equal(result.attempts, 4);
  });
});
