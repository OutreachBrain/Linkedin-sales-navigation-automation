import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  enforceSearchCardEvidenceRules,
  requiresIndustryServiceEvidence,
} from './search-card-guard.js';
import { JULIA_SEARCH_CARD_ONLY } from './julia-chimisova.fixture.js';
import type { ProspectSnippet, QualificationResult } from './schemas.js';

const STAFFING_ICP =
  'Founders or CEOs of US recruitment/staffing agencies with 2–50 employees. Excludes recruitment employees who do not own or lead the company.';
const STAFFING_MUST =
  'Must be Founder, Co-Founder, Owner, CEO, President or equivalent senior company leader. Company must provide recruitment, staffing, executive search, GTM search, or technical search services to clients.';

function prospect(overrides: Partial<ProspectSnippet> = {}): ProspectSnippet {
  return {
    name: 'Test User',
    profileUrl: 'https://www.linkedin.com/sales/lead/test',
    ...overrides,
  };
}

function baseResult(
  overrides: Partial<QualificationResult> = {},
): QualificationResult {
  return {
    decision: 'qualified',
    score: 82,
    confidence: 0.88,
    category: 'B',
    evidence: {
      decisionMaker: true,
      industryFit: true,
      geographyFit: true,
      companySizeFit: null,
    },
    missingInformation: [],
    reason: 'Test reason',
    rejectionReason: null,
    ...overrides,
  };
}

describe('requiresIndustryServiceEvidence', () => {
  it('detects staffing/recruiting ICP', () => {
    assert.equal(
      requiresIndustryServiceEvidence(STAFFING_ICP, STAFFING_MUST),
      true,
    );
  });
});

