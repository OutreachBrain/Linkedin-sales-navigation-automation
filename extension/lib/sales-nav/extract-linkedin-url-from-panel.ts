import { captureProvenLinkedInUrlFromOpenPanel } from './proven-linkedin-url-capture';

/**
 * Extract member /in/ URL from the open lead panel (proven overflow → anchor flow).
 */
export async function extractLinkedInMemberUrlFromLeadPanel(): Promise<string | null> {
  const capture = await captureProvenLinkedInUrlFromOpenPanel();
  return capture.linkedinUrl;
}
