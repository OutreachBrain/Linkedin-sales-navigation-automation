import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { applyHarvestScan, createEmptyWorkflow } from '../calibration-workflow';
import { normalizeCanonicalProfileUrl } from './canonical-profile-url';
import type { BuildPageSignals } from './pagination';
import {
  emptyHarvestFields,
  markScrollAttemptFailed,
  mergeScannedProspects,
  planHarvestStep,
  recordPostScrollScan,
  shouldCompleteHarvest,
} from './harvest-prospects';
import type { ProspectSnippet } from '../types';

function snippet(url: string, name = 'Person'): ProspectSnippet {
  return { name, profileUrl: url };
}

function atBottomSignals(): BuildPageSignals {
  return {
    paginationExists: false,
    paginationVisible: false,
    paginationReached: false,
    scrollNearBottom: true,
    scrollMetrics: {
      scrollContainer: 'div',
      scrollTop: 1000,
      clientHeight: 800,
      scrollHeight: 1800,
      distanceFromBottom: 0,
      atBottom: true,
    },
  };
}

describe('harvest prospect collection', () => {
  it('1 — 20 cards already available → no scroll after first scan', () => {
    let wf = createEmptyWorkflow('s1');
    const batch = Array.from({ length: 20 }, (_, i) =>
      snippet(`https://www.linkedin.com/sales/lead/ID${i},NAME_SEARCH,X`),
    );
    wf = applyHarvestScan(wf, batch);
    assert.equal(wf.harvestedProspects.length, 20);
    assert.equal(wf.phase, 'first_pass');
    assert.equal(wf.harvestStatus, 'target_reached');
    assert.equal(planHarvestStep(wf), 'complete');
  });

  it('2 — 8 initially → scroll until 20 unique', () => {
    let wf = { ...createEmptyWorkflow('s1'), ...emptyHarvestFields(20) };
    const first = Array.from({ length: 8 }, (_, i) =>
      snippet(`https://www.linkedin.com/sales/lead/A${i},NAME_SEARCH,X`),
    );
    wf = mergeScannedProspects(wf, first);
    assert.equal(planHarvestStep(wf), 'scroll');
    assert.equal(wf.harvestedProspects.length, 8);

    const second = [
      ...first,
      ...Array.from({ length: 8 }, (_, i) =>
        snippet(`https://www.linkedin.com/sales/lead/B${i},NAME_SEARCH,X`),
      ),
    ];
    wf = mergeScannedProspects(wf, second);
    assert.equal(wf.harvestedProspects.length, 16);
    assert.equal(planHarvestStep(wf), 'scroll');

    const third = [
      ...Array.from({ length: 4 }, (_, i) =>
        snippet(`https://www.linkedin.com/sales/lead/B${i},NAME_SEARCH,X`),
      ),
      ...Array.from({ length: 4 }, (_, i) =>
        snippet(`https://www.linkedin.com/sales/lead/C${i},NAME_SEARCH,X`),
      ),
    ];
    wf = applyHarvestScan(wf, third);
    assert.equal(wf.harvestedProspects.length, 20);
    assert.equal(wf.phase, 'first_pass');
  });

  it('3 — duplicate cards while scrolling → unique count only', () => {
    let wf = createEmptyWorkflow('s1');
    const a = snippet('https://www.linkedin.com/sales/lead/DUP,NAME_SEARCH,X');
    wf = mergeScannedProspects(wf, [a, a, a]);
    assert.equal(wf.harvestedProspects.length, 1);
    wf = mergeScannedProspects(wf, [a]);
    assert.equal(wf.harvestedProspects.length, 1);
    assert.equal(wf.consecutiveNoGrowthAfterScroll, 0);
  });

  it('4 — virtualization removes DOM rows → stored harvest unchanged', () => {
    let wf = createEmptyWorkflow('s1');
    const ids = ['V1', 'V2', 'V3'];
    wf = mergeScannedProspects(
      wf,
      ids.map((id) =>
        snippet(`https://www.linkedin.com/sales/lead/${id},NAME_SEARCH,X`),
      ),
    );
    assert.equal(wf.harvestedProspects.length, 3);
    wf = mergeScannedProspects(wf, []);
    assert.equal(wf.harvestedProspects.length, 3);
    wf = mergeScannedProspects(
      wf,
      [snippet('https://www.linkedin.com/sales/lead/V4,NAME_SEARCH,X')],
    );
    assert.equal(wf.harvestedProspects.length, 4);
  });

  it('5 — stable at bottom + no growth → page exhausted', () => {
    let wf = createEmptyWorkflow('s1');
    wf = mergeScannedProspects(
      wf,
      [snippet('https://www.linkedin.com/sales/lead/ONLY,NAME_SEARCH,X')],
    );
    const bottom = {
      actuallyAtBottom: true,
      scrollHeight: 2000,
      distanceFromBottom: 0,
    };
    wf = { ...wf, pendingPostScrollScan: true, lastScrollHeight: 2000 };
    wf = recordPostScrollScan(wf, 0, bottom);
    assert.equal(wf.consecutiveNoGrowthAfterScroll, 1);
    wf = { ...wf, pendingPostScrollScan: true };
    wf = applyHarvestScan(wf, [], atBottomSignals());
    assert.equal(wf.consecutiveNoGrowthAfterScroll, 2);
    wf = { ...wf, pendingPostScrollScan: true };
    wf = applyHarvestScan(wf, [], atBottomSignals());
    assert.equal(wf.pageExhausted, true);
    assert.equal(wf.phase, 'first_pass');
    assert.equal(wf.harvestedProspects.length, 1);
  });

  it('6 — pause/stop interrupts auto-scrolling', () => {
    const wf = mergeScannedProspects(createEmptyWorkflow('s1'), [
      snippet('https://www.linkedin.com/sales/lead/X,NAME_SEARCH,X'),
    ]);
    assert.equal(planHarvestStep(wf, { stopRequested: true }), 'wait');
    assert.equal(planHarvestStep(wf, { stopRequested: false }), 'scroll');
  });

  it('7 — query-string URL variations dedupe', () => {
    const base = 'https://www.linkedin.com/sales/lead/ABC,NAME_SEARCH,X';
    const withQuery = `${base}?_ntb=foo&sessionId=bar`;
    assert.equal(
      normalizeCanonicalProfileUrl(withQuery),
      normalizeCanonicalProfileUrl(base),
    );
    let wf = createEmptyWorkflow('s1');
    wf = mergeScannedProspects(wf, [
      snippet(withQuery, 'A'),
      snippet(base, 'B'),
    ]);
    assert.equal(wf.harvestedProspects.length, 1);
    assert.equal(wf.harvestedProspects[0]!.name, 'A');
  });

  it('8 — four prospects without scroll does not complete sample', () => {
    let wf = createEmptyWorkflow('s1');
    const four = Array.from({ length: 4 }, (_, i) =>
      snippet(`https://www.linkedin.com/sales/lead/P${i},NAME_SEARCH,X`),
    );
    wf = applyHarvestScan(wf, four);
    assert.equal(wf.harvestedProspects.length, 4);
    assert.equal(wf.phase, 'harvesting');
    assert.equal(shouldCompleteHarvest(wf), false);
  });

  it('9 — scroll failed blocks completion and qualification', () => {
    let wf = mergeScannedProspects(createEmptyWorkflow('s1'), [
      snippet('https://www.linkedin.com/sales/lead/Z,NAME_SEARCH,X'),
    ]);
    wf = markScrollAttemptFailed(wf);
    assert.equal(wf.harvestStatus, 'scroll_failed');
    assert.equal(shouldCompleteHarvest(wf), false);
    assert.equal(planHarvestStep(wf), 'wait');
  });
});

describe('recordPostScrollScan', () => {
  it('resets counter when new prospects appear after scroll', () => {
    let wf = createEmptyWorkflow('s1');
    const sig = {
      actuallyAtBottom: false,
      scrollHeight: 3000,
      distanceFromBottom: 2000,
    };
    wf = recordPostScrollScan(wf, 0, sig);
    assert.equal(wf.consecutiveNoGrowthAfterScroll, 1);
    wf = recordPostScrollScan(wf, 2, sig);
    assert.equal(wf.consecutiveNoGrowthAfterScroll, 0);
  });
});
