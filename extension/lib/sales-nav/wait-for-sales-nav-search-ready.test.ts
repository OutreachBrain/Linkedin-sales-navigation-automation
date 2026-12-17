import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseHTML } from 'linkedom';
import {
  assessSalesNavSearchReadiness,
  hasSearchResultsContainer,
  readinessFailureReason,
  waitForSalesNavSearchReady,
} from './wait-for-sales-nav-search-ready';

const SEARCH_URL = 'https://www.linkedin.com/sales/search/people?query=test';

function cardHtml(id: string): string {
  return `
    <li data-x-search-result="LEAD">
      <a href="https://www.linkedin.com/sales/lead/${id},NAME_SEARCH,X">Name ${id}</a>
    </li>`;
}

describe('waitForSalesNavSearchReady', () => {
  it('1 — navigation complete before cards render → not ready', () => {
    const { document } = parseHTML(`
      <html><body>
        <div id="search-results-container"></div>
      </body></html>
    `);
    Object.defineProperty(document, 'defaultView', {
      value: { location: { href: SEARCH_URL } },
    });
    const snap = assessSalesNavSearchReadiness(document);
    assert.equal(snap.ready, false);
    assert.equal(snap.cardCount, 0);
    assert.equal(snap.containerFound, true);
  });

  it('2 — 0 cards initially then cards appear after delay', async () => {
    const { document } = parseHTML(`
      <html><body style="height:2000px">
        <div id="search-results-container" style="height:600px;overflow-y:auto">
          <ol class="search-results__result-list"></ol>
        </div>
      </body></html>
    `);
    Object.defineProperty(document, 'defaultView', {
      value: { location: { href: SEARCH_URL } },
    });
    const list = document.querySelector('ol')!;
    Object.defineProperty(
      document.querySelector('#search-results-container')!,
      'scrollHeight',
      { value: 1200, configurable: true },
    );
    Object.defineProperty(
      document.querySelector('#search-results-container')!,
      'clientHeight',
      { value: 600, configurable: true },
    );

    setTimeout(() => {
      list.innerHTML = cardHtml('A');
    }, 120);

    const result = await waitForSalesNavSearchReady(document, 3000);
    assert.equal(result.ready, true);
    assert.ok(result.cardCount >= 1);
    assert.ok(result.waitedMs >= 100);
  });

  it('3 — assess reflects missing URL', () => {
    const { document } = parseHTML(`<html><body></body></html>`);
    Object.defineProperty(document, 'defaultView', {
      value: { location: { href: 'https://www.linkedin.com/sales/home' } },
    });
    const snap = assessSalesNavSearchReadiness(document);
    assert.equal(snap.urlOk, false);
    assert.match(readinessFailureReason(snap)!, /people search URL/i);
  });

  it('4 — delayed SPA: container then cards', async () => {
    const { document } = parseHTML(`<html><body></body></html>`);
    Object.defineProperty(document, 'defaultView', {
      value: { location: { href: SEARCH_URL } },
    });
    setTimeout(() => {
      const div = document.createElement('div');
      div.id = 'search-results-container';
      div.innerHTML = `<ol>${cardHtml('SPA')}</ol>`;
      document.body.appendChild(div);
    }, 80);
    const result = await waitForSalesNavSearchReady(document, 4000);
    assert.equal(result.ready, true);
  });

  it('5 — readiness succeeds with scroll target', () => {
    const { document } = parseHTML(`
      <html><body style="height:3000px">
        <div id="search-results-container">
          <ol>${cardHtml('X')}</ol>
        </div>
      </body></html>
    `);
    Object.defineProperty(document, 'defaultView', {
      value: { location: { href: SEARCH_URL } },
    });
    const snap = assessSalesNavSearchReadiness(document);
    assert.equal(snap.ready, true);
    assert.equal(snap.scrollTargetFound, true);
  });

  it('6 — timeout snapshot is not page exhausted (still loading)', () => {
    const { document } = parseHTML(`
      <html><body><div id="search-results-container"></div></body></html>
    `);
    Object.defineProperty(document, 'defaultView', {
      value: { location: { href: SEARCH_URL } },
    });
    const snap = assessSalesNavSearchReadiness(document);
    assert.equal(snap.ready, false);
    assert.equal(snap.cardCount, 0);
    assert.notEqual(readinessFailureReason(snap), null);
  });

  it('7 — hasSearchResultsContainer detects lead row without root id', () => {
    const { document } = parseHTML(`
      <html><body>${cardHtml('Z')}</body></html>
    `);
    assert.equal(hasSearchResultsContainer(document), true);
  });
});
