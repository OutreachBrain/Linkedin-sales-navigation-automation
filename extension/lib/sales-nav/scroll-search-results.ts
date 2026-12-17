import { findLeadRows } from './parser';
import { SEARCH_RESULTS_ROOT_SELECTORS } from './selectors';

export type ScrollMethod =
  | 'document'
  | 'container'
  | 'wheel'
  | 'last-card-scrollIntoView'
  | 'none';

export interface ScrollSearchResultsResult {
  scrolled: boolean;
  method: ScrollMethod;
  /** Human-readable scroll target description. */
  scrollTarget: string;
  beforeScrollTop: number;
  afterScrollTop: number;
  scrollHeight: number;
  clientHeight: number;
  moved: boolean;
  /** True when visible lead identity/position changed (real list progress). */
  leadsMoved?: boolean;
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function scrollMetrics(el: Element): {
  scrollTop: number;
  scrollHeight: number;
  clientHeight: number;
} {
  return {
    scrollTop: el.scrollTop,
    scrollHeight: el.scrollHeight,
    clientHeight: el.clientHeight,
  };
}

function pageScrollElement(documentRoot: Document): Element {
  return (
    documentRoot.scrollingElement ??
    documentRoot.documentElement ??
    documentRoot.body
  );
}

function pageMetrics(documentRoot: Document) {
  const el = pageScrollElement(documentRoot);
  return scrollMetrics(el);
}

function isVerticallyScrollable(el: Element): boolean {
  const canScroll = el.scrollHeight > el.clientHeight + 2;
  if (!canScroll) return false;
  const view = el.ownerDocument.defaultView;
  if (!view?.getComputedStyle) return true;
  const style = view.getComputedStyle(el);
  const overflowY = style.overflowY;
  if (
    overflowY === 'auto' ||
    overflowY === 'scroll' ||
    overflowY === 'overlay' ||
    overflowY === 'hidden'
  ) {
    return true;
  }
  return false;
}

function describeElement(el: Element): string {
  const id = el.id ? `#${el.id}` : '';
  const tag = el.tagName.toLowerCase();
  const cls =
    typeof el.className === 'string' && el.className.trim()
      ? `.${el.className.trim().split(/\s+/).slice(0, 2).join('.')}`
      : '';
  return `${tag}${id}${cls}`;
}

function safeLeadRows(documentRoot: Document): Element[] {
  try {
    return findLeadRows(documentRoot);
  } catch {
    return [];
  }
}

function leadHref(row: Element): string {
  const a = row.querySelector(
    'a[href*="/sales/lead/"], a[href*="/sales/people/"]',
  ) as HTMLAnchorElement | null;
  return a?.href ?? '';
}

/** Snapshot of visible leads — used to detect real list movement vs fake scrollTop. */
export function captureLeadViewport(documentRoot: Document): {
  count: number;
  firstHref: string;
  lastHref: string;
  firstTop: number;
  lastTop: number;
} {
  const rows = safeLeadRows(documentRoot);
  const first = rows[0];
  const last = rows[rows.length - 1];
  return {
    count: rows.length,
    firstHref: first ? leadHref(first) : '',
    lastHref: last ? leadHref(last) : '',
    firstTop: first?.getBoundingClientRect().top ?? 0,
    lastTop: last?.getBoundingClientRect().top ?? 0,
  };
}

export function leadsViewportChanged(
  before: ReturnType<typeof captureLeadViewport>,
  after: ReturnType<typeof captureLeadViewport>,
): boolean {
  if (before.firstHref && after.firstHref && before.firstHref !== after.firstHref) {
    return true;
  }
  if (before.lastHref && after.lastHref && before.lastHref !== after.lastHref) {
    return true;
  }
  if (Math.abs(after.firstTop - before.firstTop) > 40) return true;
  if (Math.abs(after.lastTop - before.lastTop) > 40) return true;
  return false;
}

function resultsAnchor(documentRoot: Document): Element | null {
  for (const sel of SEARCH_RESULTS_ROOT_SELECTORS) {
    const el = documentRoot.querySelector(sel);
    if (el) return el;
  }
  const rows = safeLeadRows(documentRoot);
  return rows[0]?.parentElement ?? null;
}

/** Rank scroll containers that wrap the prospect list (deepest / largest first). */
export function rankProspectScrollContainers(
  documentRoot: Document = document,
): Element[] {
  const anchor = resultsAnchor(documentRoot);
  if (!anchor) return [];

  const candidates: Element[] = [];
  const seen = new Set<Element>();

  let node: Element | null = anchor;
  while (node && node !== documentRoot.documentElement) {
    if (isVerticallyScrollable(node) && !seen.has(node)) {
      candidates.push(node);
      seen.add(node);
    }
    node = node.parentElement;
  }

  for (const row of safeLeadRows(documentRoot).slice(0, 3)) {
    let n: Element | null = row;
    while (n && n !== documentRoot.documentElement) {
      if (isVerticallyScrollable(n) && !seen.has(n)) {
        candidates.push(n);
        seen.add(n);
      }
      n = n.parentElement;
    }
  }

  return candidates.sort((a, b) => {
    if (a.contains(b) && a !== b) return 1;
    if (b.contains(a) && b !== a) return -1;
    return b.clientHeight - a.clientHeight;
  });
}

function focusResultsSurface(
  documentRoot: Document,
  preferred: Element | null,
): Element | null {
  const rows = safeLeadRows(documentRoot);
  const target =
    preferred ??
    rows[Math.min(2, Math.max(0, rows.length - 1))] ??
    resultsAnchor(documentRoot);
  if (!target) return null;

  const el = target as HTMLElement;
  try {
    if (typeof el.focus === 'function') {
      el.focus({ preventScroll: true });
    }
  } catch {
    /* ignore */
  }
  try {
    el.dispatchEvent(
      new MouseEvent('mousedown', { bubbles: true, cancelable: true, view: documentRoot.defaultView }),
    );
    el.dispatchEvent(
      new MouseEvent('mouseup', { bubbles: true, cancelable: true, view: documentRoot.defaultView }),
    );
    el.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true, view: documentRoot.defaultView }),
    );
  } catch {
    /* ignore */
  }
  return target;
}

