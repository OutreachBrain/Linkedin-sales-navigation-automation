import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { enforceFullProfileEvidenceRules } from './full-profile-guard.js';
import type { ProspectSnippet, QualificationResult } from './schemas.js';
import {
  serviceEvidenceMatchesQualifyingCompany,
  textReferencesCompany,
} from './service-evidence-company-alignment.js';

const STAFFING_ICP =
  'Founders or CEOs of US recruitment/staffing agencies with 2–50 employees.';
const STAFFING_MUST =
  'Must be Founder, Co-Founder, Owner, CEO, President or equivalent senior company leader. Company must provide recruitment, staffing, executive search, GTM search, or technical search services to clients.';

describe('serviceEvidenceMatchesQualifyingCompany', () => {
  it('rejects PRMIA qualification from Paul Bond biography', () => {
    const evidence =
      'Paul Bond is founder and CEO of Paul Bond & Company, a retained search company';
    assert.equal(textReferencesCompany(evidence, 'Paul Bond & Company'), true);
    assert.equal(textReferencesCompany(evidence, 'PRMIA'), false);
    assert.equal(
      serviceEvidenceMatchesQualifyingCompany(evidence, 'PRMIA', ['PRMIA']),
      false,
    );
  });

  it('allows evidence that names the qualifying company', () => {
    const evidence =
      'PRMIA provides executive search and staffing services to financial clients';
    assert.equal(
      serviceEvidenceMatchesQualifyingCompany(evidence, 'PRMIA', ['PRMIA']),
      true,
    );
  });

  it('Paul Bond & Company may qualify only as a current role', () => {
    const about =
      'Paul Bond is founder and CEO of Paul Bond & Company, a retained search company';
    const prospect: ProspectSnippet = {
      name: 'Paul Bond',
      title: 'Director, Business Development',
      company: 'PRMIA',
      about,
      profileUrl: 'https://www.linkedin.com/sales/lead/test',
      experienceEntries: [
        {
          title: 'Director, Business Development',
          company: 'PRMIA',
          startDate: '2020',
          endDate: null,
          isCurrent: true,
          location: null,
          description: null,
        },
        {
          title: 'Founder & CEO',
          company: 'Paul Bond & Company',
          startDate: '2010',
          endDate: null,
          isCurrent: true,
          location: null,
          description:
            'Retained executive search and staffing services for B2B clients.',
        },
      ],
    };
    const modelQualified: QualificationResult = {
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
      reason: 'Model qualified on about text.',
      rejectionReason: null,
      qualifyingCompany: 'PRMIA',
      qualifyingRole: 'Director, Business Development',
      serviceEvidence: about,
      serviceEvidenceSource: 'about',
    };
    const out = enforceFullProfileEvidenceRules(modelQualified, {
      icp: STAFFING_ICP,
      mustHave: STAFFING_MUST,
      prospect,
    });
    assert.notEqual(out.qualifyingCompany, 'PRMIA');
    if (out.decision === 'qualified') {
      assert.equal(out.qualifyingCompany, 'Paul Bond & Company');
    }
  });
});

describe('PRMIA director — about only mentions other company', () => {
  it('must not qualify PRMIA from about biography', () => {
    const prospect: ProspectSnippet = {
      name: 'Example User',
      title: 'Director, Business Development',
      company: 'PRMIA',
      about:
        'Founder and CEO of Paul Bond & Company, a retained search company serving clients nationwide.',
      profileUrl: 'https://www.linkedin.com/sales/lead/prmia',
      experienceEntries: [
        {
          title: 'Director, Business Development',
          company: 'PRMIA',
          startDate: '2021',
          endDate: null,
          isCurrent: true,
          location: null,
          description: null,
        },
      ],
    };
    const out = enforceFullProfileEvidenceRules(
      {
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
        reason: 'Qualified on retained search in about.',
        rejectionReason: null,
        qualifyingCompany: 'PRMIA',
        qualifyingRole: 'Director, Business Development',
        serviceEvidence:
          'Founder and CEO of Paul Bond & Company, a retained search company',
        serviceEvidenceSource: 'about',
      },
      {
        icp: STAFFING_ICP,
        mustHave: STAFFING_MUST,
        prospect,
      },
    );
    assert.notEqual(out.decision, 'qualified');
    assert.notEqual(out.qualifyingCompany, 'PRMIA');
  });
});
