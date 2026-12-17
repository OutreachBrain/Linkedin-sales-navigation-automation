import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseHTML } from 'linkedom';
import {
  captureLeadViewport,
  leadsViewportChanged,
  rankProspectScrollContainers,
} from './scroll-search-results';

describe('rankProspectScrollContainers', () => {
  it('prefers inner scrollable ancestor of results list', () => {
    const { document } = parseHTML(`
      <html><body style="height:2000px">
        <div id="search-results-container" style="height:400px;overflow-y:auto">
          <ol class="search-results__result-list">
            <li data-x-search-result="LEAD">
              <a href="https://www.linkedin.com/sales/lead/A,NAME_SEARCH,X">A</a>
            </li>
            <li data-x-search-result="LEAD">
              <a href="https://www.linkedin.com/sales/lead/B,NAME_SEARCH,X">B</a>
            </li>
          </ol>
        </div>
      </body></html>
    `);
    const container = document.querySelector('#search-results-container')!;
    Object.defineProperty(container, 'scrollHeight', { value: 1200 });
    Object.defineProperty(container, 'clientHeight', { value: 400 });

    const ranked = rankProspectScrollContainers(document);
    assert.ok(ranked.length >= 1);
    assert.equal(ranked[0]?.id, 'search-results-container');
  });
});

describe('leadsViewportChanged', () => {
  it('detects lead identity change', () => {
    assert.equal(
      leadsViewportChanged(
        {
          count: 2,
          firstHref: 'https://www.linkedin.com/sales/lead/A',
          lastHref: 'https://www.linkedin.com/sales/lead/B',
          firstTop: 10,
          lastTop: 200,
        },
        {
          count: 2,
          firstHref: 'https://www.linkedin.com/sales/lead/C',
          lastHref: 'https://www.linkedin.com/sales/lead/D',
          firstTop: 10,
          lastTop: 200,
        },
      ),
      true,
    );
  });

  it('detects lead position change', () => {
    assert.equal(
      leadsViewportChanged(
        {
          count: 1,
          firstHref: 'https://www.linkedin.com/sales/lead/A',
          lastHref: 'https://www.linkedin.com/sales/lead/A',
          firstTop: 100,
          lastTop: 100,
        },
        {
          count: 1,
          firstHref: 'https://www.linkedin.com/sales/lead/A',
          lastHref: 'https://www.linkedin.com/sales/lead/A',
          firstTop: 20,
          lastTop: 20,
        },
      ),
      true,
    );
  });

  it('ignores tiny scrollTop-only style jitter', () => {
    assert.equal(
      leadsViewportChanged(
        {
          count: 1,
          firstHref: 'https://www.linkedin.com/sales/lead/A',
          lastHref: 'https://www.linkedin.com/sales/lead/A',
          firstTop: 100,
          lastTop: 100,
        },
        {
          count: 1,
          firstHref: 'https://www.linkedin.com/sales/lead/A',
          lastHref: 'https://www.linkedin.com/sales/lead/A',
          firstTop: 105,
          lastTop: 105,
        },
      ),
      false,
    );
  });
});

describe('captureLeadViewport', () => {
  it('returns empty when findLeadRows cannot run (no location)', () => {
    const { document } = parseHTML(`<html><body></body></html>`);
    const snap = captureLeadViewport(document);
    assert.equal(snap.count, 0);
  });
});
