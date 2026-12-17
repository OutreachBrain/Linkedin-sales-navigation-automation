import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { enforceFullProfileEvidenceRules } from './full-profile-guard.js';
import type { ProspectSnippet, QualificationResult } from './schemas.js';
import {
  isInsufficientServiceEvidenceSnippet,
  isSubstantiveCampaignServiceEvidence,
} from './service-evidence-validation.js';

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

function modelQualified(
  overrides: Partial<QualificationResult> = {},
): QualificationResult {
  return {
    decision: 'qualified',
    score: 92,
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
    serviceEvidenceSource: null,
    ...overrides,
  };
}

describe('isInsufficientServiceEvidenceSnippet', () => {
  it('rejects co-founders-only and biography', () => {
    assert.equal(isInsufficientServiceEvidenceSnippet('co-founders'), true);
    assert.equal(
      isInsufficientServiceEvidenceSnippet(
        'other taught me a strong work ethic by having me clean offices',
      ),
      true,
    );
    assert.equal(isInsufficientServiceEvidenceSnippet('sales channels'), true);
    assert.equal(
      isInsufficientServiceEvidenceSnippet('pipeline growth across regions'),
      true,
    );
  });
});

describe('isSubstantiveCampaignServiceEvidence (appointment-setting)', () => {
  it('accepts clear client-facing service descriptions', () => {
    assert.equal(
      isSubstantiveCampaignServiceEvidence(
        'Appointment Setting for 3PLs',
        APPOINTMENT_ICP,
        APPOINTMENT_MUST,
      ),
      true,
    );
    assert.equal(
      isSubstantiveCampaignServiceEvidence(
        'We help B2B companies book sales meetings with cold email and LinkedIn outreach',
        APPOINTMENT_ICP,
        APPOINTMENT_MUST,
      ),
      true,
    );
    assert.equal(
      isSubstantiveCampaignServiceEvidence(
        'Outsourced SDR team generating qualified meetings for clients',
        APPOINTMENT_ICP,
        APPOINTMENT_MUST,
      ),
      true,
    );
  });

  it('rejects generic or non-service snippets', () => {
    assert.equal(
      isSubstantiveCampaignServiceEvidence(
        'co-founders',
        APPOINTMENT_ICP,
        APPOINTMENT_MUST,
      ),
      false,
    );
    assert.equal(
      isSubstantiveCampaignServiceEvidence(
        'I grew sales by 200% and built sales channels',
        APPOINTMENT_ICP,
        APPOINTMENT_MUST,
      ),
      false,
    );
  });
});

describe('full-profile guard — weak serviceEvidence must not qualify', () => {
  it('Founder + co-founders evidence → not qualified', () => {
    const out = enforceFullProfileEvidenceRules(
      modelQualified({
        serviceEvidence: 'co-founders',
        serviceEvidenceSource: 'experience_description',
        qualifyingCompany: 'Incvestment',
        qualifyingRole: 'Founder',
      }),
      {
        icp: APPOINTMENT_ICP,
        mustHave: APPOINTMENT_MUST,
        prospect: prospect({
          title: 'Founder',
          company: 'Incvestment',
          experienceEntries: [
            {
              title: 'Founder',
              company: 'Incvestment',
              startDate: '2020',
              endDate: null,
              isCurrent: true,
              location: null,
              description: 'co-founders',
            },
          ],
        }),
      },
    );
    assert.notEqual(out.decision, 'qualified');
    assert.equal(out.serviceEvidence, null);
  });

  it('Founder + biography evidence → not qualified', () => {
    const bio =
      'My father taught me a strong work ethic by having me clean offices after school.';
    const out = enforceFullProfileEvidenceRules(
      modelQualified({
        serviceEvidence: bio,
        serviceEvidenceSource: 'about',
      }),
      {
        icp: APPOINTMENT_ICP,
        mustHave: APPOINTMENT_MUST,
        prospect: prospect({
          title: 'Founder',
          company: 'ProspectHunter',
          about: bio,
        }),
      },
    );
    assert.notEqual(out.decision, 'qualified');
  });

  it('substantive headline → qualified with source', () => {
    const out = enforceFullProfileEvidenceRules(
      modelQualified({ decision: 'needs_more_context', score: null, category: null }),
      {
        icp: APPOINTMENT_ICP,
        mustHave: APPOINTMENT_MUST,
        prospect: prospect({
          title: 'Founder',
          company: 'MeetFlow Agency',
          headline: 'Founder | Appointment Setting for 3PLs and logistics brands',
        }),
      },
    );
    assert.equal(out.decision, 'qualified');
    assert.ok(out.serviceEvidence);
    assert.equal(out.serviceEvidenceSource, 'headline');
  });
});
