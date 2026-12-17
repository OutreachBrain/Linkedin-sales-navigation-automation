import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { mergeSearchCardWithFullProfile } from '../prospect-field-quality';
import { parseExperienceEntriesFromRawText } from './experience-from-text';

/** Full Sales Nav experience blob including section chrome (Julia Chimisova). */
export const JULIA_EXPERIENCE_RAW_FULL = `Julia's experience
Julia has worked for 4 different companies over their professional career

Founder
Lavendo
Jul 2021–Present
5 yrs 4 mos
San Francisco, California, United States

Director of Sales
Groupon
Aug 2015–Dec 2020
Europe

Sales Manager (#1 Sales Hire)
Weatlas.com
Sep 2014–Aug 2015
San Francisco Bay Area

Back Office Coordinator & Loyalty program specialist
Hyatt Hotels Corporation
Mar 2013–Aug 2014
Chicago, Illinois`;

describe('parseExperienceEntriesFromRawText', () => {
  it('Julia Chimisova — ignores section metadata and parses all roles', () => {
    const entries = parseExperienceEntriesFromRawText(JULIA_EXPERIENCE_RAW_FULL);
    assert.equal(entries.length, 4);

    assert.deepEqual(entries[0], {
      title: 'Founder',
      company: 'Lavendo',
      startDate: 'Jul 2021',
      endDate: null,
      isCurrent: true,
      location: 'San Francisco, California, United States',
      description: null,
    });

    assert.equal(entries[1]?.title, 'Director of Sales');
    assert.equal(entries[1]?.company, 'Groupon');
    assert.equal(entries[1]?.startDate, 'Aug 2015');
    assert.equal(entries[1]?.endDate, 'Dec 2020');
    assert.equal(entries[1]?.isCurrent, false);

    assert.equal(entries[2]?.title, 'Sales Manager (#1 Sales Hire)');
    assert.equal(entries[2]?.company, 'Weatlas.com');
    assert.equal(entries[2]?.startDate, 'Sep 2014');
    assert.equal(entries[2]?.endDate, 'Aug 2015');

    assert.equal(
      entries[3]?.title,
      'Back Office Coordinator & Loyalty program specialist',
    );
    assert.equal(entries[3]?.company, 'Hyatt Hotels Corporation');
    assert.equal(entries[3]?.startDate, 'Mar 2013');
    assert.equal(entries[3]?.endDate, 'Aug 2014');
  });

  it('never uses section heading as title or summary as company', () => {
    const entries = parseExperienceEntriesFromRawText(JULIA_EXPERIENCE_RAW_FULL);
    for (const e of entries) {
      assert.doesNotMatch(e.title ?? '', /experience$/i);
      assert.doesNotMatch(e.company ?? '', /has worked for/i);
    }
  });
});

describe('mergeSearchCardWithFullProfile — Julia title/company', () => {
  it('preserves search-card title/company over experience section chrome', () => {
    const merged = mergeSearchCardWithFullProfile(
      {
        name: 'Julia Chimisova',
        title: 'Founder',
        company: 'Lavendo',
        profileUrl: 'https://example.com/julia',
      },
      {
        title: "Julia's experience",
        company:
          'Julia has worked for 4 different companies over their professional career',
        experience: JULIA_EXPERIENCE_RAW_FULL,
        experienceEntries: parseExperienceEntriesFromRawText(
          JULIA_EXPERIENCE_RAW_FULL,
        ),
      },
    );
    assert.equal(merged.title, 'Founder');
    assert.equal(merged.company, 'Lavendo');
    assert.equal(merged.experienceEntries?.[0]?.title, 'Founder');
    assert.equal(merged.experienceEntries?.[0]?.company, 'Lavendo');
  });
});
