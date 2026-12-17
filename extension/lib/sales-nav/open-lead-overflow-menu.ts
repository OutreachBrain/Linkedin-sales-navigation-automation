import {
  clickLeadActionsOverflowButton,
  findLeadActionsOverflowButtonInOpenPanel,
} from './lead-actions-overflow-menu';
import { findLeadPanelRoot } from './lead-panel';
import { waitForLinkedInMemberUrlFromOpenOverflow } from './view-linkedin-profile-anchor';

export function closeLeadOverflowMenus(): void {
  document.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
  );
}

export async function openLeadProfileOverflowMenu(): Promise<{
  panel: Element;
  menuRoot: Element;
  moreButton: HTMLButtonElement;
  linkedinUrl: string | null;
} | null> {
  const panel = findLeadPanelRoot();
  const moreBtn = findLeadActionsOverflowButtonInOpenPanel();
  if (!panel || !moreBtn) return null;

  await clickLeadActionsOverflowButton(moreBtn);
  const extracted = await waitForLinkedInMemberUrlFromOpenOverflow(
    panel.ownerDocument,
    2000,
    150,
  );
  if (!extracted.normalizedLinkedInUrl) {
    closeLeadOverflowMenus();
    return null;
  }

  const menuRoot =
    extracted.anchor?.closest('[role="menu"], .artdeco-dropdown__content') ??
    extracted.anchor ??
    panel;

  return {
    panel,
    menuRoot,
    moreButton: moreBtn,
    linkedinUrl: extracted.normalizedLinkedInUrl,
  };
}

/** @deprecated menu container lookup; anchor-based extraction is authoritative. */
export function findMenuForOverflowButton(
  _button: HTMLButtonElement,
  _panel: Element,
): Element | null {
  return null;
}
