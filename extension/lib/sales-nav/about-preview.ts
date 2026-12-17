import { visibleText } from './visible-text';

/** About/summary preview on search result cards (not profile panel). */
export const ABOUT_PREVIEW_SELECTORS = [
  '[data-anonymize="about"]',
  '[data-sn-view-name="search-results-lead-about-preview"]',
  '[data-view-name="search-results-lead-about-preview"]',
  '[data-view-name="search-results-lead-about"]',
  '.result-lockup__summary',
  'div[class*="search-result__snippet"]',
  'div[class*="about-preview"]',
  'span[data-anonymize="person-blurb"]',
];

/** Regions used to exclude About prose from role-line extraction. */
export const ABOUT_REGION_SELECTORS = [
  ...ABOUT_PREVIEW_SELECTORS,
  '[class*="lead-about"]',
  '[aria-label*="About"]',
];

const HEADLINE_LIKE_SELECTORS = [
  '[data-anonymize="headline"]',
  '.entity-result__primary-subtitle',
  '.result-lockup__highlight-keyword',
];

/** UI controls only — do not strip inline truncation ellipsis (e.g. exe…). */
const UI_SUFFIX = /\s+(?:Show more|See more|Show less|See all)\s*\.?\s*$/i;

/** Remove Sales Nav About chrome; keep truncated prospect copy verbatim. */
export function cleanAboutPreviewText(raw: string): string {
  let t = raw.replace(/\s+/g, ' ').trim();
  t = t.replace(/^About:\s*/i, '');
  t = t.replace(UI_SUFFIX, '');
  return t.trim();
}

export function isWithinAboutPreviewRegion(el: Element, row: Element): boolean {
  for (const sel of ABOUT_REGION_SELECTORS) {
    const region = el.closest(sel);
    if (region && row.contains(region)) return true;
  }
  return false;
}

function isHeadlineLikeElement(el: Element): boolean {
  return HEADLINE_LIKE_SELECTORS.some(
    (sel) => el.matches(sel) || Boolean(el.closest(sel)),
  );
}

function normalizeCompare(text: string): string {
  return text.replace(/\s+/g, ' ').trim().toLowerCase();
}

function scoreAboutCandidate(text: string): number {
  let score = text.length;
  if (/^I[''\u2019]?m\s/i.test(text)) score += 200;
  if (/\b(founder|ceo|president|owner)\b/i.test(text)) score += 50;
  if (text.includes('…')) score += 30;
  if (/^About:/i.test(text)) score -= 100;
  if (text.length > 400) score -= 80;
  return score;
}

function collectAboutCandidates(row: Element): string[] {
  const seen = new Set<string>();
  const add = (raw: string) => {
    const cleaned = cleanAboutPreviewText(raw);
    if (cleaned.length < 8) return;
    const key = normalizeCompare(cleaned);
    if (seen.has(key)) return;
    seen.add(key);
    candidates.push(cleaned);
  };

  const candidates: string[] = [];

  for (const sel of ABOUT_PREVIEW_SELECTORS) {
    row.querySelectorAll(sel).forEach((el) => {
      if (isHeadlineLikeElement(el)) return;
      add(visibleText(el));
    });
  }

  row.querySelectorAll('span, label, h3, h4, div').forEach((labelEl) => {
    const label = visibleText(labelEl).replace(/\s+/g, '');
    if (label.toLowerCase() !== 'about:') return;
    const parent = labelEl.parentElement;
    if (parent) add(visibleText(parent));
    const next = labelEl.nextElementSibling;
    if (next && next.tagName !== 'BUTTON') add(visibleText(next));
  });

  row.querySelectorAll('div, section, p, li, span').forEach((el) => {
    if (isHeadlineLikeElement(el)) return;
    const t = visibleText(el);
    if (!/^About:\s+.+/i.test(t)) return;
    if (t.length > 600) return;
    add(t);
  });

  return candidates;
}

function pickBestAboutCandidate(
  candidates: string[],
  headline: string,
): string | undefined {
  const h = normalizeCompare(headline);
  let best: string | undefined;
  let bestScore = -1;

  for (const c of candidates) {
    const n = normalizeCompare(c);
    if (h && (n === h || h.includes(n))) continue;
    const score = scoreAboutCandidate(c);
    if (score > bestScore) {
      bestScore = score;
      best = c;
    }
  }
  return best;
}

/**
 * Visible About/summary preview exactly as shown (including truncation e.g. "exe…").
 */
export function extractVisibleAboutPreview(
  row: Element,
  headline: string,
): string | undefined {
  const candidates = collectAboutCandidates(row);
  return pickBestAboutCandidate(candidates, headline);
}
