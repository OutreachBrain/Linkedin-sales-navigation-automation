import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseHTML } from 'linkedom';
import {
  parseDateRange,
  parseExperienceEntriesFromPanel,
} from './experience-entries';

describe('parseDateRange', () => {
  it('marks Jul 2021–Present as current', () => {
    const d = parseDateRange('Jul 2021–Present');
    assert.equal(d.isCurrent, true);
    assert.equal(d.startDate, 'Jul 2021');
    assert.equal(d.endDate, null);
  });
});

describe('parseExperienceEntriesFromPanel', () => {
  it('parses multiple current roles with descriptions', () => {
    const { document } = parseHTML(`
      <div id="fixture">
        <div data-sn-view-name="lead-experience">
          <ul>
            <li class="artdeco-list__item">
              <span data-anonymize="position-title">Executive Search Consultant</span>
              <span data-anonymize="company-name">Side Gig LLC</span>
              <span data-anonymize="date-range">2023 – Present</span>
            </li>
            <li class="artdeco-list__item">
              <span data-anonymize="position-title">Founder</span>
              <span data-anonymize="company-name">Apex Staffing Agency</span>
              <span data-anonymize="date-range">2018 – Present</span>
              <div data-anonymize="position-body">Full-service staffing and recruiting agency.</div>
            </li>
          </ul>
        </div>
      </div>
    `);
    const panel = document.querySelector('#fixture')!;
    const entries = parseExperienceEntriesFromPanel(panel);
    assert.equal(entries.length, 2);
    const founder = entries.find((e) => e.title === 'Founder');
    assert.ok(founder?.isCurrent);
    assert.match(founder?.description ?? '', /recruiting agency/i);
  });

  it('parses Julia-style grouped company + nested role', () => {
    const { document } = parseHTML(`
      <div id="fixture">
        <div data-sn-view-name="lead-experience">
          <ul class="artdeco-list">
            <li class="artdeco-list__item">
              <span data-anonymize="company-name">Lavendo</span>
              <ul>
                <li>
                  <span data-anonymize="position-title">Founder</span>
                  <span data-anonymize="date-range">Jul 2021–Present</span>
                  <span data-anonymize="location">San Francisco, California, United States</span>
                </li>
              </ul>
            </li>
          </ul>
        </div>
      </div>
    `);
    const panel = document.querySelector('#fixture')!;
    const entries = parseExperienceEntriesFromPanel(panel);
    assert.equal(entries.length, 1);
    assert.deepEqual(entries[0], {
      title: 'Founder',
      company: 'Lavendo',
      startDate: 'Jul 2021',
      endDate: null,
      isCurrent: true,
      location: 'San Francisco, California, United States',
      description: null,
    });
  });
});
