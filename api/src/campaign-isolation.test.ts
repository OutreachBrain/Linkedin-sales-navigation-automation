import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  extractCampaignMatchPhrases,
  hasExplicitCampaignServiceEvidence,
} from './campaign-evidence.js';
import { enforceFullProfileEvidenceRules } from './full-profile-guard.js';
import { buildQualifyMessages } from './prompt.js';
import { enforceSearchCardEvidenceRules } from './search-card-guard.js';
import type { ProspectSnippet, QualificationResult } from './schemas.js';

const RECRUITMENT_ICP =
  'Founders or CEOs of US recruitment and staffing agencies with 2–50 employees.';
const RECRUITMENT_MUST =
  'Company must provide recruitment, staffing, or executive search services to clients.';

const APPOINTMENT_ICP = 'US Appointment Setting Agency Founders';
const APPOINTMENT_MUST =
  'Must offer B2B appointment setting, meeting booking, outsourced SDR, outbound prospecting, cold email, or LinkedIn outreach services.';

const FIND_ANY_LEAD: ProspectSnippet = {
  name: 'Alex Owner',
  title: 'Founder',
  company:
    'FindAnyLead – Your White Label Team for Leads & Cold Email + LinkedIn Outreach',
  headline:
    'Founder | White-label outbound, cold email & LinkedIn lead generation',
  about:
    'We help agencies scale with white-label cold email and LinkedIn outreach for B2B lead generation.',
  profileUrl: 'https://www.linkedin.com/in/example',
};

const STAFFING_FOUNDER: ProspectSnippet = {
  name: 'Jane Founder',
  title: 'Founder & CEO',
  company: 'Apex Staffing Agency',
  about: 'Full-service staffing and recruitment agency for healthcare clients.',
  profileUrl: 'https://www.linkedin.com/in/jane',
};

const RECRUITING_ONLY: ProspectSnippet = {
  name: 'Recruit Co',
  title: 'Founder',
  company: 'Pure Executive Search Partners',
  about: 'Executive search and talent placement for finance roles.',
  profileUrl: 'https://www.linkedin.com/in/recruit',
};

function baseResult(
  partial: Partial<QualificationResult>,
): QualificationResult {
  return {
    decision: 'qualified',
    score: 88,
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
    ...partial,
  };
}

describe('campaign isolation', () => {
  it('appointment-setting campaign — FindAnyLead has outbound service evidence', () => {
    assert.equal(
      hasExplicitCampaignServiceEvidence(
        FIND_ANY_LEAD,
        APPOINTMENT_ICP,
        APPOINTMENT_MUST,
      ),
      true,
    );
    const phrases = extractCampaignMatchPhrases(
      APPOINTMENT_ICP,
      APPOINTMENT_MUST,
    );
    assert.ok(phrases.some((p) => p.includes('appointment') || p.includes('outbound')));
  });

  it('appointment-setting — full-profile guard never cites recruitment/staffing', () => {
    const out = enforceFullProfileEvidenceRules(
      baseResult({ decision: 'needs_more_context', evidence: { decisionMaker: true, industryFit: null, geographyFit: null, companySizeFit: null } }),
      {
        icp: APPOINTMENT_ICP,
        mustHave: APPOINTMENT_MUST,
        prospect: FIND_ANY_LEAD,
      },
    );
    assert.doesNotMatch(out.reason, /recruitment|staffing|executive search|talent placement/i);
  });

  it('recruitment campaign — staffing founder may match campaign evidence', () => {
    assert.equal(
      hasExplicitCampaignServiceEvidence(
        STAFFING_FOUNDER,
        RECRUITMENT_ICP,
        RECRUITMENT_MUST,
      ),
      true,
    );
  });

  it('appointment-setting — recruiting-only company lacks outbound evidence', () => {
    assert.equal(
      hasExplicitCampaignServiceEvidence(
        RECRUITING_ONLY,
        APPOINTMENT_ICP,
        APPOINTMENT_MUST,
      ),
      false,
    );
  });

  it('campaign switching — appointment prompts contain no recruitment-only guard text', () => {
    const messages = buildQualifyMessages({
      stage: 'search_card',
      campaignName: APPOINTMENT_ICP,
      icp: APPOINTMENT_ICP,
      mustHave: APPOINTMENT_MUST,
      minScore: 70,
      prospect: FIND_ANY_LEAD,
    });
    const combined = `${messages.system}\n${messages.user}`;
    assert.doesNotMatch(
      combined,
      /If the ICP requires recruitment\/staffing services/i,
    );
    assert.match(combined, /Appointment Setting/i);
    assert.match(combined, /Must-have criteria/i);
  });

  it('after recruitment campaign, appointment search-card guard uses appointment criteria', () => {
    enforceSearchCardEvidenceRules(
      baseResult({
        decision: 'qualified',
        evidence: {
          decisionMaker: true,
          industryFit: false,
          geographyFit: null,
          companySizeFit: null,
        },
      }),
      {
        icp: RECRUITMENT_ICP,
        mustHave: RECRUITMENT_MUST,
        prospect: STAFFING_FOUNDER,
      },
    );

    const appt = enforceSearchCardEvidenceRules(
      baseResult({
        decision: 'qualified',
        evidence: {
          decisionMaker: true,
          industryFit: false,
          geographyFit: null,
          companySizeFit: null,
        },
      }),
      {
        icp: APPOINTMENT_ICP,
        mustHave: APPOINTMENT_MUST,
        prospect: FIND_ANY_LEAD,
      },
    );
    assert.doesNotMatch(appt.reason, /recruitment|staffing|executive search|talent placement/i);
  });

  it('FindAnyLead regression — rejected qualified without industryFit uses campaign wording', () => {
    const out = enforceSearchCardEvidenceRules(
      baseResult({
        decision: 'qualified',
        evidence: {
          decisionMaker: true,
          industryFit: false,
          geographyFit: null,
          companySizeFit: null,
        },
      }),
      {
        icp: APPOINTMENT_ICP,
        mustHave: APPOINTMENT_MUST,
        prospect: FIND_ANY_LEAD,
      },
    );
    assert.doesNotMatch(out.reason, /recruitment|staffing|executive search|talent placement/i);
  });
});
