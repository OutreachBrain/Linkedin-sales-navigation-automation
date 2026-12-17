import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { enforceFullProfileEvidenceRules } from './full-profile-guard.js';
import type { ProspectSnippet, QualificationResult } from './schemas.js';

const APPOINTMENT_ICP = 'US Appointment Setting Agency Founders';
const APPOINTMENT_MUST =
  'Must offer B2B appointment setting, meeting booking, outsourced SDR, outbound prospecting, cold email, or LinkedIn outreach services.';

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
    score: 90,
    confidence: 0.9,
    category: 'B',
    evidence: {
      decisionMaker: true,
      industryFit: true,
      geographyFit: null,
      companySizeFit: null,
    },
    missingInformation: [],
    reason: 'Model qualified.',
    rejectionReason: null,
    qualifyingCompany: null,
    qualifyingRole: null,
    serviceEvidence: null,
    ...overrides,
  };
}

describe('role/company alignment (appointment-setting)', () => {
  it('Founder of outbound agency → qualified with aligned pair', () => {
    const p = prospect({
      title: 'Founder',
      company: 'Outbound Bookers LLC',
      about:
        'B2B appointment setting and outsourced SDR services — cold email and LinkedIn outreach.',
    });
    const out = enforceFullProfileEvidenceRules(baseResult(), {
      icp: APPOINTMENT_ICP,
      mustHave: APPOINTMENT_MUST,
      prospect: p,
    });
    assert.equal(out.decision, 'qualified');
    assert.equal(out.qualifyingCompany, 'Outbound Bookers LLC');
    assert.match(out.qualifyingRole ?? '', /Founder/i);
    assert.ok(out.serviceEvidence);
  });

  it('Founder of nonprofit + employee at outbound agency → not auto-qualified', () => {
    const p = prospect({
      title: 'Founder',
      company: 'Fundacion Alas Para Todos',
      companyDescription: 'Nonprofit supporting community programs.',
      experienceEntries: [
        {
          title: 'Founder',
          company: 'Fundacion Alas Para Todos',
          startDate: '2015',
          endDate: null,
          isCurrent: true,
          location: null,
          description: 'Nonprofit leadership and fundraising.',
        },
        {
          title: 'SDR',
          company: 'Linked Up Sales',
          startDate: '2023',
          endDate: null,
          isCurrent: true,
          location: null,
          description:
            'B2B appointment setting, meeting booking, and outbound prospecting for clients.',
        },
      ],
    });
    const out = enforceFullProfileEvidenceRules(
      baseResult({
        decision: 'qualified',
        reason: 'Founder of Fundacion Alas Para Todos with appointment setting at Linked Up Sales.',
      }),
      {
        icp: APPOINTMENT_ICP,
        mustHave: APPOINTMENT_MUST,
        prospect: p,
      },
    );
    assert.notEqual(out.decision, 'qualified');
    assert.equal(out.qualifyingCompany, null);
  });

  it('Founder unrelated + founder appointment-setting agency → qualified on agency', () => {
    const p = prospect({
      title: 'Founder',
      company: 'Virtuoso Consulting',
      searchCardCurrentRoles: [
        { raw: 'Founder at Virtuoso Consulting', company: 'Virtuoso Consulting', title: 'Founder' },
      ],
      experienceEntries: [
        {
          title: 'Founder',
          company: 'Virtuoso Consulting',
          startDate: '2010',
          endDate: null,
          isCurrent: true,
          location: null,
          description: 'Management consulting for SMBs.',
        },
        {
          title: 'Founder & CEO',
          company: 'Incvestment Outbound',
          startDate: '2020',
          endDate: null,
          isCurrent: true,
          location: null,
          description:
            'Appointment setting agency — B2B meeting booking, cold email, and LinkedIn outreach.',
        },
      ],
    });
    const out = enforceFullProfileEvidenceRules(
      baseResult({ decision: 'needs_more_context', score: null, category: null }),
      {
        icp: APPOINTMENT_ICP,
        mustHave: APPOINTMENT_MUST,
        prospect: p,
      },
    );
    assert.equal(out.decision, 'qualified');
    assert.equal(out.qualifyingCompany, 'Incvestment Outbound');
    assert.match(out.qualifyingRole ?? '', /Founder/i);
    assert.notEqual(out.qualifyingCompany, 'Virtuoso Consulting');
  });

  it('leadership at Company A + service at Company B → cannot combine', () => {
    const p = prospect({
      title: 'CEO',
      company: 'Alpha Leaders Inc',
      experienceEntries: [
        {
          title: 'CEO',
          company: 'Alpha Leaders Inc',
          startDate: '2018',
          endDate: null,
          isCurrent: true,
          location: null,
          description: 'General business leadership.',
        },
        {
          title: 'Advisor',
          company: 'Beta Outbound Agency',
          startDate: '2022',
          endDate: null,
          isCurrent: true,
          location: null,
          description:
            'B2B appointment setting, outsourced SDR, cold email and LinkedIn outreach services.',
        },
      ],
    });
    const out = enforceFullProfileEvidenceRules(
      baseResult({
        decision: 'qualified',
        reason: 'CEO at Alpha with outbound services at Beta.',
      }),
      {
        icp: APPOINTMENT_ICP,
        mustHave: APPOINTMENT_MUST,
        prospect: p,
      },
    );
    assert.notEqual(out.decision, 'qualified');
    assert.ok(
      out.decision === 'rejected' || out.decision === 'needs_more_context',
    );
    assert.equal(out.qualifyingCompany, null);
    if (out.decision === 'rejected') {
      assert.match(
        out.reason,
        /same current company|different companies/i,
      );
    }
  });
});
