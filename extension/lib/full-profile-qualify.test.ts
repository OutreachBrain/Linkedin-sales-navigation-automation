import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildFullProfileQualifyProspect,
  mergeEnrichedFullProfileSnippet,
} from './full-profile-qualify';
import type { Prospect } from './types';

function prospect(partial: Partial<Prospect> = {}): Prospect {
  return {
    id: '1',
    sessionId: 's1',
    name: 'Steve Benson',
    profileUrl: 'https://www.linkedin.com/sales/lead/badger',
    title: 'Founder & CEO',
    company: 'Badger Maps',
    qualification: {
      decision: 'needs_more_context',
      score: null,
      confidence: 0.7,
      category: null,
      evidence: {
        decisionMaker: null,
        industryFit: null,
        geographyFit: null,
        companySizeFit: null,
      },
      missingInformation: ['Company offering unclear'],
      reason: 'Search card only',
      rejectionReason: null,
    },
    createdAt: '',
    ...partial,
  };
}

describe('full profile qualify payload', () => {
  it('prefers persisted enrichment over search-card-only fields', () => {
    const enriched = prospect({
      about:
        'Badger Maps is a mobile-first field sales platform used by field sales teams at Fortune 500 enterprises.',
      latestExperience: {
        title: 'Founder & CEO',
        company: 'Badger Maps',
        date: 'Jan 2012–Present',
        description: null,
      },
      profileEnrichmentStatus: 'enriched',
    });
    const scraped = {
      about:
        'Badger Maps is a mobile-first field sales platform used by field sales teams at Fortune 500 enterprises.',
      latestExperience: {
        title: 'Founder & CEO',
        company: 'Badger Maps',
        date: 'Jan 2012–Present',
        description: 'Leading product and GTM.',
      },
    };
    const merged = mergeEnrichedFullProfileSnippet(enriched, scraped);
    assert.match(merged.about ?? '', /mobile-first field sales platform/);
    assert.equal(merged.latestExperience?.company, 'Badger Maps');

    const sent = buildFullProfileQualifyProspect(enriched, scraped);
    assert.match(sent.about ?? '', /Fortune 500/);
    assert.equal(sent.latestExperience?.title, 'Founder & CEO');
    assert.equal(sent.latestExperience?.company, 'Badger Maps');
    assert.equal(sent.latestExperience?.date, 'Jan 2012–Present');
    assert.equal(sent.latestExperience?.description, 'Leading product and GTM.');
  });
});
