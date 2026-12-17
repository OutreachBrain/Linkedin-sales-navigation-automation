import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseHTML } from 'linkedom';
import { extractLatestExperienceFromLeadPanel } from './parsers/latest-experience-extract';
import { extractAboutFromLeadPanel } from './parsers/profile-enrichment-extract';
import {
  applyProfileEnrichment,
  buildProfileEnrichmentQueue,
  cleanFullProfileAboutText,
  deriveProfileEnrichmentStatus,
  needsProfileEnrichmentVisit,
  stripDurationFromDateLine,
} from './profile-enrichment';
import { advanceProfileEnrichmentWorkflow } from './profile-enrichment-workflow';
import type { Prospect } from './types';

function prospect(partial: Partial<Prospect> = {}): Prospect {
  return {
    id: '1',
    sessionId: 's1',
    name: 'Test',
    profileUrl: 'https://www.linkedin.com/sales/lead/1',
    qualification: {
      decision: 'qualified',
      score: 90,
      confidence: 1,
      category: 'B',
      evidence: {
        decisionMaker: null,
        industryFit: null,
        geographyFit: null,
        companySizeFit: null,
      },
      missingInformation: [],
      reason: 'test',
      rejectionReason: null,
    },
    createdAt: '',
    ...partial,
  };
}

describe('profile enrichment', () => {
  it('About + latest experience from SN DOM', async () => {
    const { document } = parseHTML(`
      <div id="panel">
        <section data-sn-view-name="lead-about">
          <div data-anonymize="about">We help B2B SaaS companies grow.</div>
        </section>
        <section data-sn-view-name="lead-experience">
          <h2>Experience</h2>
          <ul>
            <li>
              <h2 data-anonymize="job-title">Co-Founder &amp; Executive Recruiter</h2>
              <p data-anonymize="company-name">SCALRR</p>
              <p><span>Feb 2023–Present</span> 3 yrs 9 mos</p>
            </li>
          </ul>
        </section>
      </div>
    `);
    const panel = document.getElementById('panel')!;
    const about = extractAboutFromLeadPanel(panel);
    const latest = await extractLatestExperienceFromLeadPanel(panel);
    assert.match(about ?? '', /B2B SaaS/);
    assert.equal(latest?.company, 'SCALRR');
    assert.equal(latest?.date, 'Feb 2023–Present');
    assert.equal(
      deriveProfileEnrichmentStatus(about, latest, true),
      'enriched',
    );
  });

  it('Show more About stripped', () => {
    assert.equal(cleanFullProfileAboutText('I build teams. Show more'), 'I build teams.');
  });

  it('duration excluded from date', () => {
    assert.equal(
      stripDurationFromDateLine('Jul 2021–Present · 5 yrs 4 mos'),
      'Jul 2021–Present',
    );
  });

  it('enriched prospect not revisited', () => {
    const p = prospect({ profileEnrichmentStatus: 'enriched', about: 'Saved' });
    assert.equal(needsProfileEnrichmentVisit(p), false);
    assert.deepEqual(buildProfileEnrichmentQueue([p]), []);
  });

  it('enrichment workflow cursor resume', () => {
    const wf = {
      sessionId: 's1',
      phase: 'resolving' as const,
      queue: ['a', 'b', 'c'],
      cursor: 2,
      searchUrl: null,
      inspectingProfileUrl: null,
      inspectingName: null,
    };
    const next = advanceProfileEnrichmentWorkflow(wf);
    assert.equal(next.cursor, 3);
    assert.equal(next.phase, 'complete');
  });

  it('applyProfileEnrichment merges fields', () => {
    const updated = applyProfileEnrichment(prospect(), {
      about: 'Hello',
      latestExperience: {
        title: 'CEO',
        company: 'X',
        date: '2020–Present',
        description: null,
      },
      visitSucceeded: true,
    });
    assert.equal(updated.profileEnrichmentStatus, 'enriched');
  });
});
