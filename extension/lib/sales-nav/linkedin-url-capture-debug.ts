import { highlightDevElement, sleepMs, truncateOuterHtml } from './dom-debug-utils';
import {
  clickLeadActionsOverflowButton,
  LEAD_ACTIONS_OVERFLOW_SELECTOR,
  readLeadNameFromOpenPanel,
} from './lead-actions-overflow-menu';
import { closeLeadOverflowMenuVerified } from './proven-linkedin-url-capture';
import { closeLeadOverflowMenus } from './open-lead-overflow-menu';
import { selectProfileHeaderEllipsis } from './profile-header-ellipsis';
import {
  dismissActivityOverlay,
  detectLeadActivityOverlay,
} from './detect-activity-panel';
import { findViewLinkedInProfileAnchors } from './view-linkedin-profile-anchor';
import { waitForLinkedInMemberUrlFromOpenOverflow } from './view-linkedin-profile-anchor';

export type LinkedInCaptureStatus =
  | 'resolved'
  | 'unresolved'
  | 'wrong_control_selected'
  | 'aborted';

export interface LinkedInUrlCaptureDebugReport {
  leadDetected: string | null;
  overflowButtonFound: boolean;
  selectorUsed: string;
  ariaControls: string | null;
  ariaExpandedBefore: string | null;
  ariaExpandedAfter: string | null;
  clickAttempted: boolean;
  clickMethod: string | null;
  /** Optional debug — not required for success */
  controlledMenuFound: boolean | null;
  linkedInAnchorsFoundGlobally: number;
  matchingVisibleAnchorFound: boolean;
  anchorText: string | null;
  extractionSource: string | null;
  menuWaitMs: number;
  rawHref: string | null;
  normalizedLinkedInUrl: string | null;
  captureStatus: LinkedInCaptureStatus;
  activityOpened: boolean;
  error: string | null;
  overflowButtonOuterHtml: string | null;
}

function optionalControlledMenuDebug(
  doc: Document,
  menuId: string | null,
): boolean | null {
  if (!menuId) return null;
  const el = doc.getElementById(menuId);
  return el != null;
}

/**
 * Dev-only: SN overflow click → global visible View LinkedIn profile /in/ anchor.
 */
export async function runLinkedInUrlCaptureDebug(): Promise<LinkedInUrlCaptureDebugReport> {
  const base: LinkedInUrlCaptureDebugReport = {
    leadDetected: readLeadNameFromOpenPanel(),
    overflowButtonFound: false,
    selectorUsed: LEAD_ACTIONS_OVERFLOW_SELECTOR,
    ariaControls: null,
    ariaExpandedBefore: null,
    ariaExpandedAfter: null,
    clickAttempted: false,
    clickMethod: null,
    controlledMenuFound: null,
    linkedInAnchorsFoundGlobally: 0,
    matchingVisibleAnchorFound: false,
    anchorText: null,
    extractionSource: null,
    menuWaitMs: 0,
    rawHref: null,
    normalizedLinkedInUrl: null,
    captureStatus: 'aborted',
    activityOpened: false,
    error: null,
    overflowButtonOuterHtml: null,
  };

  const picked = selectProfileHeaderEllipsis();
  if (!picked.ok) {
    base.error = picked.error;
    return base;
  }

  const { panel, ellipsisButton: button } = picked.selection;
  const doc = panel.ownerDocument;
  base.leadDetected = readLeadNameFromOpenPanel();
  base.overflowButtonFound = true;
  base.ariaControls = button.getAttribute('aria-controls');
  base.ariaExpandedBefore = button.getAttribute('aria-expanded');
  base.overflowButtonOuterHtml = truncateOuterHtml(button);

  highlightDevElement(button, { ms: 1000, color: '#ff2d2d', width: '4px' });
  await sleepMs(850);

  const clickMethod = await clickLeadActionsOverflowButton(button);
  base.clickAttempted = true;
  base.clickMethod = clickMethod;
  base.ariaExpandedAfter = button.getAttribute('aria-expanded');

  await sleepMs(80);
  const activity = detectLeadActivityOverlay(doc, base.leadDetected);
  if (activity.detected) {
    base.activityOpened = true;
    base.captureStatus = 'wrong_control_selected';
    base.error = `Activity opened instead of profile menu (${activity.matchedText ?? 'Activity'}).`;
    dismissActivityOverlay(doc);
    closeLeadOverflowMenus();
    return base;
  }

  if (base.ariaExpandedAfter !== 'true') {
    base.captureStatus = 'unresolved';
    base.error = 'Overflow menu did not report aria-expanded=true after click.';
    closeLeadOverflowMenus();
    return base;
  }

  base.controlledMenuFound = optionalControlledMenuDebug(doc, base.ariaControls);

  const extracted = await waitForLinkedInMemberUrlFromOpenOverflow(doc, 2000, 150);
  base.menuWaitMs = extracted.waitedMs;
  base.linkedInAnchorsFoundGlobally = extracted.allMatchingAnchors;
  base.matchingVisibleAnchorFound = extracted.anchor != null;
  base.anchorText = extracted.anchorText;
  base.extractionSource = extracted.source;
  base.rawHref = extracted.rawHref;
  base.normalizedLinkedInUrl = extracted.normalizedLinkedInUrl;

  if (!extracted.normalizedLinkedInUrl) {
    base.linkedInAnchorsFoundGlobally = findViewLinkedInProfileAnchors(doc).length;
    base.captureStatus = 'unresolved';
    base.error =
      'No visible View LinkedIn profile /in/ anchor found after opening overflow menu.';
    closeLeadOverflowMenus();
    return base;
  }

  base.captureStatus = 'resolved';
  await closeLeadOverflowMenuVerified(button);
  return base;
}
