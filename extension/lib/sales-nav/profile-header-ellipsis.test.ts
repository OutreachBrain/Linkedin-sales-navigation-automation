import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseHTML } from 'linkedom';
import {
  findLeadActionsOverflowButton,
  isValidLeadActionsOverflowButton,
  LEAD_ACTIONS_OVERFLOW_ARIA_LABEL,
} from './lead-actions-overflow-menu';
import { selectProfileHeaderEllipsisFromPanel } from './profile-header-ellipsis';

describe('lead actions overflow menu button', () => {
  it('selects button[data-x--lead-actions-bar-overflow-menu] in panel', () => {
    const { document } = parseHTML(`
      <aside data-sn-view-name="lead-panel">
        <h1 data-anonymize="person-name">Sarah Agee</h1>
        <button
          data-x--lead-actions-bar-overflow-menu=""
          aria-label="Open actions overflow menu"
          aria-controls="hue-menu-ember774"
          aria-expanded="false"
          aria-haspopup="true"
          type="button"
        >…</button>
        <section data-sn-view-name="lead-activity">
          <button aria-label="See more activity">More</button>
        </section>
      </aside>
    `);
    const panel = document.querySelector('aside')!;
    const btn = findLeadActionsOverflowButton(panel);
    assert.ok(btn);
    assert.equal(btn!.getAttribute('aria-controls'), 'hue-menu-ember774');
    assert.equal(isValidLeadActionsOverflowButton(btn!), true);

    const picked = selectProfileHeaderEllipsisFromPanel(panel);
    assert.equal(picked.ok, true);
    if (!picked.ok) return;
    assert.equal(
      picked.selection.ellipsisButton.getAttribute('aria-label'),
      LEAD_ACTIONS_OVERFLOW_ARIA_LABEL,
    );
  });

  it('rejects wrong aria-label on same attribute', () => {
    const { document } = parseHTML(`
      <aside data-sn-view-name="lead-panel">
        <button
          data-x--lead-actions-bar-overflow-menu=""
          aria-label="More actions"
          aria-haspopup="true"
        ></button>
      </aside>
    `);
    const panel = document.querySelector('aside')!;
    assert.equal(findLeadActionsOverflowButton(panel), null);
  });
});
