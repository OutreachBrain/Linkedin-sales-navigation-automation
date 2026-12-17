import { normalizeLinkedInMemberUrl } from './linkedin-member-url';
import { inspectCopyLinkedInUrlMenuItem } from './linkedin-url-menu-inspect';
import { findLeadProfileMenuGlobally } from './wait-for-lead-profile-menu';

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function isAnchorElement(el: Element): el is HTMLAnchorElement {
  return el.tagName === 'A';
}

/** Strict visibility for anchor picking (width/height > 0). */
export function isVisibleHtmlElement(el: Element): boolean {
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return false;
  const view = el.ownerDocument.defaultView;
  if (view && typeof view.getComputedStyle === 'function') {
    const style = view.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
  }
  return true;
}

export function normalizeAnchorLabel(text: string): string {
  return text.replace(/\s+/g, ' ').trim().toLowerCase();
}

export function anchorTextMatchesViewLinkedInProfile(text: string): boolean {
  return normalizeAnchorLabel(text).includes('view linkedin profile');
}

function hrefLooksLikeMemberIn(href: string): boolean {
  try {
    const url = new URL(href, 'https://www.linkedin.com');
    return /^\/in\//i.test(url.pathname);
  } catch {
    return href.includes('linkedin.com/in/');
  }
}

export function findViewLinkedInProfileAnchors(
  doc: Document,
): HTMLAnchorElement[] {
  const out: HTMLAnchorElement[] = [];
  for (const el of doc.querySelectorAll('a[href*="linkedin.com/in/"]')) {
    if (!isAnchorElement(el)) continue;
    if (!hrefLooksLikeMemberIn(el.href)) continue;
    if (!isVisibleHtmlElement(el)) continue;
    if (!anchorTextMatchesViewLinkedInProfile(el.textContent ?? '')) continue;
    out.push(el);
  }
  return out;
}

/** Prefer anchor whose visible text is closest to exactly "View LinkedIn profile". */
export function pickBestViewLinkedInProfileAnchor(
  anchors: HTMLAnchorElement[],
): HTMLAnchorElement | null {
  if (anchors.length === 0) return null;
  const scored = anchors.map((a) => {
    const label = normalizeAnchorLabel(a.textContent ?? '');
    const exact = label === 'view linkedin profile';
    const len = label.length;
    return { a, exact, len };
  });
  scored.sort((x, y) => {
    if (x.exact !== y.exact) return x.exact ? -1 : 1;
    return x.len - y.len;
  });
  return scored[0]!.a;
}

export function findViewLinkedInProfileAnchor(doc: Document): HTMLAnchorElement | null {
  return pickBestViewLinkedInProfileAnchor(findViewLinkedInProfileAnchors(doc));
}

export async function waitForViewLinkedInProfileAnchor(
  doc: Document,
  timeoutMs = 2000,
  pollMs = 150,
): Promise<{
  anchor: HTMLAnchorElement | null;
  allMatchingCount: number;
  waitedMs: number;
}> {
  const started = Date.now();

  const tryFind = () => {
    const all = findViewLinkedInProfileAnchors(doc);
    const anchor = pickBestViewLinkedInProfileAnchor(all);
    return { anchor, allMatchingCount: all.length };
  };

  const immediate = tryFind();
  if (immediate.anchor) {
    return { ...immediate, waitedMs: 0 };
  }

  if (typeof MutationObserver === 'undefined') {
    while (Date.now() - started < timeoutMs) {
      await sleep(pollMs);
      const hit = tryFind();
      if (hit.anchor) {
        return { ...hit, waitedMs: Date.now() - started };
      }
    }
    const final = tryFind();
    return { ...final, waitedMs: Date.now() - started };
  }

  return new Promise((resolve) => {
    let settled = false;
    let observer: MutationObserver | null = null;

    const done = (hit: ReturnType<typeof tryFind>) => {
      if (settled) return;
      settled = true;
      observer?.disconnect();
      clearInterval(pollId);
      clearTimeout(timeoutId);
      resolve({ ...hit, waitedMs: Date.now() - started });
    };

    const check = () => {
      const hit = tryFind();
      if (hit.anchor) done(hit);
    };

    observer = new MutationObserver(check);
    if (doc.body) {
      observer.observe(doc.body, { childList: true, subtree: true, attributes: true });
    }

    const pollId = setInterval(check, pollMs);
    const timeoutId = setTimeout(() => done(tryFind()), timeoutMs);
  });
}

