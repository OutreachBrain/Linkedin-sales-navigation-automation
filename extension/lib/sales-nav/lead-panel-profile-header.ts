import { findLeadPanelRoot } from './lead-panel';
import { queryFirst, textOf } from './selectors';

function isVisible(el: Element): boolean {
  const view = el.ownerDocument.defaultView;
  if (view && typeof view.getComputedStyle === 'function') {
    const style = view.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
  }
  const rect = el.getBoundingClientRect();
  if (rect.width >= 4 && rect.height >= 4) return true;
  return rect.width === 0 && rect.height === 0;
}

const NAME_SELECTORS = [
  '[data-anonymize="person-name"]',
  'h1[data-anonymize="person-name"]',
];

function buttonLabel(el: Element): string {
  return (el.getAttribute('aria-label') ?? el.textContent ?? '').trim();
}

function isSaveButton(el: Element): boolean {
  return buttonLabel(el).toLowerCase().includes('save');
}

function isMessageButton(el: Element): boolean {
  const t = buttonLabel(el).toLowerCase();
  return t.includes('message') && !t.includes('more');
}

function headerHasLeadActions(header: Element): boolean {
  const buttons = header.querySelectorAll('button, a[role="button"]');
  let hasMessageOrSave = false;
  let hasOverflowCandidate = false;
  for (const el of buttons) {
    if (!isVisible(el)) continue;
    if (isSaveButton(el) || isMessageButton(el)) hasMessageOrSave = true;
    if (isOverflowCandidate(el)) hasOverflowCandidate = true;
  }
  return hasMessageOrSave && hasOverflowCandidate;
}

function isDismissOrPrimaryAction(label: string): boolean {
  const t = label.toLowerCase();
  return (
    t.includes('message') ||
    t.includes('save') ||
    t.includes('close') ||
    t.includes('dismiss') ||
    t.includes('connect') ||
    t.includes('inmail')
  );
}

function isOverflowCandidate(el: Element): boolean {
  const label = buttonLabel(el).toLowerCase();
  if (isDismissOrPrimaryAction(label)) return false;
  return (
    el.classList.contains('artdeco-dropdown__trigger') ||
    label.includes('more') ||
    Boolean(
      el.querySelector(
        'svg[data-test-icon="overflow-web-ios-small"], li-icon[type="overflow-web-ios-small"]',
      ),
    )
  );
}

/** Header band for the open lead: name + Save / Message / … */
export function findLeadProfileHeader(panel: Element): Element | null {
  const nameEl = queryFirst(panel, NAME_SELECTORS);
  if (!nameEl) return null;

  let node: Element | null = nameEl;
  for (let depth = 0; depth < 14 && node && panel.contains(node); depth++) {
    if (headerHasLeadActions(node) && node.contains(nameEl)) {
      return node;
    }
    node = node.parentElement;
  }

  const fallback = nameEl.closest(
    [
      '[data-sn-view-name="lead-panel-profile-card"]',
      '[class*="profile-top-card"]',
      '[class*="lead-actions"]',
      'header',
      'section',
    ].join(', '),
  );
  return fallback ?? nameEl.parentElement;
}

export function readLeadNameFromPanel(panel: Element): string | null {
  const header = findLeadProfileHeader(panel) ?? panel;
  const name = textOf(queryFirst(header, NAME_SELECTORS));
  return name || null;
}

/** Smallest header subtree that contains both Save and Message. */
export function findSaveMessageActionCluster(header: Element): Element | null {
  const buttons = [...header.querySelectorAll('button')].filter(isVisible);
  const save = buttons.find(isSaveButton);
  const message = buttons.find(isMessageButton);
  if (!save && !message) return null;

  let node: Element | null = save ?? message ?? null;
  while (node && header.contains(node)) {
    const scoped = [...node.querySelectorAll('button')].filter(isVisible);
    const hasSave = scoped.some(isSaveButton);
    const hasMessage = scoped.some(isMessageButton);
    if (hasSave && hasMessage) return node;
    node = node.parentElement;
  }
  return save?.parentElement ?? message?.parentElement ?? null;
}

/** … buttons adjacent to Save/Message in the profile header (structural). */
export function findHeaderMoreButtonsNearActions(
  header: Element,
): HTMLButtonElement[] {
  const cluster = findSaveMessageActionCluster(header);
  const scope = cluster ?? header;
  const candidates: HTMLButtonElement[] = [];
  scope.querySelectorAll('button').forEach((el) => {
    if (el.tagName !== 'BUTTON' || !isVisible(el)) return;
    if (!isOverflowCandidate(el)) return;
    candidates.push(el as HTMLButtonElement);
  });
  return candidates;
}

/** All visible …-like buttons under the open lead panel (for debug comparison). */
export function findAllMoreLikeButtonsInPanel(panel: Element): HTMLButtonElement[] {
  const out: HTMLButtonElement[] = [];
  panel.querySelectorAll('button').forEach((el) => {
    if (el.tagName !== 'BUTTON' || !isVisible(el)) return;
    if (!isOverflowCandidate(el)) return;
    out.push(el as HTMLButtonElement);
  });
  return out;
}

/** Overflow … control scoped to Save/Message cluster; fallback to header scan. */
export function findHeaderOverflowMenuButton(
  header: Element,
): HTMLButtonElement | null {
  const nearActions = findHeaderMoreButtonsNearActions(header);
  if (nearActions.length > 0) return nearActions[0]!;

  const candidates: HTMLButtonElement[] = [];
  header.querySelectorAll('button.artdeco-dropdown__trigger').forEach((el) => {
    if (el.tagName === 'BUTTON' && isVisible(el)) {
      candidates.push(el as HTMLButtonElement);
    }
  });

  header.querySelectorAll('button').forEach((el) => {
    if (el.tagName !== 'BUTTON' || !isVisible(el)) return;
    const btn = el as HTMLButtonElement;
    if (candidates.includes(btn)) return;
    if (!isOverflowCandidate(el)) return;
    candidates.push(btn);
  });

  return candidates[0] ?? null;
}

export function findOpenLeadPanelContext(): {
  panel: Element;
  header: Element;
  leadName: string | null;
} | null {
  const panel = findLeadPanelRoot();
  if (!panel) return null;
  const header = findLeadProfileHeader(panel);
  if (!header) return null;
  return {
    panel,
    header,
    leadName: readLeadNameFromPanel(panel),
  };
}
