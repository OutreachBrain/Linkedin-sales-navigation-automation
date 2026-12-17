import type { LatestExperience } from '../types';
import { stripDurationFromDateLine } from '../profile-enrichment';
import {
  isExperienceSectionMetadata,
  sanitizeProspectFieldValue,
} from '../prospect-field-quality';
import { queryFirst } from '../sales-nav/selectors';

const LOG_PREFIX = '[latest-experience]';

const MONTH = '(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)';

/** LinkedIn-visible date range (e.g. Feb 2023–Present, 2021–Present). */
export const LINKEDIN_EXPERIENCE_DATE_RANGE_RE = new RegExp(
  `(?:${MONTH}\\s+\\d{4}|\\d{4})\\s*[–—-]\\s*(?:Present|${MONTH}\\s+\\d{4}|\\d{4})`,
  'i',
);

const DURATION_ONLY_RE = /^\d+\s+yrs?(?:\s+\d+\s*mos?)?(?:\s+\d+\s*mos?)?$/i;

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function text(el: Element | null | undefined): string {
  return (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
}

function sanitizeField(value: string | null | undefined): string | null {
  if (!value) return null;
  const v = sanitizeProspectFieldValue(value);
  return v ?? null;
}

function directChildLis(ul: Element): Element[] {
  return [...ul.children].filter((c) => c.tagName === 'LI');
}

/** Visible section whose heading normalizes to "Experience". */
export function findExperienceSection(panel: Element): Element | null {
  for (const el of panel.querySelectorAll('h1, h2, h3, h4, span, div, p')) {
    const label = text(el);
    if (!/^experience$/i.test(label)) continue;
    const region =
      el.closest('[data-sn-view-name="lead-experience"]') ??
      el.closest('section[id*="experience"]') ??
      el.closest('section') ??
      el.parentElement;
    if (region && panel.contains(region)) return region;
  }

  return (
    queryFirst(panel, ['[data-sn-view-name="lead-experience"]']) ??
    panel.querySelector('section[id*="experience"]')
  );
}

function listRootInSection(section: Element): Element | null {
  for (const ul of section.querySelectorAll('ul')) {
    const lis = directChildLis(ul);
    if (lis.length === 0) continue;
    const looksLikeExperience = lis.some(
      (li) =>
        li.querySelector('[data-anonymize="job-title"]') ||
        li.querySelector('[data-anonymize="company-name"]'),
    );
    if (looksLikeExperience) return ul;
  }
  return null;
}

export function getTopLevelExperienceEntries(section: Element): Element[] {
  const root = listRootInSection(section);
  if (!root) return [];
  return directChildLis(root);
}

export function findDateRangeInEntry(entry: Element): string | null {
  const matches: string[] = [];

  for (const el of entry.querySelectorAll('span, p, time, div')) {
    const t = text(el);
    if (!t || t.length > 120 || DURATION_ONLY_RE.test(t)) continue;
    const m = t.match(LINKEDIN_EXPERIENCE_DATE_RANGE_RE);
    if (m?.[0]) matches.push(m[0]);
  }

  const full = text(entry);
  const fullMatch = full.match(LINKEDIN_EXPERIENCE_DATE_RANGE_RE);
  if (fullMatch?.[0]) matches.push(fullMatch[0]);

  if (matches.length === 0) return null;
  return stripDurationFromDateLine(matches[0]!.replace(/\s+/g, ' ').trim());
}

function parentLevelCompany(li: Element): Element | null {
  for (const child of li.children) {
    if (child.tagName === 'UL') continue;
    const hit = child.matches('[data-anonymize="company-name"]')
      ? child
      : child.querySelector('[data-anonymize="company-name"]');
    if (hit && !li.querySelector('ul')?.contains(hit)) return hit;
  }
  return null;
}

function parentLevelJobTitle(li: Element): Element | null {
  for (const child of li.children) {
    if (child.tagName === 'UL') continue;
    const hit =
      child.matches('h2[data-anonymize="job-title"], h3[data-anonymize="job-title"]')
        ? child
        : child.querySelector('h2[data-anonymize="job-title"], h3[data-anonymize="job-title"]');
    if (hit && !li.querySelector('ul')?.contains(hit)) return hit;
  }
  return null;
}

export function isGroupedCompanyEntry(li: Element): boolean {
  const nestedUl = [...li.children].find((c) => c.tagName === 'UL');
  if (!nestedUl) return false;
  const nestedPosition = directChildLis(nestedUl)[0] ?? nestedUl.querySelector('li');
  if (!nestedPosition) return false;
  const nestedTitle = nestedPosition.querySelector('[data-anonymize="job-title"]');
  if (!nestedTitle) return false;
  const directTitle = parentLevelJobTitle(li);
  if (directTitle) return false;
  return parentLevelCompany(li) != null;
}

function extractDescription(entry: Element, title: string | null, company: string | null, date: string | null): string | null {
  const banned = new Set(
    [title, company, date].filter(Boolean).map((s) => s!.toLowerCase()),
  );

  for (const sel of [
    '[data-anonymize="position-body"]',
    '[data-anonymize="description"]',
  ]) {
    const el = entry.querySelector(sel);
    if (!el) continue;
    const d = sanitizeField(text(el));
    if (!d) continue;
    if (banned.has(d.toLowerCase())) continue;
    if (LINKEDIN_EXPERIENCE_DATE_RANGE_RE.test(d)) continue;
    if (DURATION_ONLY_RE.test(d)) continue;
    return d;
  }

  for (const p of entry.querySelectorAll('p, div')) {
    if (p.querySelector('[data-anonymize="job-title"], [data-anonymize="company-name"]')) {
      continue;
    }
    const d = sanitizeField(text(p));
    if (!d || d.length < 12) continue;
    if (banned.has(d.toLowerCase())) continue;
    if (LINKEDIN_EXPERIENCE_DATE_RANGE_RE.test(d)) continue;
    if (DURATION_ONLY_RE.test(d)) continue;
    if (/^(full-time|part-time|contract|remote|on-site)/i.test(d)) continue;
    return d;
  }

  return null;
}

function parseNormalEntry(li: Element): LatestExperience | null {
  const titleEl =
    parentLevelJobTitle(li) ??
    li.querySelector('h2[data-anonymize="job-title"], h3[data-anonymize="job-title"]');
  const companyEl =
    parentLevelCompany(li) ??
    li.querySelector('p[data-anonymize="company-name"], h2[data-anonymize="company-name"]');

  const title = sanitizeField(text(titleEl));
  const company = sanitizeField(text(companyEl));

  if (isExperienceSectionMetadata(title ?? '') || isExperienceSectionMetadata(company ?? '')) {
    return null;
  }
  if (!title && !company) return null;
  if (!title && company && li.querySelector('ul [data-anonymize="job-title"]')) {
    return null;
  }

  const date = findDateRangeInEntry(li);
  const description = extractDescription(li, title, company, date);

  return { title, company, date, description };
}

function parseGroupedEntry(li: Element): LatestExperience | null {
  const companyEl = parentLevelCompany(li);
  const company = sanitizeField(text(companyEl));
  if (!company || isExperienceSectionMetadata(company)) return null;

  const nestedUl = [...li.children].find((c) => c.tagName === 'UL');
  const nestedLi = nestedUl ? directChildLis(nestedUl)[0] : null;
  if (!nestedLi) return null;

  const titleEl = nestedLi.querySelector('[data-anonymize="job-title"]');
  const title = sanitizeField(text(titleEl));
  if (!title || isExperienceSectionMetadata(title)) return null;

  const date = findDateRangeInEntry(nestedLi);
  const description = extractDescription(nestedLi, title, company, date);

  return { title, company, date, description };
}

export function extractLatestExperience(
  experienceSection: Element,
): LatestExperience | null {
  const entries = getTopLevelExperienceEntries(experienceSection);
  console.log(`${LOG_PREFIX} Top-level experience entries: ${entries.length}`);

  for (const li of entries) {
    const grouped = isGroupedCompanyEntry(li);
    const parsed = grouped ? parseGroupedEntry(li) : parseNormalEntry(li);
    if (!parsed) continue;
    if (!parsed.title && !parsed.company) continue;

    console.log(`${LOG_PREFIX} First entry grouped: ${grouped}`);
    console.log(`${LOG_PREFIX} Title: ${parsed.title ?? '(none)'}`);
    console.log(`${LOG_PREFIX} Company: ${parsed.company ?? '(none)'}`);
    console.log(`${LOG_PREFIX} Date: ${parsed.date ?? '(none)'}`);
    console.log(
      `${LOG_PREFIX} Description found: ${parsed.description ? 'true' : 'false'}`,
    );
    return parsed;
  }

  console.log(`${LOG_PREFIX} No valid experience entry parsed`);
  if (entries[0]) {
    console.log(
      `${LOG_PREFIX} First entry outerHTML: ${entries[0].outerHTML.slice(0, 1200)}`,
    );
  }
  return null;
}

export async function waitForExperienceEntries(
  section: Element,
  timeoutMs = 2500,
  pollMs = 150,
): Promise<boolean> {
  const ready = () =>
    section.querySelector('[data-anonymize="job-title"]') != null ||
    getTopLevelExperienceEntries(section).length > 0;

  if (ready()) return true;

  if (typeof MutationObserver === 'undefined') {
    const started = Date.now();
    while (Date.now() - started < timeoutMs) {
      await sleep(pollMs);
      if (ready()) return true;
    }
    return ready();
  }

  return new Promise((resolve) => {
    let settled = false;
    const done = (hit: boolean) => {
      if (settled) return;
      settled = true;
      observer.disconnect();
      clearInterval(pollId);
      clearTimeout(timeoutId);
      resolve(hit);
    };

    const check = () => {
      if (ready()) done(true);
    };

    const observer = new MutationObserver(check);
    observer.observe(section, { childList: true, subtree: true, attributes: true });
    const pollId = setInterval(check, pollMs);
    const timeoutId = setTimeout(() => done(ready()), timeoutMs);
  });
}

export function clickShowMoreInExperienceEntry(entry: Element, maxClicks = 3): void {
  for (let i = 0; i < maxClicks; i++) {
    const buttons = [...entry.querySelectorAll('button, a[role="button"]')].filter(
      (btn) => {
        const label = text(btn);
        const aria = btn.getAttribute('aria-label') ?? '';
        return (
          /^(show|see)\s+more/i.test(label) ||
          /show more/i.test(aria) ||
          /see more/i.test(aria)
        );
      },
    );
    if (buttons.length === 0) break;
    (buttons[0] as HTMLElement).click();
  }
}

export async function extractLatestExperienceFromLeadPanel(
  panel: Element,
): Promise<LatestExperience | null> {
  const experienceSection = findExperienceSection(panel);
  console.log(
    `${LOG_PREFIX} Experience section found: ${experienceSection != null}`,
  );
  if (!experienceSection) return null;

  await waitForExperienceEntries(experienceSection);

  const entries = getTopLevelExperienceEntries(experienceSection);
  const first = entries[0];
  if (first) {
    clickShowMoreInExperienceEntry(first);
    await sleep(120);
  }

  return extractLatestExperience(experienceSection);
}