export function memberUrlFromViewLinkedInAnchor(anchor: HTMLAnchorElement): {
  rawHref: string;
  normalizedLinkedInUrl: string | null;
  anchorText: string;
} {
  const rawHref = anchor.href;
  const normalizedLinkedInUrl = normalizeLinkedInMemberUrl(rawHref);
  const anchorText = (anchor.textContent ?? '').replace(/\s+/g, ' ').trim();
  return { rawHref, normalizedLinkedInUrl, anchorText };
}

/** Fallback when no visible View LinkedIn profile /in/ anchor exists. */
export function extractLinkedInUrlFromCopyMenuFallback(doc: Document): {
  rawHref: string | null;
  normalizedLinkedInUrl: string | null;
} {
  const global = findLeadProfileMenuGlobally(doc);
  if (global.menu) {
    const copyItem = inspectCopyLinkedInUrlMenuItem(global.menu);
    if (copyItem?.normalizedLinkedInUrl) {
      return {
        rawHref: copyItem.rawHref,
        normalizedLinkedInUrl: copyItem.normalizedLinkedInUrl,
      };
    }
  }

  for (const el of doc.querySelectorAll('[role="menuitem"], li.artdeco-dropdown__item, a, button')) {
    const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
    if (!text.includes('copy linkedin') || !text.includes('url')) continue;
    if (!isVisibleHtmlElement(el)) continue;
    for (const attr of el.attributes) {
      if (!attr.name.startsWith('data-')) continue;
      const normalized = normalizeLinkedInMemberUrl(attr.value);
      if (normalized) return { rawHref: attr.value, normalizedLinkedInUrl: normalized };
    }
    const nested = el.querySelector('a[href*="linkedin.com/in/"]');
    if (nested && isAnchorElement(nested) && isVisibleHtmlElement(nested)) {
      const normalized = normalizeLinkedInMemberUrl(nested.href);
      if (normalized) return { rawHref: nested.href, normalizedLinkedInUrl: normalized };
    }
  }

  return { rawHref: null, normalizedLinkedInUrl: null };
}

export async function waitForLinkedInMemberUrlFromOpenOverflow(
  doc: Document,
  timeoutMs = 2000,
  pollMs = 150,
): Promise<{
  rawHref: string | null;
  normalizedLinkedInUrl: string | null;
  anchor: HTMLAnchorElement | null;
  anchorText: string | null;
  allMatchingAnchors: number;
  waitedMs: number;
  source: 'view-linkedin-profile-anchor' | 'copy-menu-fallback' | 'none';
}> {
  const wait = await waitForViewLinkedInProfileAnchor(doc, timeoutMs, pollMs);
  if (wait.anchor) {
    const fromAnchor = memberUrlFromViewLinkedInAnchor(wait.anchor);
    return {
      rawHref: fromAnchor.rawHref,
      normalizedLinkedInUrl: fromAnchor.normalizedLinkedInUrl,
      anchor: wait.anchor,
      anchorText: fromAnchor.anchorText,
      allMatchingAnchors: wait.allMatchingCount,
      waitedMs: wait.waitedMs,
      source: 'view-linkedin-profile-anchor',
    };
  }

  const fallback = extractLinkedInUrlFromCopyMenuFallback(doc);
  return {
    ...fallback,
    anchor: null,
    anchorText: null,
    allMatchingAnchors: wait.allMatchingCount,
    waitedMs: wait.waitedMs,
    source: fallback.normalizedLinkedInUrl ? 'copy-menu-fallback' : 'none',
  };
}
