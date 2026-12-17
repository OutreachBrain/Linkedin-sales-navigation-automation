import type { ExperienceEntry } from '../types';
import { isExperienceSectionMetadata, isInvalidProspectFieldValue } from '../prospect-field-quality';
import { parseDateRange } from './experience-entries';

const DURATION_LINE =
  /^\d+\s+yrs?(?:\s+\d+\s*mos?)?(?:\s+\d+\s*mos?)?$/i;

/** Visible SN date line e.g. Jul 2021–Present or Aug 2015–Dec 2020 */
export function isDateRangeLine(line: string): boolean {
  const t = line.trim();
  if (!t) return false;
  if (DURATION_LINE.test(t)) return false;
  if (isExperienceSectionMetadata(t)) return false;
  return (
    /\b\d{4}\s*[–—-]\s*(Present|[A-Za-z]{3,9}\s+\d{4})\b/i.test(t) ||
    /^[A-Za-z]{3,9}\s+\d{4}\s*[–—-]\s*Present$/i.test(t)
  );
}

function isDurationLine(line: string): boolean {
  return DURATION_LINE.test(line.trim());
}

function isMetadataLine(line: string): boolean {
  return isExperienceSectionMetadata(line) || isInvalidProspectFieldValue(line);
}

function isValidExperienceEntry(entry: ExperienceEntry): boolean {
  if (isMetadataLine(entry.title ?? '') || isMetadataLine(entry.company ?? '')) {
    return false;
  }
  if (!entry.title && !entry.company) return false;
  if (!entry.startDate && !entry.isCurrent) return false;
  return true;
}

function parseBlockLines(lines: string[]): ExperienceEntry | null {
  const dateIdx = lines.findIndex((l) => isDateRangeLine(l));
  if (dateIdx < 0) return null;

  const before = lines
    .slice(0, dateIdx)
    .filter((l) => !isDurationLine(l) && !isMetadataLine(l));

  let title: string | null = null;
  let company: string | null = null;
  if (before.length >= 2) {
    title = before[before.length - 2] ?? null;
    company = before[before.length - 1] ?? null;
  } else if (before.length === 1) {
    title = before[0] ?? null;
  }

  const { startDate, endDate, isCurrent } = parseDateRange(lines[dateIdx] ?? '');
  let location: string | null = null;
  let description: string | null = null;
  for (let i = dateIdx + 1; i < lines.length; i++) {
    const line = lines[i]!;
    if (isDurationLine(line) || isDateRangeLine(line) || isMetadataLine(line)) {
      continue;
    }
    if (!location) {
      location = line;
      continue;
    }
    if (!description) {
      description = line;
      break;
    }
  }

  const entry: ExperienceEntry = {
    title: title || null,
    company: company || null,
    startDate,
    endDate,
    isCurrent: isCurrent || /\bpresent\b/i.test(lines[dateIdx] ?? ''),
    location,
    description,
  };
  return isValidExperienceEntry(entry) ? entry : null;
}

/** Parse plain-text experience section when DOM structure is unavailable. */
export function parseExperienceEntriesFromRawText(
  raw: string,
): ExperienceEntry[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];

  const lines = trimmed
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !isMetadataLine(l));

  const entries: ExperienceEntry[] = [];
  let i = 0;
  while (i < lines.length) {
    const slice = lines.slice(i);
    const dateOffset = slice.findIndex((l) => isDateRangeLine(l));
    if (dateOffset < 0) break;

    let end = dateOffset + 1;
    while (end < slice.length && isDurationLine(slice[end]!)) end++;
    if (
      end < slice.length &&
      !isDateRangeLine(slice[end]!) &&
      !isMetadataLine(slice[end]!)
    ) {
      end++;
    }

    const blockLines = slice.slice(0, end);
    const entry = parseBlockLines(blockLines);
    if (entry) entries.push(entry);
    i += end;
  }

  return entries.slice(0, 24);
}
