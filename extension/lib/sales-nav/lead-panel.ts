/**
 * Sales Nav lead side panel — overlay only; URL often stays identical when open.
 * @see user search URL (query + sessionId unchanged with panel open)
 */

const PANEL_ROOT_SELECTORS = [
  'aside[data-sn-view-name="lead-panel"]',
  '[data-x--lead--panel]',
  'aside.scaffold-layout__aside',
  '.lead-sidesheet',
  '#lead-panel',
  '[class*="lead-panel"]',
  '[class*="leadPanel"]',
  'div[role="dialog"][class*="lead"]',
];

const CLOSE_BUTTON_SELECTORS = [
  'button[aria-label="Dismiss"]',
  'button[aria-label="Close"]',
  'button[aria-label*="Dismiss"]',
  'button[aria-label*="Close"]',
  '[data-control-name="close_lead_panel"]',
  '[data-control-name*="close"][data-control-name*="lead"]',
  'button.artdeco-modal__dismiss',
  'button[data-test-modal-close-btn]',
];

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function isVisible(el: Element): boolean {
  const rect = el.getBoundingClientRect();
  if (rect.width < 8 || rect.height < 8) return false;
  const style = window.getComputedStyle(el);
  return (
    style.display !== 'none' &&
    style.visibility !== 'hidden' &&
    Number(style.opacity) > 0.05
  );
}

function panelHasLeadContent(root: Element): boolean {
  return Boolean(
    root.querySelector(
      [
        '[data-anonymize="person-name"]',
        '[data-sn-view-name="lead-panel"]',
        '[data-sn-view-name="lead-about"]',
        'a[href*="/sales/lead/"]',
      ].join(', '),
    ),
  );
}

export function findLeadPanelRoot(): Element | null {
  for (const sel of PANEL_ROOT_SELECTORS) {
    for (const el of document.querySelectorAll(sel)) {
      if (isVisible(el) && panelHasLeadContent(el)) return el;
    }
  }

  for (const aside of document.querySelectorAll('aside.scaffold-layout__aside')) {
    if (isVisible(aside) && panelHasLeadContent(aside)) return aside;
  }
  return null;
}

/** Panel open = visible lead UI (not URL query params — SN often keeps URL unchanged). */
export function hasLeadPanelOpen(): boolean {
  return findLeadPanelRoot() != null;
}

function isCloseIconButton(btn: HTMLButtonElement): boolean {
  if (
    btn.querySelector(
      'svg[data-test-icon="close-small"], li-icon[type="close"], use[href="#close-small"]',
    )
  ) {
    return true;
  }
  const label = (btn.getAttribute('aria-label') ?? '').toLowerCase();
  return label.includes('close') || label.includes('dismiss');
}

export function findLeadPanelCloseButtons(): HTMLButtonElement[] {
  const panel = findLeadPanelRoot();
  if (!panel) return [];

  const seen = new Set<HTMLButtonElement>();
  for (const sel of CLOSE_BUTTON_SELECTORS) {
    panel.querySelectorAll(sel).forEach((el) => {
      if (el instanceof HTMLButtonElement && isVisible(el)) seen.add(el);
    });
  }
  panel.querySelectorAll('button.artdeco-button--circle').forEach((el) => {
    if (el instanceof HTMLButtonElement && isVisible(el) && isCloseIconButton(el)) {
      seen.add(el);
    }
  });
  return [...seen];
}

function dispatchEscape(): void {
  const init = {
    key: 'Escape',
    code: 'Escape',
    keyCode: 27,
    which: 27,
    bubbles: true,
    cancelable: true,
  };
  for (const type of ['keydown', 'keyup'] as const) {
    document.dispatchEvent(new KeyboardEvent(type, init));
    document.body.dispatchEvent(new KeyboardEvent(type, init));
    window.dispatchEvent(new KeyboardEvent(type, init));
  }
}

function clickOutsidePanel(): void {
  const panel = findLeadPanelRoot();
  if (!panel) return;

  const overlay = document.querySelector(
    '.artdeco-modal__overlay, [class*="modal-overlay"]',
  ) as HTMLElement | null;
  if (overlay && isVisible(overlay)) {
    overlay.click();
    return;
  }

  const results = document.querySelector(
    '#search-results-container, [data-x--search-results-container], ol.search-results__result-list',
  ) as HTMLElement | null;
  if (results) {
    const rect = results.getBoundingClientRect();
    const x = Math.min(rect.left + 24, rect.right - 24);
    const y = Math.min(rect.top + 24, rect.bottom - 24);
    const target = document.elementFromPoint(x, y) as HTMLElement | null;
    target?.click();
  }
}

/** Try DOM-only dismiss; returns whether panel still appears open. */
export async function closeLeadPanelAsync(): Promise<boolean> {
  for (let attempt = 0; attempt < 8; attempt++) {
    const buttons = findLeadPanelCloseButtons();
    for (const btn of buttons) {
      btn.focus();
      btn.click();
      await sleep(180);
    }
    dispatchEscape();
    clickOutsidePanel();
    await sleep(350);
    if (!hasLeadPanelOpen()) return false;
  }
  return hasLeadPanelOpen();
}
