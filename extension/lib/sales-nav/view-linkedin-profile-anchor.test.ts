import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseHTML } from 'linkedom';
import {
  findViewLinkedInProfileAnchor,
  findViewLinkedInProfileAnchors,
  memberUrlFromViewLinkedInAnchor,
  waitForLinkedInMemberUrlFromOpenOverflow,
  waitForViewLinkedInProfileAnchor,
} from './view-linkedin-profile-anchor';

function mockVisible(el: Element): void {
  (el as HTMLElement).getBoundingClientRect = () =>
    ({
      width: 120,
      height: 24,
      top: 0,
      left: 0,
      right: 120,
      bottom: 24,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    }) as DOMRect;
}

describe('view linkedin profile anchor', () => {
  it('finds visible global /in/ anchor without menu container id', () => {
    const { document } = parseHTML(`
      <body>
        <a href="https://www.linkedin.com/in/hidden/" style="display:none">View LinkedIn profile</a>
        <a id="ember403" class="ember-view _item_1xnv7i" href="https://www.linkedin.com/in/sarah-agee" target="_blank">
          <div><div>View LinkedIn profile</div></div>
        </a>
      </body>
    `);
    const sarah = document.querySelector('a[href*="sarah-agee"]')!;
    mockVisible(sarah);
    const anchors = findViewLinkedInProfileAnchors(document);
    assert.equal(anchors.length, 1);
    assert.match(anchors[0]!.href, /sarah-agee/);

    const picked = findViewLinkedInProfileAnchor(document)!;
    const url = memberUrlFromViewLinkedInAnchor(picked);
    assert.equal(url.anchorText, 'View LinkedIn profile');
    assert.equal(url.rawHref, 'https://www.linkedin.com/in/sarah-agee');
    assert.equal(url.normalizedLinkedInUrl, 'https://www.linkedin.com/in/sarah-agee/');
  });

  it('waitForViewLinkedInProfileAnchor resolves when anchor appears later', async () => {
    const { document } = parseHTML(`<body></body>`);
    const promise = waitForViewLinkedInProfileAnchor(document, 800, 40);
    setTimeout(() => {
      document.body!.innerHTML = `
        <a href="https://www.linkedin.com/in/sarah-agee">
          <div>View LinkedIn profile</div>
        </a>
      `;
      mockVisible(document.querySelector('a')!);
    }, 100);
    const hit = await promise;
    assert.ok(hit.anchor);
    assert.equal(hit.allMatchingCount, 1);
    assert.ok(hit.waitedMs >= 0);
  });

  it('waitForLinkedInMemberUrlFromOpenOverflow prefers anchor over copy fallback', async () => {
    const { document } = parseHTML(`
      <body>
        <a href="https://www.linkedin.com/in/sarah-agee/?trk=sn">
          View LinkedIn profile
        </a>
      </body>
    `);
    mockVisible(document.querySelector('a')!);
    const hit = await waitForLinkedInMemberUrlFromOpenOverflow(document, 500, 50);
    assert.equal(hit.source, 'view-linkedin-profile-anchor');
    assert.equal(hit.normalizedLinkedInUrl, 'https://www.linkedin.com/in/sarah-agee/');
  });
});
