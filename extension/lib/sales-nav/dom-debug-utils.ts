const PATH_MAX = 120;
const OUTER_HTML_MAX = 280;

export function truncateOuterHtml(el: Element, max = OUTER_HTML_MAX): string {
  const oneLine = el.outerHTML.replace(/\s+/g, ' ').trim();
  if (oneLine.length <= max) return oneLine;
  return `${oneLine.slice(0, max)}…`;
}

/** Short ancestor path for debug (tag#id.class). */
export function truncatedDomPath(el: Element, maxLen = PATH_MAX): string {
  const parts: string[] = [];
  let node: Element | null = el;
  while (node && parts.length < 8) {
    let part = node.tagName.toLowerCase();
    const id = node.id?.trim();
    if (id) part += `#${id.slice(0, 32)}`;
    const cls = node.classList?.[0];
    if (cls) part += `.${cls.slice(0, 24)}`;
    parts.unshift(part);
    node = node.parentElement;
  }
  const path = parts.join(' > ');
  return path.length <= maxLen ? path : `…${path.slice(-maxLen)}`;
}

export function rectSummary(el: Element): {
  x: number;
  y: number;
  width: number;
  height: number;
  inViewport: boolean;
} {
  const rect = el.getBoundingClientRect();
  const view = el.ownerDocument.defaultView;
  const vw = view?.innerWidth ?? 0;
  const vh = view?.innerHeight ?? 0;
  const inViewport =
    rect.width > 0 &&
    rect.height > 0 &&
    rect.bottom > 0 &&
    rect.right > 0 &&
    rect.top < vh &&
    rect.left < vw;
  return {
    x: Math.round(rect.x),
    y: Math.round(rect.y),
    width: Math.round(rect.width),
    height: Math.round(rect.height),
    inViewport,
  };
}

export function elementAtCenter(el: Element): {
  tagName: string;
  className: string;
  id: string;
  sameAsTarget: boolean;
  path: string;
} | null {
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  const doc = el.ownerDocument;
  const x = rect.left + rect.width / 2;
  const y = rect.top + rect.height / 2;
  const hit = doc.elementFromPoint(x, y);
  if (!hit) return null;
  return {
    tagName: hit.tagName,
    className: typeof hit.className === 'string' ? hit.className.slice(0, 80) : '',
    id: hit.id ?? '',
    sameAsTarget: hit === el || el.contains(hit),
    path: truncatedDomPath(hit, 80),
  };
}

const HIGHLIGHT_ATTR = 'data-pq-dev-more-highlight';

/** Dev-only: temporary outline (panel / action row / … button). */
export function highlightDevElement(
  el: HTMLElement,
  opts: { ms?: number; color?: string; width?: string } = {},
): void {
  const ms = opts.ms ?? 3500;
  const color = opts.color ?? '#ff2d2d';
  const width = opts.width ?? '3px';
  const prevOutline = el.style.outline;
  const prevOutlineOffset = el.style.outlineOffset;
  el.setAttribute(HIGHLIGHT_ATTR, '1');
  el.style.outline = `${width} solid ${color}`;
  el.style.outlineOffset = '2px';
  window.setTimeout(() => {
    el.style.outline = prevOutline;
    el.style.outlineOffset = prevOutlineOffset;
    el.removeAttribute(HIGHLIGHT_ATTR);
  }, ms);
}

export function sleepMs(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export function describeActiveElement(doc: Document): string {
  const active = doc.activeElement;
  if (!active || active === doc.body) return '(none / body)';
  return `${active.tagName}${active.id ? `#${active.id}` : ''} ${truncatedDomPath(active, 60)}`;
}
