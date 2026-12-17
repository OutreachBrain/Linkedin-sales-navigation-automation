import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseHTML } from 'linkedom';
import {
  isPaginationReached,
  paginationExistsInDom,
  readBuildPageSignals,
} from './pagination';

describe('pagination exists vs reached', () => {
  it('exists in DOM but far below viewport is not reached', () => {
    const { document } = parseHTML(`
      <html><body style="height:800px">
        <div id="search-results-container">
          <ol><li data-x-search-result="LEAD"><a href="https://www.linkedin.com/sales/lead/A,NAME_SEARCH,X">A</a></li></ol>
        </div>
        <nav class="artdeco-pagination" style="position:absolute;top:5000px">Pages</nav>
      </body></html>
    `);
    Object.defineProperty(document, 'defaultView', {
      value: {
        innerHeight: 800,
        location: {
          href: 'https://www.linkedin.com/sales/search/people?query=test',
        },
        getComputedStyle: () => ({
          display: 'block',
          visibility: 'visible',
        }),
      },
      configurable: true,
    });
    const pagination = document.querySelector('.artdeco-pagination')!;
    pagination.getBoundingClientRect = () =>
      ({
        top: 5000,
        bottom: 5050,
        left: 0,
        right: 100,
        width: 100,
        height: 50,
      }) as DOMRect;

    assert.equal(paginationExistsInDom(document), true);
    assert.equal(isPaginationReached(document), false);
    const signals = readBuildPageSignals(document);
    assert.equal(signals.paginationExists, true);
    assert.equal(signals.paginationReached, false);
  });

  it('pagination in viewport counts as reached', () => {
    const { document } = parseHTML(`
      <html><body>
        <div id="search-results-container">
          <ol><li data-x-search-result="LEAD"><a href="https://www.linkedin.com/sales/lead/A,NAME_SEARCH,X">A</a></li></ol>
        </div>
        <nav class="artdeco-pagination">Pages</nav>
      </body></html>
    `);
    Object.defineProperty(document, 'defaultView', {
      value: {
        innerHeight: 900,
        location: {
          href: 'https://www.linkedin.com/sales/search/people?query=test',
        },
        getComputedStyle: () => ({
          display: 'block',
          visibility: 'visible',
        }),
      },
      configurable: true,
    });
    const pagination = document.querySelector('.artdeco-pagination')!;
    pagination.getBoundingClientRect = () =>
      ({
        top: 700,
        bottom: 750,
        left: 0,
        right: 200,
        width: 200,
        height: 50,
      }) as DOMRect;

    assert.equal(isPaginationReached(document), true);
  });
});
