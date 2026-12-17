import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseHTML } from 'linkedom';
import {
  inspectViewLinkedInProfileMenuItem,
  listVisibleMenuItemLabels,
  menuLooksLikeLeadProfileMenu,
} from './linkedin-url-menu-inspect';
import { findLeadProfileMenuGlobally } from './wait-for-lead-profile-menu';

describe('LinkedIn URL capture debug (DOM)', () => {
  it('findLeadProfileMenuGlobally finds portaled menu with required items', () => {
    const { document } = parseHTML(`
      <div id="lead-menu" role="menu">
        <div role="menuitem">View Profile</div>
        <div role="menuitem">Add note</div>
        <div role="menuitem">View LinkedIn profile</div>
        <div role="menuitem">Copy LinkedIn.com URL</div>
      </div>
    `);
    const hit = findLeadProfileMenuGlobally(document);
    assert.equal(hit.menu?.id, 'lead-menu');
    assert.equal(hit.profileMenuOpened, true);
    assert.equal(menuLooksLikeLeadProfileMenu(hit.labels), true);
  });

  it('inspectViewLinkedInProfileMenuItem reads nested /in/ href', () => {
    const { document } = parseHTML(`
      <div role="menu">
        <div role="menuitem">
          View LinkedIn profile
          <a href="https://www.linkedin.com/in/tim-gandee/?trk=sn">link</a>
        </div>
      </div>
    `);
    const menu = document.querySelector('[role="menu"]')!;
    const labels = listVisibleMenuItemLabels(menu);
    assert.equal(labels.some((l) => l.includes('View LinkedIn profile')), true);
    const view = inspectViewLinkedInProfileMenuItem(menu);
    assert.equal(view?.normalizedLinkedInUrl, 'https://www.linkedin.com/in/tim-gandee/');
  });
});
