import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { enforceFullProfileEvidenceRules } from './full-profile-guard.js';
import { JULIA_CHIMISOVA_PROSPECT } from './julia-chimisova.fixture.js';
import { hasExplicitRecruitingServiceEvidence } from './industry-evidence.js';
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
    qualifyingCompany: null,
    qualifyingRole: null,
    serviceEvidence: null,
    ...overrides,
  };
}

const B2B_SOFTWARE_ICP =
  'Founders or CEOs of US B2B software / SaaS companies selling to business customers.';
const B2B_SOFTWARE_MUST =
  'Must operate a B2B software platform or SaaS product (not services-only or staffing).';

const BADGER_ABOUT =
  'Badger Maps is the mobile-first field sales platform used by field sales teams at Fortune 500 enterprises.';

describe('Badger Maps full-profile regression', () => {
  it('needs_more_context on B2B platform cannot stand when About proves software platform', () => {
    const modelNeedsContext: QualificationResult = {
      decision: 'needs_more_context',
      score: null,
      confidence: 0.75,
      category: null,
      evidence: {
        decisionMaker: true,
        industryFit: null,
        geographyFit: true,
        companySizeFit: null,
      },
      missingInformation: [
        'Whether the company operates a B2B software platform',
      ],
      reason:
        'Founder & CEO at Badger Maps but unclear if the company is a B2B software platform.',
      rejectionReason: null,
    };
    const out = enforceFullProfileEvidenceRules(modelNeedsContext, {
      icp: B2B_SOFTWARE_ICP,
      mustHave: B2B_SOFTWARE_MUST,
      prospect: prospect({
        title: 'Founder & CEO',
        company: 'Badger Maps',
        about: BADGER_ABOUT,
        latestExperience: {
          title: 'Founder & CEO',
          company: 'Badger Maps',
          date: 'Jan 2012–Present',
          description: null,
        },
      }),
    });
    assert.notEqual(out.decision, 'needs_more_context');
    assert.equal(out.decision, 'qualified');
    assert.equal(out.evidence.industryFit, true);
  });
});

describe('Julia Chimisova full-profile regression', () => {
  it('headline counts as explicit search/recruiting service evidence', () => {
    assert.equal(
      hasExplicitRecruitingServiceEvidence(
        JULIA_CHIMISOVA_PROSPECT,
        STAFFING_ICP,
        STAFFING_MUST,
      ),
      true,
    );
  });

  it('needs_more_context from model → qualified with high score', () => {
    const modelNeedsContext: QualificationResult = {
      decision: 'needs_more_context',
      score: null,
      confidence: 0.7,
      category: null,
      evidence: {
        decisionMaker: true,
        industryFit: null,
        geographyFit: true,
        companySizeFit: null,
      },
      missingInformation: ['Company size not confirmed'],
      reason: 'Founder at Lavendo but company service type unclear.',
      rejectionReason: null,
    };
    const out = enforceFullProfileEvidenceRules(modelNeedsContext, {
      icp: STAFFING_ICP,
      mustHave: STAFFING_MUST,
      prospect: JULIA_CHIMISOVA_PROSPECT,
    });
    assert.equal(out.decision, 'qualified');
    assert.ok(out.score != null && out.score >= 85 && out.score <= 100);
    assert.match(out.reason, /Lavendo/i);
    assert.ok(out.qualifyingCompany === 'Lavendo' || /Lavendo/i.test(out.reason));
  });
});

describe('enforceFullProfileEvidenceRules', () => {
  it('1 — Founder of confirmed recruiting agency → qualified', () => {
    const out = enforceFullProfileEvidenceRules(
      baseResult({
        score: 92,
        reason: 'Founder of a B2B executive-search firm.',
      }),
      {
        icp: STAFFING_ICP,
        mustHave: STAFFING_MUST,
        prospect: prospect({
          title: 'Founder & CEO',
          company: 'Summit Executive Search',
          about:
            'We are a boutique executive search and recruiting firm serving B2B clients.',
          industry: 'Staffing and Recruiting',
        }),
      },
    );
    assert.equal(out.decision, 'qualified');
    assert.ok(out.score != null && out.score >= 85);
  });

  it('2 — Founder of unrelated company → rejected', () => {
    const out = enforceFullProfileEvidenceRules(
      baseResult({
        decision: 'rejected',
        score: 15,
        category: null,
        evidence: {
          decisionMaker: true,
          industryFit: false,
          geographyFit: true,
          companySizeFit: null,
        },
        reason: 'Founder of a SaaS analytics company, not a staffing agency.',
        rejectionReason: 'Wrong industry',
      }),
      {
        icp: STAFFING_ICP,
        mustHave: STAFFING_MUST,
        prospect: prospect({
          title: 'Founder',
          company: 'DataPulse Analytics',
          about: 'B2B SaaS product analytics platform.',
          industry: 'Software Development',
        }),
      },
    );
    assert.equal(out.decision, 'rejected');
  });

  it('3 — Recruiting consultant without ownership → rejected', () => {
    const out = enforceFullProfileEvidenceRules(
      baseResult({
        decision: 'maybe',
        score: 55,
        category: 'C',
        evidence: {
          decisionMaker: false,
          industryFit: true,
          geographyFit: true,
          companySizeFit: null,
        },
        reason: 'Works in executive search.',
      }),
      {
        icp: STAFFING_ICP,
        mustHave: STAFFING_MUST,
        prospect: prospect({
          title: 'Executive Search Consultant',
          company: 'Professions, Inc.',
          about: 'Executive search consultant placing finance leaders.',
        }),
      },
    );
    assert.equal(out.decision, 'rejected');
    assert.match(out.reason, /employee role|Full-profile titles/i);
  });

  it('4 — Founder of new solo recruiting practice → maybe', () => {
    const out = enforceFullProfileEvidenceRules(
      baseResult({
        decision: 'maybe',
        score: 62,
        category: 'C',
        evidence: {
          decisionMaker: true,
          industryFit: true,
          geographyFit: true,
          companySizeFit: null,
        },
        reason:
          'Recently launched independent recruiting practice; scale and client base unclear.',
      }),
      {
        icp: STAFFING_ICP,
        mustHave: STAFFING_MUST,
        prospect: prospect({
          title: 'Founder',
          company: 'Hampton Talent Partners',
          about:
            'Independent recruiting practice launched 2024. Executive search and staffing services.',
        }),
      },
    );
    assert.equal(out.decision, 'maybe');
  });

  it('5 — Multiple current roles; founder at qualifying recruitment company → qualified', () => {
    const out = enforceFullProfileEvidenceRules(
      baseResult({
        decision: 'needs_more_context',
        score: null,
        category: null,
        evidence: {
          decisionMaker: null,
          industryFit: null,
          geographyFit: true,
          companySizeFit: null,
        },
        reason: 'Mixed current roles on card.',
      }),
      {
        icp: STAFFING_ICP,
        mustHave: STAFFING_MUST,
        prospect: prospect({
          title: 'Executive Search Consultant',
          company: 'Side Gig LLC',
          experienceEntries: [
            {
              title: 'Executive Search Consultant',
              company: 'Side Gig LLC',
              startDate: '2023',
              endDate: null,
              isCurrent: true,
              location: null,
              description: null,
            },
            {
              title: 'Founder',
              company: 'Apex Staffing Agency',
              startDate: '2018',
              endDate: null,
              isCurrent: true,
              location: 'Austin, TX',
              description:
                'Full-service staffing and recruiting agency for healthcare clients.',
            },
          ],
        }),
      },
    );
    assert.equal(out.decision, 'qualified');
  });
});
