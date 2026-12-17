/**
 * @deprecated use lead-actions-overflow-menu.ts — kept for import stability.
 */
export {
  findLeadActionsOverflowButton as findHeaderOverflowMenuButton,
  findLeadActionsOverflowButtonInOpenPanel,
  LEAD_ACTIONS_OVERFLOW_ARIA_LABEL,
  LEAD_ACTIONS_OVERFLOW_SELECTOR,
  readLeadNameFromOpenPanel,
} from './lead-actions-overflow-menu';

import { findLeadPanelRoot } from './lead-panel';
import { findLeadProfileHeader } from './lead-panel-profile-header';
import {
  findLeadActionsOverflowButton,
  LEAD_ACTIONS_OVERFLOW_SELECTOR,
} from './lead-actions-overflow-menu';

export interface ProfileHeaderEllipsisDebug {
  leadProfilePanelFound: boolean;
  overflowButtonFound: boolean;
  abortReason: string | null;
}

export interface ProfileHeaderEllipsisSelection {
  panel: Element;
  header: Element | null;
  ellipsisButton: HTMLButtonElement;
  debug: ProfileHeaderEllipsisDebug;
}

export function selectProfileHeaderEllipsisFromPanel(
  panel: Element,
):
  | { ok: true; selection: ProfileHeaderEllipsisSelection }
  | { ok: false; debug: ProfileHeaderEllipsisDebug; error: string } {
  const debug: ProfileHeaderEllipsisDebug = {
    leadProfilePanelFound: true,
    overflowButtonFound: false,
    abortReason: null,
  };

  const button = findLeadActionsOverflowButton(panel);
  if (!button) {
    debug.abortReason = 'SN overflow button not in panel';
    return {
      ok: false,
      debug,
      error: `Could not find ${LEAD_ACTIONS_OVERFLOW_SELECTOR} in open lead panel.`,
    };
  }
  debug.overflowButtonFound = true;

  return {
    ok: true,
    selection: {
      panel,
      header: findLeadProfileHeader(panel),
      ellipsisButton: button,
      debug,
    },
  };
}

export function selectProfileHeaderEllipsis():
  | { ok: true; selection: ProfileHeaderEllipsisSelection }
  | { ok: false; debug: ProfileHeaderEllipsisDebug; error: string } {
  const debug: ProfileHeaderEllipsisDebug = {
    leadProfilePanelFound: false,
    overflowButtonFound: false,
    abortReason: null,
  };

  const panel = findLeadPanelRoot();
  if (!panel) {
    debug.abortReason = 'No lead profile panel';
    return { ok: false, debug, error: 'No Sales Navigator lead profile panel is open.' };
  }

  return selectProfileHeaderEllipsisFromPanel(panel);
}
