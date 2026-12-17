import {
  dismissActivityOverlay,
  detectLeadActivityOverlay,
} from './detect-activity-panel';
import {
  clickLeadActionsOverflowButton,
  readLeadNameFromOpenPanel,
} from './lead-actions-overflow-menu';
import { closeLeadOverflowMenus } from './open-lead-overflow-menu';
import { selectProfileHeaderEllipsis } from './profile-header-ellipsis';
import type { LinkedInUrlStatus } from '../types';
import { waitForLinkedInMemberUrlFromOpenOverflow } from './view-linkedin-profile-anchor';

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/** Close overflow menu; prefer Escape then toggle trigger until aria-expanded is false. */
export async function closeLeadOverflowMenuVerified(
  button: HTMLButtonElement,
): Promise<boolean> {
  closeLeadOverflowMenus();
  await sleep(80);
  if (button.getAttribute('aria-expanded') === 'false') return true;
  button.click();
  await sleep(120);
  if (button.getAttribute('aria-expanded') === 'false') return true;
  closeLeadOverflowMenus();
  await sleep(80);
  return button.getAttribute('aria-expanded') === 'false';
}

export interface ProvenLinkedInUrlCaptureResult {
  linkedinUrl: string | null;
  linkedinUrlStatus: LinkedInUrlStatus;
  error: string | null;
}

/**
 * Production capture — same steps as dev "Test capture LinkedIn URL" (without debug UI).
 * Assumes the Sales Navigator lead profile panel is already open.
 */
export async function captureProvenLinkedInUrlFromOpenPanel(): Promise<ProvenLinkedInUrlCaptureResult> {
  const picked = selectProfileHeaderEllipsis();
  if (!picked.ok) {
    return {
      linkedinUrl: null,
      linkedinUrlStatus: 'unresolved',
      error: picked.error,
    };
  }

  const { panel, ellipsisButton: button } = picked.selection;
  const doc = panel.ownerDocument;
  const leadName = readLeadNameFromOpenPanel();

  await clickLeadActionsOverflowButton(button);
  await sleep(80);

  const activity = detectLeadActivityOverlay(doc, leadName);
  if (activity.detected) {
    dismissActivityOverlay(doc);
    await closeLeadOverflowMenuVerified(button);
    return {
      linkedinUrl: null,
      linkedinUrlStatus: 'unresolved',
      error: 'Wrong control opened (Activity) instead of overflow menu.',
    };
  }

  if (button.getAttribute('aria-expanded') !== 'true') {
    await closeLeadOverflowMenuVerified(button);
    return {
      linkedinUrl: null,
      linkedinUrlStatus: 'unresolved',
      error: 'Overflow menu did not open (aria-expanded != true).',
    };
  }

  const extracted = await waitForLinkedInMemberUrlFromOpenOverflow(doc, 2000, 150);
  await closeLeadOverflowMenuVerified(button);

  if (extracted.normalizedLinkedInUrl) {
    return {
      linkedinUrl: extracted.normalizedLinkedInUrl,
      linkedinUrlStatus: 'resolved',
      error: null,
    };
  }

  return {
    linkedinUrl: null,
    linkedinUrlStatus: 'unresolved',
    error: 'No visible View LinkedIn profile /in/ anchor found.',
  };
}
