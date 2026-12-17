import { normalizeLinkedInMemberUrl } from './linkedin-member-url';

function textMatchesViewLinkedIn(text: string): boolean {
  const t = text.trim().toLowerCase();
  return t.includes('view linkedin profile');
}

function textMatchesCopyLinkedInUrl(text: string): boolean {
  const t = text.trim().toLowerCase();
  return t.includes('copy linkedin') && t.includes('url');
}

function anchorHref(el: Element): string | null {
  const href = el.getAttribute('href');
  if (href) return href;
  const prop = (el as { href?: string }).href;
  return prop ?? null;
}

function hrefFromElement(el: Element): string | null {
  if (el.tagName === 'A') {
    const href = anchorHref(el);
    if (href) return href;
  }
  const nested = el.querySelector('a[href]');
  if (nested) {
    const href = anchorHref(nested);
    if (href) return href;
  }
  for (const attr of ['href', 'data-href', 'data-url', 'data-link']) {
    const v = el.getAttribute(attr);
    if (v) return v;
  }
  return null;
}

function urlFromMenuItemAttributes(el: Element): string | null {
  for (const attr of [
    'data-url',
    'data-href',
    'data-link',
    'data-clipboard-text',
    'data-copy-url',
  ]) {
    const v = el.getAttribute(attr);
    if (v) {
      const normalized = normalizeLinkedInMemberUrl(v);
      if (normalized) return normalized;
    }
    const nested = el.querySelector(`[${attr}]`);
    const nv = nested?.getAttribute(attr);
    if (nv) {
      const normalized = normalizeLinkedInMemberUrl(nv);
      if (normalized) return normalized;
    }
  }
  return null;
}

function walkMenuItems(root: ParentNode): Element[] {
  const items: Element[] = [];
  root.querySelectorAll('[role="menuitem"], li.artdeco-dropdown__item').forEach((el) => {
    items.push(el);
  });
  if (items.length === 0) {
    root.querySelectorAll('div[role="menu"] *').forEach((el) => {
      if (el instanceof HTMLElement && el.textContent?.trim()) items.push(el);
    });
  }
  return items;
}

/** Read /in/ URL from an open overflow menu without navigating. */
export function extractLinkedInUrlFromOpenMenu(root: ParentNode): string | null {
  const items = walkMenuItems(root);
  for (const item of items) {
    const label = item.textContent ?? '';
    if (!textMatchesViewLinkedIn(label)) continue;
    const href = hrefFromElement(item);
    if (href) {
      const normalized = normalizeLinkedInMemberUrl(href);
      if (normalized) return normalized;
    }
    const fromAttr = urlFromMenuItemAttributes(item);
    if (fromAttr) return fromAttr;
  }
  return null;
}

/** Fallback: copy menu item attributes (no clipboard). */
export function extractLinkedInUrlFromCopyMenuItem(root: ParentNode): string | null {
  const items = walkMenuItems(root);
  for (const item of items) {
    const label = item.textContent ?? '';
    if (!textMatchesCopyLinkedInUrl(label)) continue;
    const fromAttr = urlFromMenuItemAttributes(item);
    if (fromAttr) return fromAttr;
    const href = hrefFromElement(item);
    if (href) {
      const normalized = normalizeLinkedInMemberUrl(href);
      if (normalized) return normalized;
    }
  }
  return null;
}
