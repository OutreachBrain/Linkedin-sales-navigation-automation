import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseHTML } from 'linkedom';
import {
  extractLinkedInUrlFromOverflowMenu,
  waitForControlledOverflowMenu,
} from './lead-actions-overflow-menu';
import { waitForLinkedInMemberUrlFromOpenOverflow } from './view-linkedin-profile-anchor';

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

describe('controlled overflow menu', () => {
  it('resolves menu via aria-controls id', async () => {
    const { document } = parseHTML(`
      <button
        id="trigger"
        data-x--lead-actions-bar-overflow-menu=""
        aria-label="Open actions overflow menu"
        aria-controls="hue-menu-ember774"
        aria-expanded="true"
        aria-haspopup="true"
      ></button>
      <div id="hue-menu-ember774" role="menu">
        <div role="menuitem">View Profile</div>
        <div role="menuitem">Add note</div>
        <div role="menuitem">
          View LinkedIn profile
          <a href="https://www.linkedin.com/in/sarah-agee/?trk=sn">link</a>
        </div>
        <div role="menuitem">Copy LinkedIn.com URL</div>
      </div>
    `);
    const btn = document.getElementById('trigger') as HTMLButtonElement;
    const wait = await waitForControlledOverflowMenu(btn, 500, 50);
    assert.equal(wait.controlledMenuFound, true);
    assert.equal(wait.profileMenuVerified, true);
    assert.match(wait.foundVia, /aria-controls#hue-menu-ember774/);

    const extracted = extractLinkedInUrlFromOverflowMenu(wait.menu!);
    assert.equal(
      extracted.normalizedLinkedInUrl,
      'https://www.linkedin.com/in/sarah-agee/',
    );
  });

  it('document-wide anchor extraction succeeds without aria-controls menu id', async () => {
    const { document } = parseHTML(`
      <button
        id="trigger"
        data-x--lead-actions-bar-overflow-menu=""
        aria-label="Open actions overflow menu"
        aria-expanded="true"
        aria-haspopup="true"
      ></button>
      <a href="https://www.linkedin.com/in/sarah-agee" target="_blank">
        <div><div>View LinkedIn profile</div></div>
      </a>
    `);
    mockVisible(document.querySelector('a')!);
    const hit = await waitForLinkedInMemberUrlFromOpenOverflow(document, 500, 50);
    assert.equal(hit.source, 'view-linkedin-profile-anchor');
    assert.equal(hit.normalizedLinkedInUrl, 'https://www.linkedin.com/in/sarah-agee/');
  });
});
