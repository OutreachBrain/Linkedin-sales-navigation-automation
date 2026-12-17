import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  calculateCampaignStats,
  calculateCalibrationSampleStats,
  countQualifiedForExport,
  dedupeProspectsByCanonicalUrl,
  filterQualifiedProspectsForExport,
  getEffectiveDecision,
  isBuildTargetReachedFromStats,
  syncSessionCampaignStats,
} from './campaign-stats';
import { toStoredQualification } from './stored-qualification';
import type { Prospect, QualificationResult, Session } from './types';

function testSession(minScore = 70): Session {
  return {
    id: 's1',
    campaignName: 't',
    icpText: 'icp',
    mustHave: '',
    exclusions: '',
    calibrationRules: [],
    minScore,
    targetCount: 100,
    phase: 'running',
    status: 'running',
    startedAt: '2025-01-01T00:00:00.000Z',
    checked: 0,
    qualified: 0,
    rejected: 0,
    maybe: 0,
    countA: 0,
    countB: 0,
    yieldPct: 0,
    calibrationProcessed: 0,
    calibrationOverrides: 0,
    batchYields: [],
    currentBatchChecked: 0,
    skipNextQualityGate: false,
  };
}

function qual(decision: QualificationResult['decision'], category: 'A' | 'B' | 'C' | null = null): QualificationResult {
  return {
    decision,
    score: decision === 'qualified' ? 85 : 40,
    confidence: 0.9,
    category,
    evidence: {
      decisionMaker: null,
      industryFit: null,
      geographyFit: null,
      companySizeFit: null,
    },
    missingInformation: [],
    reason: 'test',
    rejectionReason: decision === 'rejected' ? 'no fit' : null,
  };
}

function prospect(
  id: string,
  url: string,
  first: QualificationResult,
  final?: QualificationResult,
): Prospect {
  const p: Prospect = {
    id,
    sessionId: 's1',
    name: id,
    profileUrl: url,
    qualification: final ?? first,
    firstPassQualification: toStoredQualification(first, 'search_result_only'),
    createdAt: `2025-01-01T00:00:${id.padStart(2, '0')}.000Z`,
  };
  if (final) {
    p.finalQualification = toStoredQualification(final, 'full_profile');
  }
  return p;
}

