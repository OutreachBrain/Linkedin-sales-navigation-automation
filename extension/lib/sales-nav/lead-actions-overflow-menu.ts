import { findLeadPanelRoot } from './lead-panel';
import { readLeadNameFromPanel } from './lead-panel-profile-header';
import {
  inspectCopyLinkedInUrlMenuItem,
  inspectViewLinkedInProfileMenuItem,
  listVisibleMenuItemLabels,
} from './linkedin-url-menu-inspect';
import { normalizeLinkedInMemberUrl } from './linkedin-member-url';
import { simulateUserLikeClick } from './simulate-user-click';
import {
  findLeadProfileMenuGlobally,
  profileActionMenuVerified,
} from './wait-for-lead-profile-menu';

export const LEAD_ACTIONS_OVERFLOW_SELECTOR =
  'button[data-x--lead-actions-bar-overflow-menu]';

export const LEAD_ACTIONS_OVERFLOW_ARIA_LABEL = 'Open actions overflow menu';

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function isVisible(el: Element): boolean {
  const view = el.ownerDocument.defaultView;
  if (view && typeof view.getComputedStyle === 'function') {
    const style = view.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
  }
  const rect = el.getBoundingClientRect();
  if (rect.width >= 4 && rect.height >= 4) return true;
  return rect.width === 0 && rect.height === 0;
}

export function isValidLeadActionsOverflowButton(btn: Element): btn is HTMLButtonElement {
  if (btn.tagName !== 'BUTTON') return false;
  if (!btn.hasAttribute('data-x--lead-actions-bar-overflow-menu')) return false;
  if (btn.getAttribute('aria-label') !== LEAD_ACTIONS_OVERFLOW_ARIA_LABEL) return false;
  if (btn.getAttribute('aria-haspopup') !== 'true') return false;
  return isVisible(btn);
}

/** SN profile … menu trigger scoped to the open lead panel. */
export function findLeadActionsOverflowButton(panel: Element): HTMLButtonElement | null {
  for (const el of panel.querySelectorAll(LEAD_ACTIONS_OVERFLOW_SELECTOR)) {
    if (isValidLeadActionsOverflowButton(el)) return el;
  }
  return null;
}

export function findLeadActionsOverflowButtonInOpenPanel(): HTMLButtonElement | null {
  const panel = findLeadPanelRoot();
  if (!panel) return null;
  return findLeadActionsOverflowButton(panel);
}

export type OverflowClickMethod = 'native-click' | 'native-click+pointer-sequence';

export async function clickLeadActionsOverflowButton(
  button: HTMLButtonElement,
): Promise<OverflowClickMethod> {
  button.click();
  await sleep(120);
  if (button.getAttribute('aria-expanded') === 'true') {
    return 'native-click';
  }
  simulateUserLikeClick(button, { alsoNativeClick: false });
  await sleep(120);
  return 'native-click+pointer-sequence';
}

export async function waitForControlledOverflowMenu(
  button: HTMLButtonElement,
  timeoutMs = 2000,
  pollMs = 150,
): Promise<{
  menu: Element | null;
  labels: string[];
  controlledMenuFound: boolean;
  profileMenuVerified: boolean;
  foundVia: string;
  ariaExpandedAfter: string | null;
  waitedMs: number;
}> {
  const doc = button.ownerDocument;
  const menuId = button.getAttribute('aria-controls');
  const started = Date.now();

  const finish = (): {
    menu: Element | null;
    labels: string[];
    controlledMenuFound: boolean;
    profileMenuVerified: boolean;
    foundVia: string;
    ariaExpandedAfter: string | null;
    waitedMs: number;
  } => {
    const ariaExpandedAfter = button.getAttribute('aria-expanded');
    if (menuId) {
      const controlled = doc.getElementById(menuId);
      if (controlled && isVisible(controlled)) {
        const labels = listVisibleMenuItemLabels(controlled);
        const verified = profileActionMenuVerified(labels);
        if (verified || labels.some((l) => l.toLowerCase().includes('view linkedin profile'))) {
          return {
            menu: controlled,
            labels,
            controlledMenuFound: true,
            profileMenuVerified: verified,
            foundVia: `aria-controls#${menuId}`,
            ariaExpandedAfter,
            waitedMs: Date.now() - started,
          };
        }
      }
    }

    const global = findLeadProfileMenuGlobally(doc);
    if (global.menu) {
      return {
        menu: global.menu,
        labels: global.labels,
        controlledMenuFound: Boolean(menuId && doc.getElementById(menuId)),
        profileMenuVerified: global.profileMenuOpened,
        foundVia: global.foundVia,
        ariaExpandedAfter,
        waitedMs: Date.now() - started,
      };
    }

    return {
      menu: null,
      labels: [],
      controlledMenuFound: false,
      profileMenuVerified: false,
      foundVia: 'none',
      ariaExpandedAfter,
      waitedMs: Date.now() - started,
    };
  };

  while (Date.now() - started < timeoutMs) {
    if (button.getAttribute('aria-expanded') === 'true') {
      const hit = finish();
      if (hit.menu) return hit;
    }
    if (menuId) {
      const controlled = doc.getElementById(menuId);
      if (controlled && isVisible(controlled)) {
        const labels = listVisibleMenuItemLabels(controlled);
        if (labels.length > 0) {
          const hit = finish();
          if (hit.menu) return hit;
        }
      }
    }
    await sleep(pollMs);
  }

  return finish();
}

export function extractLinkedInUrlFromOverflowMenu(menu: Element): {
  rawHref: string | null;
  normalizedLinkedInUrl: string | null;
  viewItem: ReturnType<typeof inspectViewLinkedInProfileMenuItem>;
  copyItem: ReturnType<typeof inspectCopyLinkedInUrlMenuItem>;
} {
  const viewItem = inspectViewLinkedInProfileMenuItem(menu);
  const copyItem = inspectCopyLinkedInUrlMenuItem(menu);

  let normalized = viewItem?.normalizedLinkedInUrl ?? null;
  let rawHref = viewItem?.rawHref ?? viewItem?.nestedAnchorHref ?? null;

  if (!normalized && copyItem?.normalizedLinkedInUrl) {
    normalized = copyItem.normalizedLinkedInUrl;
    rawHref = copyItem.rawHref ?? rawHref;
  }
  if (!normalized && rawHref) {
    normalized = normalizeLinkedInMemberUrl(rawHref);
  }

  return { rawHref, normalizedLinkedInUrl: normalized, viewItem, copyItem };
}

export function readLeadNameFromOpenPanel(): string | null {
  const panel = findLeadPanelRoot();
  if (!panel) return null;
  return readLeadNameFromPanel(panel);
}
