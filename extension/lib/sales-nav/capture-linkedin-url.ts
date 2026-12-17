import { ensureLeadPanelOpen } from './enrich';
import { captureProvenLinkedInUrlFromOpenPanel } from './proven-linkedin-url-capture';
import type { LinkedInUrlStatus } from '../types';

export interface LinkedInUrlCaptureResult {
  linkedinUrl: string | null;
  linkedinUrlStatus: LinkedInUrlStatus;
}

export async function captureLinkedInUrlForLead(
  profileUrl: string,
): Promise<LinkedInUrlCaptureResult> {
  await ensureLeadPanelOpen(profileUrl);
  const capture = await captureProvenLinkedInUrlFromOpenPanel();
  return {
    linkedinUrl: capture.linkedinUrl,
    linkedinUrlStatus: capture.linkedinUrlStatus,
  };
}
