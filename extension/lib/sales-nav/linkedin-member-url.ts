/** Normalize a standard LinkedIn member profile URL (/in/...). Returns null if invalid. */
export function normalizeLinkedInMemberUrl(href: string): string | null {
  const trimmed = href.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed, 'https://www.linkedin.com');
    const host = url.hostname.toLowerCase();
    if (host !== 'linkedin.com' && host !== 'www.linkedin.com') return null;
    const match = url.pathname.match(/^\/in\/([^/?#]+)\/?$/i);
    if (!match?.[1]) return null;
    const slug = match[1];
    return `https://www.linkedin.com/in/${slug}/`;
  } catch {
    return null;
  }
}

export function isLinkedInMemberUrl(href: string): boolean {
  return normalizeLinkedInMemberUrl(href) != null;
}
