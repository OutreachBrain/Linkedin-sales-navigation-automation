import type { ProspectSnippet } from '../types';
import { normalizeCanonicalProfileUrl } from './canonical-profile-url';
import { findLeadRows, parseRowElement } from './parser';

/** All parseable search cards currently in the DOM (order preserved, URLs canonical). */
export function scanVisibleProspectSnippets(
  documentRoot: Document = document,
): ProspectSnippet[] {
  const rows = findLeadRows(documentRoot);
  const byUrl = new Map<string, ProspectSnippet>();
  for (const row of rows) {
    const snippet = parseRowElement(row);
    if (!snippet?.profileUrl) continue;
    const profileUrl = normalizeCanonicalProfileUrl(snippet.profileUrl);
    if (!byUrl.has(profileUrl)) {
      byUrl.set(profileUrl, { ...snippet, profileUrl });
    }
  }
  return [...byUrl.values()];
}
