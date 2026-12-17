import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { hasExplicitRecruitingServiceEvidence } from './industry-evidence.js';
import { JULIA_CHIMISOVA_PROSPECT } from './julia-chimisova.fixture.js';
import { enforceSearchCardEvidenceRules } from './search-card-guard.js';
import type { ProspectSnippet, QualificationResult } from './schemas.js';

const STAFFING_ICP =
  'Founders or CEOs of US recruitment/staffing agencies with 2–50 employees.';
const STAFFING_MUST =
  'Company must provide recruitment, staffing, executive search, GTM search, or technical search services to clients.';

export const NICK_CEO_PROSPECT: ProspectSnippet = {
  name: 'Nick Ceo',
  headline:
    'Founder & President · Founder & President @ C&C Executive Resources',
  title: 'Founder & President',
  company: 'C&C Executive Resources',
  location: 'Greater Cleveland',
  profileUrl: 'https://www.linkedin.com/sales/lead/nick-ceo',
};

describe('hasExplicitRecruitingServiceEvidence', () => {
  it('Nick Ceo search-card payload has no explicit service evidence', () => {
    assert.equal(
      hasExplicitRecruitingServiceEvidence(
        NICK_CEO_PROSPECT,
        STAFFING_ICP,
        STAFFING_MUST,
      ),
      false,
    );
  });

  it('Julia Chimisova headline confirms technical/GTM search services', () => {
    assert.equal(
      hasExplicitRecruitingServiceEvidence(
        JULIA_CHIMISOVA_PROSPECT,
        STAFFING_ICP,
        STAFFING_MUST,
      ),
      true,
    );
  });

  it('detects explicit services in about (full-profile style fields)', () => {
    assert.equal(
      hasExplicitRecruitingServiceEvidence(
        {
          ...NICK_CEO_PROSPECT,
          about:
            'C&C Executive Resources is an executive search and recruitment firm serving clients nationwide.',
        },
        STAFFING_ICP,
        STAFFING_MUST,
      ),
      true,
    );
  });
});

describe('Nick Ceo regression', () => {
  const modelQualified: QualificationResult = {
    decision: 'qualified',
    score: 95,
    confidence: 0.96,
    category: 'A',
    evidence: {
      decisionMaker: true,
      industryFit: true,
      geographyFit: true,
      companySizeFit: null,
    },
    missingInformation: [],
    reason:
      'Founder & President of C&C Executive Resources, a recruitment company.',
    rejectionReason: null,
  };

  it('search_card: invalid qualified inference → needs_more_context', () => {
    const out = enforceSearchCardEvidenceRules(modelQualified, {
      icp: STAFFING_ICP,
      mustHave: STAFFING_MUST,
      prospect: NICK_CEO_PROSPECT,
    });
    assert.equal(out.decision, 'needs_more_context');
    assert.equal(out.score, null);
    assert.equal(out.evidence.industryFit, null);
  });

  it('with explicit about confirming executive search → qualified preserved', () => {
    const prospect: ProspectSnippet = {
      ...NICK_CEO_PROSPECT,
      about:
        'We provide executive search and recruitment services for professional placements.',
    };
    const out = enforceSearchCardEvidenceRules(modelQualified, {
      icp: STAFFING_ICP,
      mustHave: STAFFING_MUST,
      prospect,
    });
    assert.equal(out.decision, 'qualified');
    assert.equal(out.score, 95);
  });
});