function dispatchWheelAt(
  documentRoot: Document,
  target: Element,
  deltaY: number,
): void {
  const view = documentRoot.defaultView;
  if (!view) return;
  const rect = target.getBoundingClientRect();
  const clientX = rect.left + Math.min(Math.max(rect.width / 2, 24), 120);
  const clientY = rect.top + Math.min(Math.max(rect.height / 2, 24), 200);

  // Prefer the element under the pointer (often the real SN scroller).
  let hit: Element | null = target;
  try {
    hit = documentRoot.elementFromPoint(clientX, clientY) ?? target;
  } catch {
    hit = target;
  }

  const wheelInit: WheelEventInit = {
    bubbles: true,
    cancelable: true,
    deltaY,
    deltaX: 0,
    deltaZ: 0,
    deltaMode: 0,
    clientX,
    clientY,
    view,
  };

  try {
    hit.dispatchEvent(new view.WheelEvent('wheel', wheelInit));
  } catch {
    try {
      target.dispatchEvent(new view.WheelEvent('wheel', wheelInit));
    } catch {
      /* ignore */
    }
  }
}

function dispatchPageDown(documentRoot: Document, target: Element): void {
  const view = documentRoot.defaultView;
  const opts: KeyboardEventInit = {
    key: 'PageDown',
    code: 'PageDown',
    keyCode: 34,
    which: 34,
    bubbles: true,
    cancelable: true,
    view: view ?? undefined,
  };
  try {
    target.dispatchEvent(new KeyboardEvent('keydown', opts));
    target.dispatchEvent(new KeyboardEvent('keyup', opts));
  } catch {
    /* ignore */
  }
  try {
    documentRoot.body?.dispatchEvent(new KeyboardEvent('keydown', opts));
    documentRoot.body?.dispatchEvent(new KeyboardEvent('keyup', opts));
  } catch {
    /* ignore */
  }
}

/**
 * Primary SN strategy: wheel + PageDown on the lead list surface.
 * Success = visible leads moved/changed, not merely container.scrollTop.
 */
async function tryWheelScrollResults(
  documentRoot: Document,
): Promise<ScrollSearchResultsResult | null> {
  const containers = rankProspectScrollContainers(documentRoot);
  const container = containers[0] ?? resultsAnchor(documentRoot);
  const beforeLeads = captureLeadViewport(documentRoot);
  const beforeTop = container
    ? scrollMetrics(container).scrollTop
    : pageMetrics(documentRoot).scrollTop;
  const beforeMetrics = container
    ? scrollMetrics(container)
    : pageMetrics(documentRoot);

  const surface = focusResultsSurface(documentRoot, container);
  if (!surface) return null;

  const delta = Math.max(
    (container?.clientHeight ?? documentRoot.defaultView?.innerHeight ?? 600) *
      0.85,
    480,
  );

  // Several wheel ticks — SN virtualization often needs repeated events.
  for (const tick of [delta * 0.35, delta * 0.35, delta * 0.4]) {
    dispatchWheelAt(documentRoot, surface, tick);
    await sleep(50);
  }
  dispatchPageDown(documentRoot, surface);
  await sleep(80);

  // Also nudge scrollTop as a secondary signal (may no-op visually).
  if (container) {
    try {
      (container as HTMLElement).scrollTop += delta * 0.5;
    } catch {
      /* ignore */
    }
  }

  await sleep(200);
  const afterLeads = captureLeadViewport(documentRoot);
  const afterTop = container
    ? scrollMetrics(container).scrollTop
    : pageMetrics(documentRoot).scrollTop;
  const afterMetrics = container
    ? scrollMetrics(container)
    : pageMetrics(documentRoot);
  const leadsMoved = leadsViewportChanged(beforeLeads, afterLeads);
  const scrollTopMoved = Math.abs(afterTop - beforeTop) > 3;

  // Require real lead movement when we can observe leads.
  if (beforeLeads.count > 0 && !leadsMoved) {
    return null;
  }
  if (!leadsMoved && !scrollTopMoved) {
    return null;
  }

  return {
    scrolled: true,
    method: 'wheel',
    scrollTarget: `${describeElement(surface)}${
      container ? ` (container ${describeElement(container)})` : ''
    }`,
    beforeScrollTop: beforeTop,
    afterScrollTop: afterTop,
    scrollHeight: afterMetrics.scrollHeight || beforeMetrics.scrollHeight,
    clientHeight: afterMetrics.clientHeight || beforeMetrics.clientHeight,
    moved: true,
    leadsMoved,
  };
}

