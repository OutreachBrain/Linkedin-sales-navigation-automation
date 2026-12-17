import {
  listVisibleMenuItemLabels,
  menuLooksLikeLeadProfileMenu,
} from './linkedin-url-menu-inspect';

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function isVisible(el: Element): boolean {
  const view = el.ownerDocument.defaultView;
  if (view && typeof view.getComputedStyle === 'function') {
    const style = view.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    if (Number(style.opacity) < 0.05) return false;
  }
  const rect = el.getBoundingClientRect();
  if (rect.width >= 2 && rect.height >= 2) return true;
  return rect.width === 0 && rect.height === 0;
}

/** Strong success check: both profile menu actions present. */
export function profileActionMenuVerified(labels: string[]): boolean {
  const joined = labels.join('\n').toLowerCase();
  return (
    joined.includes('view linkedin profile') &&
    joined.includes('copy linkedin') &&
    joined.includes('url')
  );
}

function menuItemTextMatchesLeadMenu(text: string): boolean {
  const t = text.toLowerCase();
  return (
    t.includes('view linkedin profile') ||
    (t.includes('copy linkedin') && t.includes('url')) ||
    t.includes('add note')
  );
}

function findMenuRootFromItem(item: Element): Element {
  return (
    item.closest(
      '[role="menu"], [role="listbox"], .artdeco-dropdown__content, div.artdeco-dropdown__content--is-open',
    ) ?? item.parentElement ??
    item
  );
}

/** Scan entire document (including body portals) for the lead profile action menu. */
export function findLeadProfileMenuGlobally(doc: Document): {
  menu: Element | null;
  labels: string[];
  foundVia: string;
  profileMenuOpened: boolean;
} {
  const controlsIds = new Set<string>();
  doc.querySelectorAll('button[aria-controls]').forEach((btn) => {
    const id = btn.getAttribute('aria-controls');
    if (id) controlsIds.add(id);
  });
  for (const id of controlsIds) {
    const controlled = doc.getElementById(id);
    if (controlled && isVisible(controlled)) {
      const labels = listVisibleMenuItemLabels(controlled);
      if (profileActionMenuVerified(labels)) {
        return {
          menu: controlled,
          labels,
          foundVia: `aria-controls#${id}`,
          profileMenuOpened: true,
        };
      }
      if (menuLooksLikeLeadProfileMenu(labels) || labels.some(menuItemTextMatchesLeadMenu)) {
        return {
          menu: controlled,
          labels,
          foundVia: `aria-controls#${id}`,
          profileMenuOpened: profileActionMenuVerified(labels),
        };
      }
    }
  }

  const menuSelectors = [
    '[role="menu"]',
    '[role="listbox"]',
    '.artdeco-dropdown__content',
    'div.artdeco-dropdown__content--is-open',
  ].join(', ');

  for (const menu of doc.querySelectorAll(menuSelectors)) {
    if (!isVisible(menu)) continue;
    const labels = listVisibleMenuItemLabels(menu);
    if (profileActionMenuVerified(labels)) {
      return {
        menu,
        labels,
        foundVia: 'global-menu-labels-verified',
        profileMenuOpened: true,
      };
    }
  }

  for (const menu of doc.querySelectorAll(menuSelectors)) {
    if (!isVisible(menu)) continue;
    const labels = listVisibleMenuItemLabels(menu);
    if (menuLooksLikeLeadProfileMenu(labels)) {
      return {
        menu,
        labels,
        foundVia: 'global-menu-labels',
        profileMenuOpened: profileActionMenuVerified(labels),
      };
    }
  }

  for (const item of doc.querySelectorAll('[role="menuitem"], li.artdeco-dropdown__item')) {
    if (!isVisible(item)) continue;
    const text = item.textContent ?? '';
    if (!menuItemTextMatchesLeadMenu(text)) continue;
    const menu = findMenuRootFromItem(item);
    const labels = listVisibleMenuItemLabels(menu);
    return {
      menu,
      labels,
      foundVia: 'global-menuitem-text',
      profileMenuOpened: profileActionMenuVerified(labels),
    };
  }

  return { menu: null, labels: [], foundVia: 'none', profileMenuOpened: false };
}

export async function waitForLeadProfileMenuGlobally(
  doc: Document,
  timeoutMs = 2000,
  pollMs = 150,
): Promise<{
  menu: Element | null;
  labels: string[];
  foundVia: string;
  profileMenuOpened: boolean;
  waitedMs: number;
}> {
  const started = Date.now();

  const immediate = findLeadProfileMenuGlobally(doc);
  if (immediate.profileMenuOpened && immediate.menu) {
    return { ...immediate, waitedMs: 0 };
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = (result: ReturnType<typeof findLeadProfileMenuGlobally>) => {
      if (settled) return;
      settled = true;
      observer.disconnect();
      clearInterval(pollId);
      clearTimeout(timeoutId);
      resolve({ ...result, waitedMs: Date.now() - started });
    };

    const observer = new MutationObserver(() => {
      const hit = findLeadProfileMenuGlobally(doc);
      if (hit.profileMenuOpened && hit.menu) finish(hit);
    });
    observer.observe(doc.body, { childList: true, subtree: true, attributes: true });

    const pollId = window.setInterval(() => {
      const hit = findLeadProfileMenuGlobally(doc);
      if (hit.profileMenuOpened && hit.menu) finish(hit);
    }, pollMs);

    const timeoutId = window.setTimeout(() => {
      finish(findLeadProfileMenuGlobally(doc));
    }, timeoutMs);
  });
}
