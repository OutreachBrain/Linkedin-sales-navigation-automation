import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { requiresCampaignServiceEvidence } from './campaign-evidence.js';
import { enforceFullProfileEvidenceRules } from './full-profile-guard.js';
import type { ProspectSnippet, QualificationResult } from './schemas.js';

const B2B_SOFTWARE_ICP =
  'Founders or CEOs of US B2B software / SaaS companies selling to business customers.';
const B2B_SOFTWARE_MUST =
  'Must operate a B2B software platform or SaaS product (not services-only or staffing).';

function prospect(overrides: Partial<ProspectSnippet> = {}): ProspectSnippet {
  return {
    name: 'Test User',
    profileUrl: 'https://www.linkedin.com/sales/lead/test',
    ...overrides,
  };
}

function modelNeedsContext(reason: string): QualificationResult {
  return {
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
    missingInformation: ['Product type unclear'],
    reason,
    rejectionReason: null,
  };
}

function modelQualified(reason: string): QualificationResult {
  return {
    decision: 'qualified',
    score: 88,
    confidence: 0.85,
    category: 'B',
    evidence: {
      decisionMaker: true,
      industryFit: true,
      geographyFit: true,
      companySizeFit: null,
    },
    missingInformation: [],
    reason,
    rejectionReason: null,
  };
}

