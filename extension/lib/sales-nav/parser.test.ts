import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';
import { parseHTML } from 'linkedom';
import {
  cleanAboutPreviewText,
  extractVisibleAboutPreview,
} from './about-preview.js';
import { extractSearchCardCurrentRoles } from './current-roles.js';
import { normalizeProspectForApi } from '../normalize-prospect.js';
import { parseRowElement } from './parser.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DAVID_FIXTURE = readFileSync(
  join(__dirname, 'fixtures/david-hampton-sn-card.html'),
  'utf8',
);

const DAVID_ABOUT =
  "I'm the Founder & CEO of Hampton Strategies, an exe…";

function rowFromHtml(html: string): Element {
  const { document } = parseHTML(`<div id="fixture">${html.trim()}</div>`);
  const row = document.querySelector('#fixture > *');
  assert.ok(row, 'expected fixture root element');
  return row;
}

describe('cleanAboutPreviewText', () => {
  it('strips About label and Show more', () => {
    assert.equal(
      cleanAboutPreviewText(
        "About: I'm the Founder & CEO of Hampton Strategies, an exe… Show more",
      ),
      DAVID_ABOUT,
    );
  });
});

describe('extractVisibleAboutPreview', () => {
  it('captures truncated About preview verbatim', () => {
    const row = rowFromHtml(`
      <div data-x-search-result="LEAD">
        <span class="entity-result__primary-subtitle">Founder & CEO @ Hampton Strategies</span>
        <div class="result-lockup__summary">I'm the Founder &amp; CEO of Hampton Strategies, an exe…</div>
      </div>
    `);
    const headline = 'Founder & CEO @ Hampton Strategies';
    const about = extractVisibleAboutPreview(row, headline);
    assert.equal(about, DAVID_ABOUT);
  });

  it('captures About: label + Show more UI pattern', () => {
    const row = rowFromHtml(`
      <div data-x-search-result="LEAD">
        <span data-anonymize="title">Founding Member</span>
        <div data-view-name="search-results-lead-about-preview">
          <span>About:</span>
          <span>I'm the Founder &amp; CEO of Hampton Strategies, an exe…</span>
          <button>Show more</button>
        </div>
      </div>
    `);
    assert.equal(extractVisibleAboutPreview(row, ''), DAVID_ABOUT);
  });

  it('returns undefined when About is absent', () => {
    const row = rowFromHtml(`
      <div data-x-search-result="LEAD">
        <span data-anonymize="title">CEO</span>
      </div>
    `);
    assert.equal(extractVisibleAboutPreview(row, 'CEO'), undefined);
  });
});

describe('extractSearchCardCurrentRoles', () => {
  it('collects structured role lines only', () => {
    const row = rowFromHtml(`
      <div data-x-search-result="LEAD">
        <div data-anonymize="title">Founding Member | Venture Partner (Advisory)</div>
        <a data-anonymize="company-name">Syelo Ventures</a>
      </div>
    `);
    const roles = extractSearchCardCurrentRoles(row);
    assert.ok(
      roles.some((r) =>
        r.raw.includes('Founding Member | Venture Partner (Advisory)'),
      ),
    );
    assert.ok(roles.some((r) => r.company === 'Syelo Ventures'));
  });

  it('does not treat About prose as a structured role', () => {
    const row = rowFromHtml(DAVID_FIXTURE);
    const roles = extractSearchCardCurrentRoles(row);
    assert.ok(
      !roles.some((r) => r.raw.includes('Hampton Strategies, an exe')),
    );
  });
});

describe('David Hampton Jr. search card regression', () => {
  it('parseRowElement matches expected normalized fields', () => {
    const row = rowFromHtml(DAVID_FIXTURE);
    const snippet = parseRowElement(row);
    assert.ok(snippet);

    assert.equal(snippet!.name, 'David Hampton, Jr.');
    assert.equal(snippet!.about, DAVID_ABOUT);
    assert.equal(
      snippet!.title,
      'Founding Member | Venture Partner (Advisory)',
    );
    assert.equal(snippet!.company, 'Syelo Ventures');

    const apiBody = normalizeProspectForApi(snippet!);
    assert.equal(apiBody.about, DAVID_ABOUT);
    assert.equal(apiBody.name, 'David Hampton, Jr.');
    assert.equal(
      apiBody.title,
      'Founding Member | Venture Partner (Advisory)',
    );
    assert.equal(apiBody.company, 'Syelo Ventures');
  });
});
