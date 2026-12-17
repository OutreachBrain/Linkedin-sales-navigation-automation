import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseHTML } from 'linkedom';
import { prospectsToCsv } from './csv-export';
import {
  advanceLinkedInUrlWorkflow,
  applyLinkedInUrlCapture,
  buildLinkedInUrlResolutionQueue,
  needsLinkedInUrlResolution,
} from './linkedin-url-resolution';
import { normalizeLinkedInMemberUrl } from './sales-nav/linkedin-member-url';
import {
  extractLinkedInUrlFromCopyMenuItem,
  extractLinkedInUrlFromOpenMenu,
} from './sales-nav/linkedin-url-menu';
import { effectiveQualificationResult } from './stored-qualification';
import type { Prospect, QualificationResult, Session } from './types';

function qual(decision: QualificationResult['decision']): QualificationResult {
  return {
    decision,
    score: decision === 'qualified' ? 85 : 20,
    confidence: 0.9,
    category: decision === 'qualified' ? 'B' : null,
    evidence: {
      decisionMaker: null,
      industryFit: null,
      geographyFit: null,
      companySizeFit: null,
    },
    missingInformation: [],
    reason: 'test',
    rejectionReason: decision === 'rejected' ? 'no' : null,
  };
}

function prospect(partial: Partial<Prospect> & Pick<Prospect, 'profileUrl'>): Prospect {
  const q = partial.qualification ?? qual('qualified');
  const profileUrl = partial.profileUrl;
  return {
    ...partial,
    id: partial.id ?? crypto.randomUUID(),
    sessionId: partial.sessionId ?? 's1',
    name: partial.name ?? 'Test User',
    profileUrl,
    salesNavigatorUrl: partial.salesNavigatorUrl ?? profileUrl,
    linkedinUrl: partial.linkedinUrl ?? null,
    linkedinUrlStatus: partial.linkedinUrlStatus ?? 'not_attempted',
    qualification: q,
    createdAt: partial.createdAt ?? new Date().toISOString(),
  };
}

const session: Session = {
  id: 's1',
  campaignName: 'Test',
  icpText: 'icp',
  mustHave: '',
  exclusions: '',
  calibrationRules: [],
  minScore: 70,
  targetCount: 20,
  phase: 'completed',
  status: 'completed',
  startedAt: new Date().toISOString(),
  checked: 1,
  qualified: 1,
  rejected: 0,
  maybe: 0,
  countA: 0,
  countB: 1,
  yieldPct: 100,
  calibrationProcessed: 0,
  calibrationOverrides: 0,
  batchYields: [],
  currentBatchChecked: 0,
  skipNextQualityGate: false,
};

describe('LinkedIn URL extraction', () => {
  it('1 — View LinkedIn profile has /in/ href → resolved', () => {
    const { document } = parseHTML(`
      <div role="menu">
        <div role="menuitem">
          <a href="https://www.linkedin.com/in/jane-doe/?trk=abc">View LinkedIn profile</a>
        </div>
      </div>
    `);
    const url = extractLinkedInUrlFromOpenMenu(document);
    assert.equal(url, 'https://www.linkedin.com/in/jane-doe/');
  });

  it('2 — URL has query params → normalized', () => {
    assert.equal(
      normalizeLinkedInMemberUrl(
        'https://www.linkedin.com/in/person-name/?trk=abc#fragment',
      ),
      'https://www.linkedin.com/in/person-name/',
    );
  });

  it('3 — menu opens but view link unavailable → copy fallback attributes', () => {
    const { document } = parseHTML(`
      <div role="menu">
        <div role="menuitem">Add note</div>
        <div role="menuitem" data-clipboard-text="https://www.linkedin.com/in/copy-me/">
          Copy LinkedIn.com URL
        </div>
      </div>
    `);
    assert.equal(extractLinkedInUrlFromOpenMenu(document), null);
    assert.equal(
      extractLinkedInUrlFromCopyMenuItem(document),
      'https://www.linkedin.com/in/copy-me/',
    );
  });

  it('4 — already resolved prospect → not in resolution queue', () => {
    const p = prospect({
      profileUrl: 'https://www.linkedin.com/sales/lead/AAA',
      linkedinUrl: 'https://www.linkedin.com/in/already/',
      linkedinUrlStatus: 'resolved',
    });
    assert.equal(needsLinkedInUrlResolution(p), false);
    assert.deepEqual(buildLinkedInUrlResolutionQueue([p], session), []);
  });

  it('5 — rejected prospect → no URL-resolution visit', () => {
    const p = prospect({
      profileUrl: 'https://www.linkedin.com/sales/lead/REJ',
      qualification: qual('rejected'),
    });
    assert.deepEqual(buildLinkedInUrlResolutionQueue([p], session), []);
  });

  it('6 — unresolved profile → queue continues after advance', () => {
    const initial = {
      sessionId: 's1',
      phase: 'resolving' as const,
      queue: [
        'https://www.linkedin.com/sales/lead/A',
        'https://www.linkedin.com/sales/lead/B',
      ],
      cursor: 0,
      searchUrl: null,
      inspectingProfileUrl: null,
      inspectingName: null,
    };
    const afterOne = advanceLinkedInUrlWorkflow(initial);
    assert.equal(afterOne.cursor, 1);
    assert.equal(afterOne.phase, 'resolving');
    const afterTwo = advanceLinkedInUrlWorkflow(afterOne);
    assert.equal(afterTwo.phase, 'complete');
  });

  it('7 — CSV contains normal LinkedIn URL + Sales Navigator URL', () => {
    const p = prospect({
      profileUrl: 'https://www.linkedin.com/sales/lead/EXPORT',
      linkedinUrl: 'https://www.linkedin.com/in/export-user/',
      linkedinUrlStatus: 'resolved',
    });
    const csv = prospectsToCsv([p]);
    assert.match(csv, /LinkedIn URL/);
    assert.match(csv, /Sales Navigator URL/);
    assert.match(csv, /https:\/\/www\.linkedin\.com\/in\/export-user\//);
    assert.match(csv, /https:\/\/www\.linkedin\.com\/sales\/lead\/EXPORT/);
    assert.match(csv, /Profile URL/);
    assert.equal(effectiveQualificationResult(p).decision, 'qualified');
    const captured = applyLinkedInUrlCapture(p, null, 'unresolved');
    assert.equal(captured.linkedinUrlStatus, 'unresolved');
  });
});