async function tryLastCardScroll(
  documentRoot: Document,
): Promise<ScrollSearchResultsResult | null> {
  const rows = safeLeadRows(documentRoot);
  const last = rows[rows.length - 1];
  if (!last) return null;

  const container = rankProspectScrollContainers(documentRoot)[0];
  const beforeLeads = captureLeadViewport(documentRoot);
  const beforeTop = container
    ? scrollMetrics(container).scrollTop
    : pageMetrics(documentRoot).scrollTop;
  const beforeHeight = container
    ? scrollMetrics(container).scrollHeight
    : pageMetrics(documentRoot).scrollHeight;
  const beforeClient = container
    ? scrollMetrics(container).clientHeight
    : pageMetrics(documentRoot).clientHeight;

  focusResultsSurface(documentRoot, last);
  try {
    last.scrollIntoView({ behavior: 'auto', block: 'end' });
  } catch {
    /* ignore */
  }
  await sleep(80);
  dispatchWheelAt(documentRoot, last, 420);
  dispatchPageDown(documentRoot, last);
  await sleep(200);

  const afterLeads = captureLeadViewport(documentRoot);
  const afterTop = container
    ? scrollMetrics(container).scrollTop
    : pageMetrics(documentRoot).scrollTop;
  const leadsMoved = leadsViewportChanged(beforeLeads, afterLeads);
  const scrollTopMoved = Math.abs(afterTop - beforeTop) > 3;

  if (!leadsMoved && !scrollTopMoved) return null;
  // Prefer lead movement; allow scrollTop-only only if we had no leads.
  if (beforeLeads.count > 0 && !leadsMoved) return null;

  return {
    scrolled: true,
    method: 'last-card-scrollIntoView',
    scrollTarget: container
      ? `${describeElement(last)} → container ${describeElement(container)}`
      : `${describeElement(last)} → document`,
    beforeScrollTop: beforeTop,
    afterScrollTop: afterTop,
    scrollHeight: beforeHeight,
    clientHeight: beforeClient,
    moved: true,
    leadsMoved,
  };
}

async function tryDocumentScroll(
  documentRoot: Document,
): Promise<ScrollSearchResultsResult | null> {
  const view = documentRoot.defaultView;
  if (!view) return null;
  const before = pageMetrics(documentRoot);
  if (before.scrollHeight <= before.clientHeight + 2) return null;

  const beforeLeads = captureLeadViewport(documentRoot);
  const delta = Math.max(view.innerHeight * 0.75, 500);
  view.scrollBy({ top: delta, behavior: 'auto' });
  await sleep(200);
  const after = pageMetrics(documentRoot);
  const afterLeads = captureLeadViewport(documentRoot);
  const leadsMoved = leadsViewportChanged(beforeLeads, afterLeads);
  const moved = Math.abs(after.scrollTop - before.scrollTop) > 3;
  if (!moved && !leadsMoved) return null;
  if (beforeLeads.count > 0 && !leadsMoved) return null;

  return {
    scrolled: true,
    method: 'document',
    scrollTarget: `document.scrollingElement (${describeElement(pageScrollElement(documentRoot))})`,
    beforeScrollTop: before.scrollTop,
    afterScrollTop: after.scrollTop,
    scrollHeight: after.scrollHeight,
    clientHeight: after.clientHeight,
    moved: true,
    leadsMoved,
  };
}

/**
 * Perform one scroll attempt. Success requires visible lead list progress when
 * leads are present — bare #search-results-container scrollTop is not enough.
 */
export async function executeScrollSearchResults(
  documentRoot: Document = document,
): Promise<ScrollSearchResultsResult> {
  const wheelAttempt = await tryWheelScrollResults(documentRoot);
  if (wheelAttempt?.moved) return wheelAttempt;

  const cardAttempt = await tryLastCardScroll(documentRoot);
  if (cardAttempt?.moved) return cardAttempt;

  const docAttempt = await tryDocumentScroll(documentRoot);
  if (docAttempt?.moved) return docAttempt;

  const fallbackContainer = rankProspectScrollContainers(documentRoot)[0];
  const fallback = fallbackContainer
    ? scrollMetrics(fallbackContainer)
    : pageMetrics(documentRoot);
  return {
    scrolled: false,
    method: 'none',
    scrollTarget:
      'none (leads did not move — SN virtualization ignored scrollTop-only)',
    beforeScrollTop: fallback.scrollTop,
    afterScrollTop: fallback.scrollTop,
    scrollHeight: fallback.scrollHeight,
    clientHeight: fallback.clientHeight,
    moved: false,
    leadsMoved: false,
  };
}
