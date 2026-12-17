function isVisible(el: Element): boolean {
  const view = el.ownerDocument.defaultView;
  if (view && typeof view.getComputedStyle === 'function') {
    const style = view.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

/** True if a modal/panel like "Sarah's Activity" appeared after a bad click. */
export function detectLeadActivityOverlay(
  doc: Document,
  leadName: string | null,
): { detected: boolean; matchedText: string | null } {
  const roots = [
    ...doc.querySelectorAll(
      '[role="dialog"], .artdeco-modal, [data-sn-view-name*="activity"], [class*="activity"]',
    ),
  ].filter(isVisible);

  const firstName = leadName?.split(/\s+/)[0]?.toLowerCase() ?? '';

  for (const root of roots) {
    const text = (root.textContent ?? '').replace(/\s+/g, ' ').trim();
    const lower = text.toLowerCase();
    if (!lower.includes('activity')) continue;

    if (leadName && lower.includes(`${firstName}'s activity`)) {
      return { detected: true, matchedText: text.slice(0, 120) };
    }
    if (leadName && lower.includes(`${leadName.toLowerCase()}'s activity`)) {
      return { detected: true, matchedText: text.slice(0, 120) };
    }
    const heading = root.querySelector('h1, h2, h3, [class*="title"]');
    const ht = heading?.textContent?.toLowerCase() ?? '';
    if (ht.includes('activity') && (!firstName || ht.includes(firstName))) {
      return {
        detected: true,
        matchedText: (heading?.textContent ?? text).slice(0, 120),
      };
    }
  }

  const bodyText = doc.body?.innerText?.toLowerCase() ?? '';
  if (firstName && bodyText.includes(`${firstName}'s activity`)) {
    return { detected: true, matchedText: `${firstName}'s Activity` };
  }

  return { detected: false, matchedText: null };
}

export function dismissActivityOverlay(doc: Document): void {
  for (const sel of [
    'button[aria-label="Dismiss"]',
    'button[aria-label="Close"]',
    'button.artdeco-modal__dismiss',
    'button[data-test-modal-close-btn]',
  ]) {
    doc.querySelectorAll(sel).forEach((btn) => {
      if (btn instanceof HTMLButtonElement && isVisible(btn)) btn.click();
    });
  }
  doc.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
  );
}
