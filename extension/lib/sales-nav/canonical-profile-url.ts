/** Strip query/hash so Sales Nav lead links dedupe across sessions. */
export function normalizeCanonicalProfileUrl(href: string): string {
  try {
    const url = new URL(href, 'https://www.linkedin.com');
    url.hash = '';
    url.search = '';
    return url.toString().replace(/\/$/, '');
  } catch {
    return href;
  }
}