describe('B2B own-software product regressions', () => {
  it('B2B software campaign does not require service-delivery evidence path', () => {
    assert.equal(
      requiresCampaignServiceEvidence(B2B_SOFTWARE_ICP, B2B_SOFTWARE_MUST),
      false,
    );
  });
  it('Badger Maps — field sales platform without literal SaaS → qualified', () => {
    const out = enforceFullProfileEvidenceRules(
      modelNeedsContext('Unclear if B2B software platform.'),
      {
        icp: B2B_SOFTWARE_ICP,
        mustHave: B2B_SOFTWARE_MUST,
        prospect: prospect({
          title: 'Founder and CEO',
          company: 'Badger Maps',
          about:
            'Badger Maps is the mobile-first field sales platform used by field sales teams at Fortune 500 enterprises.',
          latestExperience: {
            title: 'Founder and CEO',
            company: 'Badger Maps',
            date: 'Present',
            description: null,
          },
        }),
      },
    );
    assert.equal(out.decision, 'qualified');
    assert.match(out.reason ?? '', /Badger Maps|field sales platform/i);
  });

  it('Reveal.ai — AI research platform for business teams → qualified', () => {
    const out = enforceFullProfileEvidenceRules(
      modelNeedsContext('Unclear software product.'),
      {
        icp: B2B_SOFTWARE_ICP,
        mustHave: B2B_SOFTWARE_MUST,
        prospect: prospect({
          title: 'Co-founder and CEO',
          company: 'Reveal.ai',
          about:
            'RevealAI is an AI-powered qualitative research platform for market research and consumer insights teams.',
        }),
      },
    );
    assert.equal(out.decision, 'qualified');
  });

  it('Vablet — sales enablement platform with enterprise customers → qualified', () => {
    const out = enforceFullProfileEvidenceRules(
      modelNeedsContext('Platform type unclear.'),
      {
        icp: B2B_SOFTWARE_ICP,
        mustHave: B2B_SOFTWARE_MUST,
        prospect: prospect({
          title: 'CEO & Founder',
          company: 'vablet',
          about:
            'Vablet is a mobile-first sales enablement platform trusted by enterprise customers including major manufacturers.',
        }),
      },
    );
    assert.equal(out.decision, 'qualified');
  });

  it('Hexagon IT Solutions — implementation/services → rejected', () => {
    const out = enforceFullProfileEvidenceRules(
      modelQualified('Founder providing software services.'),
      {
        icp: B2B_SOFTWARE_ICP,
        mustHave: B2B_SOFTWARE_MUST,
        prospect: prospect({
          title: 'Founder',
          company: 'Hexagon IT Solutions',
          about:
            'We provide CRM implementation, custom software development, API integrations, and SaaS/ERP/workflow automation for clients.',
        }),
      },
    );
    assert.equal(out.decision, 'rejected');
  });

  it('Ardas — must not qualify from other co-founded SaaS companies', () => {
    const out = enforceFullProfileEvidenceRules(
      modelNeedsContext('SaaS mentioned for other businesses.'),
      {
        icp: B2B_SOFTWARE_ICP,
        mustHave: B2B_SOFTWARE_MUST,
        prospect: prospect({
          title: 'CEO',
          company: 'Ardas',
          about:
            'At Ardas, I lead a 200+ team focused on building and scaling enterprise SaaS for customers. I co-founded Stripo, Yespo, and Reteno — SaaS platforms for email and marketing.',
        }),
      },
    );
    assert.notEqual(out.decision, 'qualified');
  });

  it('UpLead — bootstrapped B2B SaaS founder → qualified', () => {
    const out = enforceFullProfileEvidenceRules(
      modelNeedsContext('Unclear if UpLead is a software product.'),
      {
        icp: B2B_SOFTWARE_ICP,
        mustHave: B2B_SOFTWARE_MUST,
        prospect: prospect({
          title: 'Founder & CEO',
          company: 'UpLead',
          about:
            "I've now sent over 100M+ cold emails and built UpLead, a bootstrapped B2B SaaS that's done $30M+ in sales. I'm CEO of UpLead top B2B data provider powering thousands of sales teams.",
          latestExperience: {
            title: 'Founder & CEO',
            company: 'UpLead',
            date: 'Apr 2017–Present',
            description: null,
          },
        }),
      },
    );
    assert.equal(out.decision, 'qualified');
    assert.match(out.reason ?? '', /UpLead|B2B SaaS/i);
    assert.doesNotMatch(out.reason ?? '', /client-facing services/i);
  });

  it('Tross — browser automation platform founder → qualified', () => {
    const out = enforceFullProfileEvidenceRules(
      modelNeedsContext('Product type unclear.'),
      {
        icp: B2B_SOFTWARE_ICP,
        mustHave: B2B_SOFTWARE_MUST,
        prospect: prospect({
          title: 'Co-Founder',
          company: 'Tross',
          about:
            'Tross, a deterministic browser automation platform that helps firms in Healthcare automate any EHR or payer portal and get an API for them.',
        }),
      },
    );
    assert.equal(out.decision, 'qualified');
    assert.doesNotMatch(out.reason ?? '', /client-facing services|campaign-required services/i);
  });

  it('Juntrax — unified B2B platform (not rejected for past ERP consulting)', () => {
    const out = enforceFullProfileEvidenceRules(
      modelNeedsContext('Past ERP consulting background.'),
      {
        icp: B2B_SOFTWARE_ICP,
        mustHave: B2B_SOFTWARE_MUST,
        prospect: prospect({
          title: 'Founder and CEO',
          company: 'Juntrax Solutions',
          about:
            'Juntrax empowers B2B global small and medium service companies to simplify operations with one unified platform. Features include workforce management, project profitability, billing, and forecasting. Earlier in my career I led ERP implementation projects for clients.',
        }),
      },
    );
    assert.ok(
      out.decision === 'qualified' || out.decision === 'maybe',
      `expected qualified or maybe, got ${out.decision}`,
    );
  });

  it('CELab — other-company SaaS names do not qualify CELab → rejected', () => {
    const out = enforceFullProfileEvidenceRules(
      modelQualified('Education innovator.'),
      {
        icp: B2B_SOFTWARE_ICP,
        mustHave: B2B_SOFTWARE_MUST,
        prospect: prospect({
          title: 'Founder',
          company: 'CELab',
          about:
            'CELab is a customer education lab and podcast. Previously worked at Gainsight, Outreach, and Azuqua building SaaS platforms for customer success teams.',
        }),
      },
    );
    assert.equal(out.decision, 'rejected');
  });

  it('IIOT-WORLD — generic connecting platform → needs_more_context', () => {
    const out = enforceFullProfileEvidenceRules(
      modelQualified('Global platform leader.'),
      {
        icp: B2B_SOFTWARE_ICP,
        mustHave: B2B_SOFTWARE_MUST,
        prospect: prospect({
          title: 'Founder',
          company: 'IIOT-WORLD',
          about:
            'We run a global platform connecting 300,000 decision-makers across industrial sectors.',
        }),
      },
    );
    assert.equal(out.decision, 'needs_more_context');
  });
});