describe('enforceSearchCardEvidenceRules', () => {
  it('Founder + explicit recruiting headline → qualified', () => {
    const result = baseResult({
      reason: 'Founder with headline stating executive recruiting firm.',
    });
    const out = enforceSearchCardEvidenceRules(result, {
      icp: STAFFING_ICP,
      mustHave: STAFFING_MUST,
      prospect: prospect({
        title: 'Founder & CEO',
        headline: 'Founder · Executive search & recruiting agency',
        company: 'Apex Search',
      }),
    });
    assert.equal(out.decision, 'qualified');
  });

  it('President + unknown company activity → needs_more_context', () => {
    const result = baseResult({
      decision: 'needs_more_context',
      score: null,
      category: null,
      reason: 'President title; company service model unknown.',
      evidence: {
        decisionMaker: true,
        industryFit: null,
        geographyFit: true,
        companySizeFit: null,
      },
    });
    const out = enforceSearchCardEvidenceRules(result, {
      icp: STAFFING_ICP,
      mustHave: STAFFING_MUST,
      prospect: prospect({
        title: 'President',
        company: 'C&C Executive Resources',
        headline: 'President @ C&C Executive Resources',
      }),
    });
    assert.equal(out.decision, 'needs_more_context');
  });

  it('Managing Partner of executive search firm → qualified', () => {
    const result = baseResult({
      reason: 'Managing Partner at executive search firm.',
      evidence: {
        decisionMaker: true,
        industryFit: true,
        geographyFit: true,
        companySizeFit: null,
      },
    });
    const out = enforceSearchCardEvidenceRules(result, {
      icp: STAFFING_ICP,
      mustHave: STAFFING_MUST,
      prospect: prospect({
        title: 'Managing Partner',
        headline: 'Managing Partner · Executive search',
        company: 'Summit Search Partners',
      }),
    });
    assert.equal(out.decision, 'qualified');
  });

  it('Senior Executive Search Consultant @ recruiting company → rejected', () => {
    const result = baseResult({
      decision: 'needs_more_context',
      score: null,
      category: null,
      reason: 'Industry not fully confirmed.',
      evidence: {
        decisionMaker: null,
        industryFit: null,
        geographyFit: true,
        companySizeFit: null,
      },
    });
    const out = enforceSearchCardEvidenceRules(result, {
      icp: STAFFING_ICP,
      mustHave: STAFFING_MUST,
      prospect: prospect({
        name: 'Ben Bachman',
        title: 'Senior Executive Search Consultant- Headhunter',
        headline:
          'Senior Executive Search Consultant- Headhunter · Senior Executive Search Consultant- Headhunter @ Professions, Inc.',
        company: 'Professions, Inc.',
        location: 'Florence, Kentucky, United States',
      }),
    });
    assert.equal(out.decision, 'rejected');
    assert.match(out.reason, /employee role/i);
  });

  it('Senior Recruiter → rejected', () => {
    const out = enforceSearchCardEvidenceRules(
      baseResult({ decision: 'needs_more_context', score: null, category: null }),
      {
        icp: STAFFING_ICP,
        mustHave: STAFFING_MUST,
        prospect: prospect({
          title: 'Senior Recruiter',
          company: 'Staffing Co',
        }),
      },
    );
    assert.equal(out.decision, 'rejected');
  });

  it('Talent Acquisition Manager → rejected', () => {
    const out = enforceSearchCardEvidenceRules(
      baseResult({ decision: 'needs_more_context', score: null, category: null }),
      {
        icp: STAFFING_ICP,
        mustHave: STAFFING_MUST,
        prospect: prospect({
          title: 'Talent Acquisition Manager',
          company: 'Enterprise Inc',
        }),
      },
    );
    assert.equal(out.decision, 'rejected');
  });

  it('Founder + unknown company/service → needs_more_context', () => {
    const result = baseResult({
      reason: 'Founder title fits but industry not visible.',
      evidence: {
        decisionMaker: true,
        industryFit: null,
        geographyFit: true,
        companySizeFit: null,
      },
    });
    const out = enforceSearchCardEvidenceRules(result, {
      icp: STAFFING_ICP,
      mustHave: STAFFING_MUST,
      prospect: prospect({
        title: 'Founder',
        company: 'Unknown LLC',
      }),
    });
    assert.equal(out.decision, 'needs_more_context');
  });

  it('Company name Talent but no recruiting evidence → needs_more_context', () => {
    const result = baseResult({
      reason: 'CEO at Acme Talent Resources; name suggests staffing but no proof.',
      evidence: {
        decisionMaker: true,
        industryFit: null,
        geographyFit: true,
        companySizeFit: null,
      },
    });
    const out = enforceSearchCardEvidenceRules(result, {
      icp: STAFFING_ICP,
      mustHave: STAFFING_MUST,
      prospect: prospect({
        title: 'CEO',
        company: 'Acme Talent Resources',
      }),
    });
    assert.equal(out.decision, 'needs_more_context');
  });

  it('Nick CEO-style: qualified with unconfirmed industryFit → needs_more_context', () => {
    const result = baseResult({
      reason:
        'Founder & President; industry fit not confirmed from available fields.',
      evidence: {
        decisionMaker: true,
        industryFit: null,
        geographyFit: true,
        companySizeFit: null,
      },
    });
    const out = enforceSearchCardEvidenceRules(result, {
      icp: STAFFING_ICP,
      mustHave: STAFFING_MUST,
      prospect: prospect({
        title: 'Founder & President',
        company: 'C&C Executive Resources',
      }),
    });
    assert.equal(out.decision, 'needs_more_context');
  });

  it('Julia search-card: missing service reason does not cite company size', () => {
    const result = baseResult({
      decision: 'needs_more_context',
      score: null,
      category: null,
      evidence: {
        decisionMaker: true,
        industryFit: null,
        geographyFit: true,
        companySizeFit: null,
      },
      missingInformation: ['Company size unknown', 'Service type unclear'],
      reason:
        'Founder at Lavendo but company size is necessary to qualify.',
    });
    const out = enforceSearchCardEvidenceRules(result, {
      icp: STAFFING_ICP,
      mustHave: STAFFING_MUST,
      prospect: JULIA_SEARCH_CARD_ONLY,
    });
    assert.equal(out.decision, 'needs_more_context');
    assert.doesNotMatch(out.reason, /company size|necessary to qualify/i);
    assert.match(out.reason, /Founder status is confirmed/i);
    assert.match(out.reason, /Lavendo/i);
    assert.match(out.reason, /recruitment|staffing|executive search|talent placement/i);
    assert.ok(!out.missingInformation.some((m) => /company size/i.test(m)));
  });

  it('maps needs_enrichment to needs_more_context', () => {
    const result = baseResult({
      decision: 'needs_enrichment',
      score: null,
      category: null,
      evidence: {
        decisionMaker: true,
        industryFit: null,
        geographyFit: null,
        companySizeFit: null,
      },
    });
    const out = enforceSearchCardEvidenceRules(result, {
      icp: STAFFING_ICP,
      mustHave: STAFFING_MUST,
      prospect: prospect({ title: 'CEO', company: 'Unknown Co' }),
    });
    assert.equal(out.decision, 'needs_more_context');
  });
});
