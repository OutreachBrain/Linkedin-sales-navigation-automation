import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { applyHarvestScan, createEmptyWorkflow } from '../calibration-workflow';
import type { BuildPageSignals } from './pagination';
import {
  advanceHarvestCycleCounters,
  evaluateStablePageExhaustion,
  HARVEST_STABLE_CYCLES_REQUIRED,
} from './harvest-page-exhaustion';
import { emptyHarvestFields } from './harvest-prospects';
import type { ProspectSnippet } from '../types';

function snippet(id: string): ProspectSnippet {
  return {
    name: `Person ${id}`,
    profileUrl: `https://www.linkedin.com/sales/lead/${id},NAME_SEARCH,X`,
  };
}

function signals(partial: Partial<BuildPageSignals> = {}): BuildPageSignals {
  return {
    paginationExists: false,
    paginationVisible: false,
    paginationReached: false,
    scrollNearBottom: false,
    scrollMetrics: {
      scrollContainer: 'div#results',
      scrollTop: 100,
      clientHeight: 800,
      scrollHeight: 4000,
      distanceFromBottom: 3100,
      atBottom: false,
    },
    ...partial,
  };
}

function atBottomSignals(scrollHeight = 4000): BuildPageSignals {
  return signals({
    scrollNearBottom: true,
    scrollMetrics: {
      scrollContainer: 'div#results',
      scrollTop: 3200,
      clientHeight: 800,
      scrollHeight,
      distanceFromBottom: 0,
      atBottom: true,
    },
  });
}

describe('page exhaustion — stable at bottom only', () => {
  it('no-growth alone does not exhaust when not at bottom', () => {
    let wf = createEmptyWorkflow('s1');
    wf = {
      ...mergeInitial(wf, 12),
      pendingPostScrollScan: true,
    };
    for (let i = 0; i < HARVEST_STABLE_CYCLES_REQUIRED + 1; i++) {
      wf = applyHarvestScan(wf, [], signals());
      wf = { ...wf, pendingPostScrollScan: true };
    }
    assert.equal(wf.pageExhausted, false);
    assert.equal(wf.phase, 'harvesting');
    assert.equal(wf.harvestedProspects.length, 12);
  });

  it('~12 initial + lazy load reaches calibration target 20', () => {
    let wf = createEmptyWorkflow('s1');
    const first = Array.from({ length: 12 }, (_, i) => snippet(`A${i}`));
    wf = applyHarvestScan(wf, first, signals());

    const batch2 = [
      ...first,
      ...Array.from({ length: 8 }, (_, i) => snippet(`B${i}`)),
    ];
    wf = { ...wf, pendingPostScrollScan: true };
    wf = applyHarvestScan(wf, batch2, signals());

    assert.equal(wf.harvestedProspects.length, 20);
    assert.equal(wf.phase, 'first_pass');
    assert.equal(wf.pageExhausted, false);
  });

  it('stable at bottom with no growth exhausts after required cycles', () => {
    let counters = {
      consecutiveNoGrowthAfterScroll: 0,
      consecutiveNoScrollGrowthAfterScroll: 0,
      lastScrollHeight: 5000,
      pageExhausted: false,
    };
    const bottom = {
      actuallyAtBottom: true,
      scrollHeight: 5000,
      distanceFromBottom: 0,
    };
    for (let i = 0; i < HARVEST_STABLE_CYCLES_REQUIRED; i++) {
      counters = advanceHarvestCycleCounters(counters, 0, bottom);
    }
    assert.equal(counters.pageExhausted, true);
    assert.equal(
      evaluateStablePageExhaustion(
        counters.consecutiveNoGrowthAfterScroll,
        counters.consecutiveNoScrollGrowthAfterScroll,
        true,
      ),
      true,
    );
  });
});

function mergeInitial(
  wf: ReturnType<typeof createEmptyWorkflow>,
  count: number,
) {
  const batch = Array.from({ length: count }, (_, i) => snippet(`I${i}`));
  return applyHarvestScan({ ...wf, ...emptyHarvestFields(20) }, batch, signals());
}
