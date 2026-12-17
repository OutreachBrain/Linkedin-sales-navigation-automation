import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseHTML } from 'linkedom';
import {
  cleanAboutTextFromContainer,
  expandAboutSection,
  extractAboutFromLeadPanel,
  findAboutSection,
  findAboutShowMoreButton,
  getAboutText,
  waitForAboutExpansion,
} from './about-section-extract';

function panel(html: string): Element {
  const { document } = parseHTML(html);
  return document.getElementById('panel')!;
}

describe('about section extract', () => {
  it('1 — About without Show more', () => {
    const root = panel(`
      <div id="panel">
        <section data-sn-view-name="lead-about">
          <h2>About</h2>
          <div data-anonymize="about">Full bio with no truncation.</div>
        </section>
      </div>
    `);
    assert.equal(findAboutShowMoreButton(findAboutSection(root)!), null);
    const about = extractAboutFromLeadPanel(root);
    assert.equal(about, 'Full bio with no truncation.');
  });

  it('2 — finds button[data-test-expand-button] in About only', () => {
    const root = panel(`
      <div id="panel">
        <section data-sn-view-name="lead-about">
          <h2>About</h2>
          <div data-anonymize="about">Short teaser…</div>
          <button type="button" data-test-expand-button="">… <span class="button-text">Show more</span></button>
        </section>
      </div>
    `);
    const section = findAboutSection(root)!;
    assert.ok(findAboutShowMoreButton(section));
  });

  it('3 — expand click grows About text', async () => {
    const { document } = parseHTML(`
      <div id="panel">
        <section data-sn-view-name="lead-about">
          <h2>About</h2>
          <div id="about-body" data-anonymize="about">I help companies recruit senior…</div>
          <button id="about-expand" type="button" data-test-expand-button="">Show more</button>
        </section>
      </div>
    `);
    const root = document.getElementById('panel')!;
    const body = document.getElementById('about-body')!;
    document.getElementById('about-expand')!.addEventListener('click', () => {
      body.textContent =
        'I help companies recruit senior leaders.\n\nSecond paragraph with more detail.';
    });
    await expandAboutSection(root);
    const about = extractAboutFromLeadPanel(root);
    assert.match(about ?? '', /Second paragraph/);
    assert.doesNotMatch(about ?? '', /Show more/i);
  });

  it('4 — delayed expansion via MutationObserver wait', async () => {
    const { document } = parseHTML(`
      <div id="panel">
        <section data-sn-view-name="lead-about">
          <h2>About</h2>
          <div id="delayed-about" data-anonymize="about">Truncated…</div>
          <button id="delayed-btn" data-test-expand-button="">Show more</button>
        </section>
      </div>
    `);
    const root = document.getElementById('panel')!;
    const body = document.getElementById('delayed-about')!;
    const section = findAboutSection(root)!;
    document.getElementById('delayed-btn')!.addEventListener('click', () => {
      setTimeout(() => {
        body.textContent = 'Truncated… plus a much longer expanded biography section.';
      }, 150);
    });
    const before = getAboutText(section);
    document.getElementById('delayed-btn')!.click();
    await waitForAboutExpansion(section as HTMLElement, before, 2000);
    assert.ok(getAboutText(section).length > before.length);
  });

  it('5 — multiple Show more on page; About expand only touches About', async () => {
    const { document } = parseHTML(`
      <div id="panel">
        <section data-sn-view-name="lead-about">
          <h2>About</h2>
          <div id="a-body" data-anonymize="about">Teaser…</div>
          <button id="a-btn" data-test-expand-button="">Show more</button>
        </section>
        <section data-sn-view-name="lead-experience">
          <h2>Experience</h2>
          <button id="exp-btn" data-test-expand-button="">Show more</button>
        </section>
      </div>
    `);
    const root = document.getElementById('panel')!;
    let expClicked = false;
    document.getElementById('exp-btn')!.addEventListener('click', () => {
      expClicked = true;
    });
    document.getElementById('a-btn')!.addEventListener('click', () => {
      document.getElementById('a-body')!.textContent = 'Teaser… expanded about copy.';
    });
    await expandAboutSection(root);
    assert.equal(expClicked, false);
    assert.match(extractAboutFromLeadPanel(root) ?? '', /expanded about/);
  });

  it('6 — Experience Show more is not selected by About button finder', () => {
    const root = panel(`
      <div id="panel">
        <section data-sn-view-name="lead-about">
          <h2>About</h2>
          <div data-anonymize="about">No button here.</div>
        </section>
        <section><h2>Experience</h2>
          <button data-test-expand-button="">Show more</button>
        </section>
      </div>
    `);
    assert.equal(findAboutShowMoreButton(findAboutSection(root)!), null);
  });

  it('7 — Show more button disappears after expansion', async () => {
    const { document } = parseHTML(`
      <div id="panel">
        <section data-sn-view-name="lead-about">
          <h2>About</h2>
          <div data-anonymize="about">Line…</div>
          <button id="rm-btn" data-test-expand-button="">Show more</button>
        </section>
      </div>
    `);
    const root = document.getElementById('panel')!;
    const btn = document.getElementById('rm-btn')!;
    btn.addEventListener('click', () => btn.remove());
    await expandAboutSection(root);
    assert.equal(findAboutShowMoreButton(findAboutSection(root)!), null);
  });

  it('8 — button becomes Show less after expansion', async () => {
    const { document } = parseHTML(`
      <div id="panel">
        <section data-sn-view-name="lead-about">
          <h2>About</h2>
          <div id="less-body" data-anonymize="about">Short…</div>
          <button id="less-btn" data-test-expand-button="">Show more</button>
        </section>
      </div>
    `);
    const root = document.getElementById('panel')!;
    const btn = document.getElementById('less-btn')!;
    btn.addEventListener('click', () => {
      document.getElementById('less-body')!.textContent = 'Short… now longer text.';
      btn.innerHTML = '<span class="button-text">Show less</span>';
    });
    await expandAboutSection(root);
    const label = (btn.textContent ?? '').toLowerCase();
    assert.ok(label.includes('show less'));
  });

  it('9 — About field excludes UI chrome', () => {
    const { document } = parseHTML(`
      <div id="panel">
        <section data-sn-view-name="lead-about">
          <h2>About</h2>
          <div data-anonymize="about">
            Profile paragraph one.
            <button data-test-expand-button=""><span class="button-text">Show more</span></button>
          </div>
        </section>
      </div>
    `);
    const root = document.getElementById('panel')!;
    const container = document.querySelector('[data-anonymize="about"]') as HTMLElement;
    const cleaned = cleanAboutTextFromContainer(container);
    assert.match(cleaned, /Profile paragraph one/);
    assert.doesNotMatch(cleaned, /Show more/i);
    assert.doesNotMatch(cleaned, /Show less/i);
    const extracted = extractAboutFromLeadPanel(root);
    assert.doesNotMatch(extracted ?? '', /Show more/i);
  });
});