describe('campaign stats from persisted prospects', () => {
  it('1 — 20 calibration prospects → checked 20', () => {
    const list = Array.from({ length: 20 }, (_, i) =>
      prospect(
        String(i),
        `https://www.linkedin.com/sales/lead/C${i},NAME_SEARCH,X`,
        qual('qualified', 'A'),
      ),
    );
    const stats = calculateCampaignStats(list);
    assert.equal(stats.totalChecked, 20);
    assert.equal(stats.totalQualified, 20);
  });

  it('2 — add 5 Page-1 prospects → checked 25', () => {
    const cal = Array.from({ length: 20 }, (_, i) =>
      prospect(
        String(i),
        `https://www.linkedin.com/sales/lead/C${i},NAME_SEARCH,X`,
        qual('rejected'),
      ),
    );
    const page1 = Array.from({ length: 5 }, (_, i) =>
      prospect(
        String(20 + i),
        `https://www.linkedin.com/sales/lead/P1_${i},NAME_SEARCH,X`,
        qual('qualified', 'B'),
      ),
    );
    const stats = calculateCampaignStats([...cal, ...page1]);
    assert.equal(stats.totalChecked, 25);
    assert.equal(stats.totalQualified, 5);
  });

  it('3 — add 25 Page-2 prospects → checked 50', () => {
    const base = Array.from({ length: 25 }, (_, i) =>
      prospect(
        String(i),
        `https://www.linkedin.com/sales/lead/B${i},NAME_SEARCH,X`,
        qual('rejected'),
      ),
    );
    const page2 = Array.from({ length: 25 }, (_, i) =>
      prospect(
        String(25 + i),
        `https://www.linkedin.com/sales/lead/P2_${i},NAME_SEARCH,X`,
        qual('maybe'),
      ),
    );
    assert.equal(calculateCampaignStats([...base, ...page2]).totalChecked, 50);
  });

  it('4 — duplicate on Page 2 does not inflate checked', () => {
    const url = 'https://www.linkedin.com/sales/lead/DUP,NAME_SEARCH,X';
    const a = prospect('1', url, qual('qualified', 'A'));
    const b = prospect('2', `${url}?x=1`, qual('qualified', 'A'));
    assert.equal(dedupeProspectsByCanonicalUrl([a, b]).length, 1);
    assert.equal(calculateCampaignStats([a, b]).totalChecked, 1);
  });

  it('5 — needs_more_context → final qualified: qualified up, checked once', () => {
    const p = prospect(
      '1',
      'https://www.linkedin.com/sales/lead/NMC,NAME_SEARCH,X',
      qual('needs_more_context'),
      qual('qualified', 'A'),
    );
    const stats = calculateCampaignStats([p]);
    assert.equal(stats.totalChecked, 1);
    assert.equal(stats.totalQualified, 1);
    assert.equal(stats.totalNeedsReview, 0);
    assert.equal(getEffectiveDecision(p), 'qualified');
  });

  it('6 — needs_more_context → final rejected', () => {
    const p = prospect(
      '1',
      'https://www.linkedin.com/sales/lead/NMC,NAME_SEARCH,X',
      qual('needs_more_context'),
      qual('rejected'),
    );
    const stats = calculateCampaignStats([p]);
    assert.equal(stats.totalQualified, 0);
    assert.equal(stats.totalRejected, 1);
  });

  it('7 — export count matches UI qualified count', () => {
    const session = testSession(70);
    const list = [
      prospect('1', 'https://www.linkedin.com/sales/lead/A,NAME_SEARCH,X', qual('qualified', 'A')),
      prospect('2', 'https://www.linkedin.com/sales/lead/B,NAME_SEARCH,X', qual('qualified', 'C')),
      prospect('3', 'https://www.linkedin.com/sales/lead/C,NAME_SEARCH,X', qual('rejected')),
    ];
    const synced = syncSessionCampaignStats(session, list);
    assert.equal(
      countQualifiedForExport(list, session),
      synced.qualified,
    );
    assert.equal(
      filterQualifiedProspectsForExport(list, session).length,
      synced.qualified,
    );
  });

  it('8 — target reached uses same qualified total', () => {
    const stats = calculateCampaignStats([
      prospect('1', 'https://www.linkedin.com/sales/lead/A,NAME_SEARCH,X', qual('qualified', 'A')),
    ]);
    assert.equal(isBuildTargetReachedFromStats(stats, 1), true);
    assert.equal(isBuildTargetReachedFromStats(stats, 2), false);
  });

  it('9 — reload sync reproduces totals', () => {
    const session = testSession();
    const list = Array.from({ length: 30 }, (_, i) =>
      prospect(
        String(i),
        `https://www.linkedin.com/sales/lead/X${i},NAME_SEARCH,X`,
        qual(i % 2 === 0 ? 'qualified' : 'rejected', 'A'),
      ),
    );
    const a = syncSessionCampaignStats(session, list);
    const b = syncSessionCampaignStats(
      { ...session, checked: 0, qualified: 0 },
      list,
    );
    assert.deepEqual(
      {
        checked: a.checked,
        qualified: a.qualified,
        rejected: a.rejected,
      },
      {
        checked: b.checked,
        qualified: b.qualified,
        rejected: b.rejected,
      },
    );
  });

  it('calibration sample stats stay separate from campaign total', () => {
    const list = [
      ...Array.from({ length: 20 }, (_, i) =>
        prospect(
          String(i),
          `https://www.linkedin.com/sales/lead/C${i},NAME_SEARCH,X`,
          qual('qualified', 'A'),
        ),
      ),
      prospect('99', 'https://www.linkedin.com/sales/lead/EXTRA,NAME_SEARCH,X', qual('qualified', 'A')),
    ];
    assert.equal(calculateCalibrationSampleStats(list, 20).totalChecked, 20);
    assert.equal(calculateCampaignStats(list).totalChecked, 21);
  });
});
