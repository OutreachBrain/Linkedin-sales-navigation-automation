import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  advanceAfterFailedResolve,
  advanceAfterSuccessfulResolve,
  beginResolutionPhase,
  buildUnresolvedQueue,
  computeCalibrationFinalCounts,
  computeFinalYieldPct,
  computeFirstPassCounts,
  createEmptyWorkflow,
  effectiveDecision,
  buildSampleLinkedInUrlQueue,
  finishContextResolutionPhase,
  finishResolutionPhase,
  restoreWorkflowProgress,
} from './calibration-workflow';
import { toStoredQualification } from './stored-qualification';
import type { Prospect, QualificationResult } from './types';

function prospect(
  url: string,
  first: QualificationResult['decision'],
  final?: QualificationResult['decision'],
): Prospect {
  const firstResult: QualificationResult = {
    decision: first,
    score: first === 'qualified' ? 90 : first === 'maybe' ? 55 : null,
    confidence: 0.9,
    category:
      first === 'qualified' ? 'B' : first === 'maybe' ? 'C' : null,
    evidence: {
      decisionMaker: null,
      industryFit: null,
      geographyFit: null,
      companySizeFit: null,
    },
    missingInformation: [],
    reason: 'test',
    rejectionReason: first === 'rejected' ? 'test' : null,
  };
  const p: Prospect = {
    id: url,
    sessionId: 's1',
    name: url,
    profileUrl: url,
    qualification: firstResult,
    firstPassQualification: toStoredQualification(
      firstResult,
      'search_result_only',
    ),
    createdAt: '',
  };
  if (final) {
    const finalResult: QualificationResult = {
      ...firstResult,
      decision: final,
      score: final === 'qualified' ? 92 : final === 'maybe' ? 58 : 20,
      category:
        final === 'qualified' ? 'B' : final === 'maybe' ? 'C' : null,
    };
    p.finalQualification = toStoredQualification(finalResult, 'full_profile');
    p.qualification = finalResult;
  }
  return p;
}

describe('calibration first pass', () => {
  it('1 — sample with no needs_more_context has empty unresolved queue', () => {
    const list = [
      prospect('a', 'qualified'),
      prospect('b', 'rejected'),
      prospect('c', 'qualified'),
    ];
    assert.deepEqual(buildUnresolvedQueue(list), []);
    const wf = beginResolutionPhase(createEmptyWorkflow('s1'), list, null);
    assert.equal(wf.phase, 'complete');
  });

  it('2 — mixed sample builds unresolved queue only for needs_more_context', () => {
    const list = [
      prospect('a', 'qualified'),
      prospect('b', 'needs_more_context'),
      prospect('c', 'rejected'),
      prospect('d', 'needs_more_context'),
    ];
    assert.deepEqual(buildUnresolvedQueue(list), ['b', 'd']);
    const counts = computeFirstPassCounts(list);
    assert.equal(counts.qualified, 1);
    assert.equal(counts.needsMoreContext, 2);
    assert.equal(counts.rejected, 1);
  });
});

describe('calibration resolution outcomes', () => {
  const base = [
    prospect('q', 'qualified'),
    prospect('n1', 'needs_more_context'),
    prospect('n2', 'needs_more_context'),
    prospect('r', 'rejected'),
  ];

  it('3–4 — full-profile qualified updates effective decision', () => {
    const resolved = [
      ...base.slice(0, 1),
      prospect('n1', 'needs_more_context', 'qualified'),
      ...base.slice(2),
    ];
    assert.equal(effectiveDecision(resolved[1]!), 'qualified');
    const counts = computeCalibrationFinalCounts(resolved);
    assert.equal(counts.qualified, 2);
  });

  it('5 — full-profile rejected', () => {
    const resolved = [
      prospect('n1', 'needs_more_context', 'rejected'),
    ];
    assert.equal(effectiveDecision(resolved[0]!), 'rejected');
    assert.equal(
      computeCalibrationFinalCounts(resolved).rejected,
      1,
    );
  });

  it('6 — full-profile maybe', () => {
    const resolved = [
      prospect('n1', 'needs_more_context', 'maybe'),
    ];
    assert.equal(effectiveDecision(resolved[0]!), 'maybe');
    assert.equal(computeCalibrationFinalCounts(resolved).maybe, 1);
  });

  it('7 — parse failure advances queue without aborting', () => {
    let wf = beginResolutionPhase(createEmptyWorkflow('s1'), base, null);
    assert.equal(wf.unresolvedQueue.length, 2);
    wf = advanceAfterFailedResolve(wf, 'n1');
    assert.equal(wf.resolveCursor, 1);
    assert.deepEqual(wf.failedProfileUrls, ['n1']);
    wf = advanceAfterSuccessfulResolve(wf);
    assert.equal(wf.resolveCursor, 2);
  });
});

describe('final yield and restore', () => {
  it('8 — workflow restore preserves queue cursor', () => {
    const wf = restoreWorkflowProgress(
      {
        ...createEmptyWorkflow('s1'),
        sampleProfileUrls: ['a', 'b'],
        unresolvedQueue: ['b'],
        resolveCursor: 1,
        phase: 'resolving',
      },
      20,
    );
    assert.equal(wf.resolveCursor, 1);
    assert.equal(wf.unresolvedQueue.length, 1);
  });

  it('9 — final yield uses qualified / checked only', () => {
    const list = [
      prospect('a', 'qualified'),
      prospect('b', 'needs_more_context', 'qualified'),
      prospect('c', 'needs_more_context', 'rejected'),
      prospect('d', 'rejected'),
      prospect('e', 'needs_more_context', 'maybe'),
    ];
    const counts = computeCalibrationFinalCounts(list);
    assert.equal(counts.checked, 5);
    assert.equal(counts.qualified, 2);
    assert.equal(counts.maybe, 1);
    assert.equal(counts.rejected, 2);
    assert.equal(computeFinalYieldPct(counts), 40);

    const wf = finishResolutionPhase(createEmptyWorkflow('s1'), list);
    assert.equal(wf.finalYieldPct, 40);
  });

  it('10 — qualified without linkedinUrl enters sample LinkedIn queue', () => {
    const session = {
      minScore: 0,
    } as import('./types').Session;
    const list = [
      {
        ...prospect('a', 'qualified'),
        linkedinUrl: 'https://www.linkedin.com/in/has-url/',
        linkedinUrlStatus: 'resolved' as const,
      },
      prospect('b', 'qualified'),
      prospect('c', 'needs_more_context', 'qualified'),
    ];
    const queue = buildSampleLinkedInUrlQueue(list, session);
    assert.deepEqual(queue.sort(), ['b', 'c'].sort());
    const wf = finishContextResolutionPhase(createEmptyWorkflow('s1'), list, session);
    assert.equal(wf.phase, 'resolving_linkedin_urls');
    assert.equal(wf.sampleLinkedInUrlQueue.length, 2);
  });
});
