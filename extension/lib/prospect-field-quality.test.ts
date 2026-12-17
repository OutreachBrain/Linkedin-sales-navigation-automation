import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  isInvalidProspectFieldValue,
  mergeSearchCardWithFullProfile,
} from './prospect-field-quality';

describe('isInvalidProspectFieldValue', () => {
  it('rejects LinkedIn UI strings', () => {
    assert.equal(isInvalidProspectFieldValue('Learn more'), true);
    assert.equal(isInvalidProspectFieldValue('Show more'), true);
  });

  it('rejects experience section headings and career summaries', () => {
    assert.equal(isInvalidProspectFieldValue("Julia's experience"), true);
    assert.equal(
      isInvalidProspectFieldValue(
        'Julia has worked for 4 different companies over their professional career',
      ),
      true,
    );
  });
});

describe('mergeSearchCardWithFullProfile', () => {
  it('keeps search-card company when full profile parses UI chrome', () => {
    const merged = mergeSearchCardWithFullProfile(
      {
        name: 'Julia Chimisova',
        title: 'Founder',
        company: 'Lavendo',
        location: 'San Francisco, California, United States',
        profileUrl: 'https://example.com/julia',
      },
      {
        company: 'Learn more',
        headline:
          'Founder @ Lavendo | Executive, GTM & Technical Search for VC-Backed Startups',
      },
    );
    assert.equal(merged.company, 'Lavendo');
    assert.match(merged.headline ?? '', /Technical Search/i);
    assert.equal(merged.title, 'Founder');
  });
});
