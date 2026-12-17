import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseHTML } from 'linkedom';
import {
  extractLatestExperience,
  extractLatestExperienceFromLeadPanel,
  findDateRangeInEntry,
  findExperienceSection,
  isGroupedCompanyEntry,
  waitForExperienceEntries,
} from './latest-experience-extract';

function experiencePanel(html: string): Element {
  const { document } = parseHTML(html);
  return document.getElementById('panel')!;
}

describe('latest experience extract', () => {
  it('1 — standard single-role entry (SCALRR)', async () => {
    const panel = experiencePanel(`
      <div id="panel">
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
    const latest = await extractLatestExperienceFromLeadPanel(panel);
    assert.deepEqual(latest, {
      title: 'Co-Founder & Executive Recruiter',
      company: 'SCALRR',
      date: 'Feb 2023–Present',
      description: null,
    });
  });

  it('2 — grouped company with nested roles (adidas)', async () => {
    const panel = experiencePanel(`
      <div id="panel">
        <section>
          <h2>Experience</h2>
          <ul>
            <li>
              <h2 data-anonymize="company-name">adidas</h2>
              <ul>
                <li>
                  <h3 data-anonymize="job-title">Senior Director of Recruiting &amp; Talent Operations</h3>
                  <span>Sep 2016–Mar 2018</span>
                </li>
                <li>
                  <h3 data-anonymize="job-title">Director of Recruiting Operations</h3>
                  <span>Jan 2014–Aug 2016</span>
                </li>
              </ul>
            </li>
          </ul>
        </section>
      </div>
    `);
    const latest = await extractLatestExperienceFromLeadPanel(panel);
    assert.equal(latest?.title, 'Senior Director of Recruiting & Talent Operations');
    assert.equal(latest?.company, 'adidas');
    assert.equal(latest?.date, 'Sep 2016–Mar 2018');
    assert.equal(latest?.description, null);
  });

  it('3 — multiple top-level roles uses first displayed', async () => {
    const panel = experiencePanel(`
      <div id="panel">
        <section><h2>Experience</h2>
          <ul>
            <li>
              <h2 data-anonymize="job-title">Role A</h2>
              <p data-anonymize="company-name">Co A</p>
              <span>2024–Present</span>
            </li>
            <li>
              <h2 data-anonymize="job-title">Role B</h2>
              <p data-anonymize="company-name">Co B</p>
              <span>2022–2023</span>
            </li>
          </ul>
        </section>
      </div>
    `);
    const latest = await extractLatestExperienceFromLeadPanel(panel);
    assert.equal(latest?.title, 'Role A');
    assert.equal(latest?.company, 'Co A');
  });

  it('4 — missing description', async () => {
    const panel = experiencePanel(`
      <div id="panel">
        <section><h2>Experience</h2>
          <ul>
            <li>
              <h2 data-anonymize="job-title">VP Sales</h2>
              <p data-anonymize="company-name">Beta</p>
              <span>2020–2022</span>
            </li>
          </ul>
        </section>
      </div>
    `);
    const latest = await extractLatestExperienceFromLeadPanel(panel);
    assert.equal(latest?.description, null);
  });

  it('5 — description present on role', async () => {
    const panel = experiencePanel(`
      <div id="panel">
        <section><h2>Experience</h2>
          <ul>
            <li>
              <h2 data-anonymize="job-title">Director</h2>
              <p data-anonymize="company-name">Gamma</p>
              <span>2019–2021</span>
              <div data-anonymize="position-body">Owned pipeline generation across EMEA.</div>
            </li>
          </ul>
        </section>
      </div>
    `);
    const latest = await extractLatestExperienceFromLeadPanel(panel);
    assert.match(latest?.description ?? '', /pipeline generation/);
  });

  it('6 — date + duration on same line', () => {
    const { document } = parseHTML(`<p><span>Feb 2023–Present</span> 3 yrs 9 mos</p>`);
    const p = document.querySelector('p')!;
    assert.equal(findDateRangeInEntry(p), 'Feb 2023–Present');
  });

  it('7 — delayed Experience DOM rendering', async () => {
    const { document } = parseHTML(`
      <div id="panel">
        <section id="exp"><h2>Experience</h2><ul id="list"></ul></section>
      </div>
    `);
    const panel = document.getElementById('panel')!;
    const section = findExperienceSection(panel)!;
    const promise = waitForExperienceEntries(section, 800, 40);
    setTimeout(() => {
      document.getElementById('list')!.innerHTML = `
        <li>
          <h2 data-anonymize="job-title">Late Role</h2>
          <p data-anonymize="company-name">Late Co</p>
          <span>2023–Present</span>
        </li>
      `;
    }, 100);
    assert.equal(await promise, true);
    const latest = extractLatestExperience(section);
    assert.equal(latest?.title, 'Late Role');
  });

  it('8 — skips old historical second entry', async () => {
    const panel = experiencePanel(`
      <div id="panel">
        <section><h2>Experience</h2>
          <ul>
            <li>
              <h2 data-anonymize="job-title">Current Role</h2>
              <p data-anonymize="company-name">Now Co</p>
              <span>2024–Present</span>
            </li>
            <li>
              <h2 data-anonymize="job-title">Old Role</h2>
              <p data-anonymize="company-name">Old Co</p>
              <span>2001–2005</span>
            </li>
          </ul>
        </section>
      </div>
    `);
    const latest = await extractLatestExperienceFromLeadPanel(panel);
    assert.equal(latest?.title, 'Current Role');
    assert.notEqual(latest?.title, 'Old Role');
  });

  it('detects grouped company entry', () => {
    const { document } = parseHTML(`
      <li>
        <h2 data-anonymize="company-name">adidas</h2>
        <ul><li><h3 data-anonymize="job-title">Director</h3></li></ul>
      </li>
    `);
    const li = document.querySelector('li')!;
    assert.equal(isGroupedCompanyEntry(li), true);
  });
});
