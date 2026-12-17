import { cleanFullProfileAboutText, decodeHtmlEntities } from '../profile-enrichment';
import { queryFirst } from '../sales-nav/selectors';

const LOG_PREFIX = '[about-section]';

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function asHtml(el: Element): HTMLElement {
  return el as HTMLElement;
}

/** Section whose visible heading normalizes to "About". */
export function findAboutSection(panel: Element): HTMLElement | null {
  for (const el of panel.querySelectorAll('h1, h2, h3, h4, span, div, p')) {
    const label = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (!/^about$/i.test(label)) continue;
    const region =
      el.closest('[data-sn-view-name="lead-about"]') ??
      el.closest('section[id*="about"]') ??
      el.closest('section') ??
      el.parentElement;
    if (region && panel.contains(region)) return asHtml(region);
  }

  const fallback = queryFirst(panel, [
    '[data-sn-view-name="lead-about"]',
    'section[id*="about"]',
  ]);
  return fallback ? asHtml(fallback) : null;
}

export function findAboutContentContainer(aboutSection: Element): HTMLElement | null {
  const scoped =
    queryFirst(aboutSection, [
      '[data-anonymize="about"]',
      '[data-sn-view-name="lead-about-content"]',
    ]) ?? aboutSection.querySelector('[class*="about"]');

  if (scoped) return asHtml(scoped);

  for (const el of aboutSection.querySelectorAll('div, p, section')) {
    if (el.querySelector('button[data-test-expand-button]')) {
      return asHtml(el);
    }
  }

  return asHtml(aboutSection);
}

export function cleanAboutTextFromContainer(container: HTMLElement): string {
  const clone = container.cloneNode(true) as HTMLElement;
  clone
    .querySelectorAll('button, [data-test-expand-button], .button-text')
    .forEach((el) => el.remove());

  let t = clone.innerText.replace(/\u00a0/g, ' ');
  t = decodeHtmlEntities(t);
  t = t.replace(/^About\s*$/im, '');
  t = t.replace(/^\s*…?\s*Show more\s*$/gim, '');
  t = t.replace(/^\s*Show less\s*$/gim, '');
  t = t.replace(/\s*…\s*Show more\s*/gi, '');
  t = t.replace(/\s*Show less\s*/gi, '');
  t = t.replace(/\n{3,}/g, '\n\n').trim();
  return t;
}

export function getAboutText(aboutSection: Element): string {
  const container = findAboutContentContainer(aboutSection);
  if (!container) return '';
  return cleanAboutTextFromContainer(container);
}

function expandButtonLabel(btn: Element): string {
  return (btn.textContent ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
}

export function findAboutShowMoreButton(aboutSection: Element): HTMLButtonElement | null {
  for (const btn of aboutSection.querySelectorAll('button[data-test-expand-button]')) {
    if (btn.tagName !== 'BUTTON') continue;
    const label = expandButtonLabel(btn);
    if (label.includes('show more')) {
      return btn as HTMLButtonElement;
    }
  }
  return null;
}

function dispatchMouseClickFallback(button: HTMLButtonElement): void {
  const view = button.ownerDocument.defaultView ?? undefined;
  button.dispatchEvent(
    new MouseEvent('mousedown', { bubbles: true, cancelable: true, view }),
  );
  button.dispatchEvent(
    new MouseEvent('mouseup', { bubbles: true, cancelable: true, view }),
  );
  button.dispatchEvent(
    new MouseEvent('click', { bubbles: true, cancelable: true, view }),
  );
}

function clickExpandButton(button: HTMLButtonElement, useMouseFallback: boolean): void {
  if (useMouseFallback) {
    dispatchMouseClickFallback(button);
    return;
  }
  button.click();
}

export async function waitForAboutExpansion(
  aboutSection: HTMLElement,
  previousText: string,
  timeoutMs = 3000,
): Promise<boolean> {
  const containerAtStart = findAboutContentContainer(aboutSection);
  const startedClamped =
    containerAtStart?.className.includes('clamped') === true ||
    containerAtStart?.getAttribute('data-test-clamped') === 'true';

  const isExpanded = (): boolean => {
    const currentText = getAboutText(aboutSection);
    const button = aboutSection.querySelector('button[data-test-expand-button]');
    const buttonText = button ? expandButtonLabel(button) : '';

    const container = findAboutContentContainer(aboutSection);
    const clampReleased =
      startedClamped &&
      !container?.className.includes('clamped') &&
      container?.getAttribute('data-test-clamped') !== 'true';

    return (
      currentText.length > previousText.length ||
      !button ||
      buttonText.includes('show less') ||
      clampReleased
    );
  };

  if (isExpanded()) return true;

  if (typeof MutationObserver === 'undefined') {
    const started = Date.now();
    while (Date.now() - started < timeoutMs) {
      await sleep(100);
      if (isExpanded()) return true;
    }
    return isExpanded();
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      observer.disconnect();
      clearTimeout(timeoutId);
      resolve(ok);
    };

    const observer = new MutationObserver(() => {
      if (isExpanded()) finish(true);
    });

    observer.observe(aboutSection, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
    });

    const timeoutId = setTimeout(() => finish(isExpanded()), timeoutMs);
  });
}

export async function expandAboutSection(panel: Element): Promise<void> {
  const aboutSection = findAboutSection(panel);
  console.log(`${LOG_PREFIX} About section found: ${aboutSection != null}`);
  if (!aboutSection) return;

  const beforeText = getAboutText(aboutSection);
  console.log(`${LOG_PREFIX} About length before expansion: ${beforeText.length}`);

  const expandButton = findAboutShowMoreButton(aboutSection);
  console.log(`${LOG_PREFIX} About Show more found: ${expandButton != null}`);
  if (!expandButton) return;

  clickExpandButton(expandButton, false);
  console.log(`${LOG_PREFIX} About expand clicked: true`);

  await waitForAboutExpansion(aboutSection, beforeText);
  let afterText = getAboutText(aboutSection);
  let showMoreGone = findAboutShowMoreButton(aboutSection) == null;
  let showLess =
    expandButton.isConnected &&
    expandButtonLabel(expandButton).includes('show less');
  let success =
    afterText.length > beforeText.length || showMoreGone || showLess;

  if (!success && findAboutShowMoreButton(aboutSection)) {
    clickExpandButton(expandButton, true);
    await waitForAboutExpansion(aboutSection, beforeText);
    afterText = getAboutText(aboutSection);
    showMoreGone = findAboutShowMoreButton(aboutSection) == null;
    showLess =
      expandButton.isConnected &&
      expandButtonLabel(expandButton).includes('show less');
    success =
      afterText.length > beforeText.length || showMoreGone || showLess;
  }

  console.log(`${LOG_PREFIX} About length after expansion: ${afterText.length}`);
  console.log(`${LOG_PREFIX} About expansion successful: ${success}`);

  if (!success) {
    console.log(`${LOG_PREFIX} About expand clicked: true`);
    console.log(`${LOG_PREFIX} About length before: ${beforeText.length}`);
    console.log(`${LOG_PREFIX} About length after: ${afterText.length}`);
    const container = findAboutContentContainer(aboutSection);
    if (container) {
      console.log(
        `${LOG_PREFIX} About container outerHTML: ${container.outerHTML.slice(0, 1200)}`,
      );
    }
  }
}

export function extractAboutFromLeadPanel(panel: Element): string | null {
  const aboutSection = findAboutSection(panel);
  if (!aboutSection) return null;

  const container = findAboutContentContainer(aboutSection);
  if (!container) return null;

  const raw = cleanAboutTextFromContainer(container);
  return cleanFullProfileAboutText(raw);
}
