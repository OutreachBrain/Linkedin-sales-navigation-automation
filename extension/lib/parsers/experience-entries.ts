import type { ExperienceEntry } from '../types';
import {
  isExperienceSectionMetadata,
  isInvalidProspectFieldValue,
} from '../prospect-field-quality';
import { queryFirst, textOf } from '../sales-nav/selectors';

export function parseDateRange(raw: string): {
  startDate: string | null;
  endDate: string | null;
  isCurrent: boolean;
} {
  const t = raw.trim();
  if (!t) {
    return { startDate: null, endDate: null, isCurrent: false };
  }
  const isCurrent = /\bpresent\b/i.test(t);
  const parts = t.split(/\s*[·–—-]\s*/).map((p) => p.trim()).filter(Boolean);
  if (parts.length >= 2) {
    const last = parts[parts.length - 1] ?? '';
    const current = isCurrent || /\bpresent\b/i.test(last);
    return {
      startDate: parts[0] ?? null,
      endDate: current ? null : last,
      isCurrent: current,
    };
  }
  if (isCurrent) {
    return { startDate: t.replace(/\bpresent\b/i, '').trim() || null, endDate: null, isCurrent: true };
  }
  return { startDate: t, endDate: null, isCurrent: false };
}

function parseExperienceLi(
  li: Element,
  inheritedCompany: string | null,
): ExperienceEntry[] {
  const companyFromLi = textOf(
    queryFirst(li, [
      '[data-anonymize="company-name"]',
      'span[data-anonymize="company"]',
    ]),
  );
  const title = textOf(
    queryFirst(li, [
      '[data-anonymize="position-title"]',
      '.t-bold span[aria-hidden="true"]',
      'span[data-anonymize="title"]',
    ]),
  );

  const nestedLists = li.querySelectorAll(':scope > ul, :scope > ol');
  const entries: ExperienceEntry[] = [];

  if (nestedLists.length > 0 && !title) {
    const groupCompany =
      sanitizeCompany(companyFromLi) ?? inheritedCompany;
    nestedLists.forEach((list) => {
      list.querySelectorAll(':scope > li').forEach((nestedLi) => {
        entries.push(...parseExperienceLi(nestedLi, groupCompany));
      });
    });
    return entries;
  }

  const company = sanitizeCompany(companyFromLi) ?? inheritedCompany;
  const dateRaw = textOf(
    queryFirst(li, [
      '[data-anonymize="date-range"]',
      '.t-14.t-normal.t-black--light span[aria-hidden="true"]',
      'span[data-anonymize="date-range"]',
    ]),
  );
  const location = textOf(queryFirst(li, ['[data-anonymize="location"]']));
  const description = textOf(
    queryFirst(li, [
      '[data-anonymize="position-body"]',
      '.inline-show-more-text',
      '.pv-shared-text-with-see-more',
    ]),
  );

  const cleanTitle = sanitizeRoleField(title || '');
  const cleanCompany = sanitizeRoleField(company || '');
  const cleanDescription = sanitizeRoleField(description);

  if (!cleanTitle && !cleanCompany && !cleanDescription) {
    return entries;
  }

  const { startDate, endDate, isCurrent } = parseDateRange(dateRaw);
  entries.push({
    title: cleanTitle,
    company: cleanCompany,
    startDate,
    endDate,
    isCurrent: isCurrent || /\bpresent\b/i.test(dateRaw),
    location: sanitizeRoleField(location),
    description: cleanDescription,
  });
  return entries;
}

function sanitizeRoleField(value: string): string | null {
  const t = value.trim();
  if (!t || isInvalidProspectFieldValue(t) || isExperienceSectionMetadata(t)) {
    return null;
  }
  return t;
}

function sanitizeCompany(value: string): string | null {
  return sanitizeRoleField(value);
}

/** Parse visible experience list items inside the lead panel. */
export function parseExperienceEntriesFromPanel(
  panel: Element,
): ExperienceEntry[] {
  const roots = [
    ...panel.querySelectorAll('[data-sn-view-name="lead-experience"]'),
    ...panel.querySelectorAll('section[id*="experience"]'),
  ];
  const scope =
    roots.find((r) => r.querySelector('li, [data-anonymize="position-title"]')) ??
    panel;

  const listSet = new Set<Element>();
  scope.querySelectorAll(':scope > ul, ul.artdeco-list').forEach((el) => {
    listSet.add(el);
  });
  const entries: ExperienceEntry[] = [];

  const listsToWalk = listSet.size > 0 ? [...listSet] : [scope];

  for (const list of listsToWalk) {
    const items =
      list === scope
        ? [...scope.querySelectorAll('li.artdeco-list__item')]
        : [...list.querySelectorAll(':scope > li')];
    for (const li of items) {
      entries.push(...parseExperienceLi(li, null));
    }
  }

  if (entries.length === 0) {
    scope.querySelectorAll('li.artdeco-list__item').forEach((li) => {
      entries.push(...parseExperienceLi(li, null));
    });
  }

  return entries
    .filter(
      (e) =>
        !isExperienceSectionMetadata(e.title ?? '') &&
        !isExperienceSectionMetadata(e.company ?? '') &&
        !isInvalidProspectFieldValue(e.title) &&
        !isInvalidProspectFieldValue(e.company),
    )
    .slice(0, 24);
}

export function formatExperienceEntriesForApi(
  entries: ExperienceEntry[],
): string {
  return entries
    .map((e) => {
      const head = [e.title, e.company ? `@ ${e.company}` : null]
        .filter(Boolean)
        .join(' ');
      const dates = [e.startDate, e.endDate ?? (e.isCurrent ? 'Present' : null)]
        .filter(Boolean)
        .join(' – ');
      return [
        head,
        dates ? `(${dates})` : null,
        e.location,
        e.description,
      ]
        .filter(Boolean)
        .join('\n');
    })
    .join('\n\n');
}
