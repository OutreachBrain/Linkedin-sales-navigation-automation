import { normalizeLinkedInMemberUrl } from './linkedin-member-url';

export interface MenuItemInspectResult {
  label: string;
  tagName: string;
  href: string | null;
  ariaLabel: string | null;
  role: string | null;
  dataAttributes: Record<string, string>;
  outerHtmlSnippet: string;
  nestedAnchorHref: string | null;
  rawHref: string | null;
  normalizedLinkedInUrl: string | null;
}

const OUTER_HTML_MAX = 320;

function truncateOuterHtml(html: string): string {
  const oneLine = html.replace(/\s+/g, ' ').trim();
  if (oneLine.length <= OUTER_HTML_MAX) return oneLine;
  return `${oneLine.slice(0, OUTER_HTML_MAX)}…`;
}

function collectDataAttributes(el: Element): Record<string, string> {
  const out: Record<string, string> = {};
  for (const attr of el.attributes) {
    if (attr.name.startsWith('data-')) {
      out[attr.name] = attr.value;
    }
  }
  return out;
}

function readHrefLike(el: Element): string | null {
  if (el.tagName === 'A') {
    return el.getAttribute('href') ?? (el as { href?: string }).href ?? null;
  }
  for (const attr of ['href', 'data-href', 'data-url', 'data-link']) {
    const v = el.getAttribute(attr);
    if (v) return v;
  }
  return null;
}

function nestedAnchorHref(el: Element): string | null {
  const a = el.querySelector('a[href]');
  if (!a) return null;
  return readHrefLike(a);
}

function normalizeFromElement(el: Element): string | null {
  for (const candidate of [
    readHrefLike(el),
    nestedAnchorHref(el),
    ...Object.values(collectDataAttributes(el)),
  ]) {
    if (!candidate) continue;
    const normalized = normalizeLinkedInMemberUrl(candidate);
    if (normalized) return normalized;
  }
  for (const child of el.querySelectorAll('[data-clipboard-text], [data-url], [data-href]')) {
    for (const attr of child.attributes) {
      if (!attr.name.startsWith('data-')) continue;
      const normalized = normalizeLinkedInMemberUrl(attr.value);
      if (normalized) return normalized;
    }
  }
  return null;
}

function normalizeLabel(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

export function inspectMenuItemElement(el: Element): MenuItemInspectResult {
  const label = normalizeLabel(el.textContent ?? '');
  const rawHref = readHrefLike(el);
  const nested = nestedAnchorHref(el);
  return {
    label,
    tagName: el.tagName,
    href: rawHref,
    ariaLabel: el.getAttribute('aria-label'),
    role: el.getAttribute('role'),
    dataAttributes: collectDataAttributes(el),
    outerHtmlSnippet: truncateOuterHtml(el.outerHTML),
    nestedAnchorHref: nested,
    rawHref: rawHref ?? nested,
    normalizedLinkedInUrl: normalizeFromElement(el),
  };
}

function itemLabelLines(el: Element): string {
  return normalizeLabel(el.textContent ?? '');
}

export function listVisibleMenuItemLabels(root: ParentNode): string[] {
  const labels: string[] = [];
  const seen = new Set<string>();
  root.querySelectorAll('[role="menuitem"], li.artdeco-dropdown__item').forEach((el) => {
    const line = itemLabelLines(el);
    if (!line || seen.has(line)) return;
    seen.add(line);
    labels.push(line);
  });
  return labels;
}

function textMatchesViewLinkedIn(text: string): boolean {
  return text.trim().toLowerCase().includes('view linkedin profile');
}

function textMatchesCopyLinkedInUrl(text: string): boolean {
  const t = text.trim().toLowerCase();
  return t.includes('copy linkedin') && t.includes('url');
}

export function findMenuItemByLabel(
  root: ParentNode,
  matcher: (text: string) => boolean,
): Element | null {
  for (const el of root.querySelectorAll('[role="menuitem"], li.artdeco-dropdown__item')) {
    if (matcher(itemLabelLines(el))) return el;
  }
  return null;
}

export function inspectViewLinkedInProfileMenuItem(
  root: ParentNode,
): MenuItemInspectResult | null {
  const el = findMenuItemByLabel(root, textMatchesViewLinkedIn);
  return el ? inspectMenuItemElement(el) : null;
}

export function inspectCopyLinkedInUrlMenuItem(
  root: ParentNode,
): MenuItemInspectResult | null {
  const el = findMenuItemByLabel(root, textMatchesCopyLinkedInUrl);
  return el ? inspectMenuItemElement(el) : null;
}

export function menuLooksLikeLeadProfileMenu(labels: string[]): boolean {
  const joined = labels.join('\n').toLowerCase();
  return (
    joined.includes('view linkedin profile') &&
    joined.includes('copy linkedin') &&
    (joined.includes('add note') || joined.includes('view profile'))
  );
}
