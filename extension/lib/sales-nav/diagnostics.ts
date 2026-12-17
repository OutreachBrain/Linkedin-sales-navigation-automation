import { findLeadRows, parseRowElement } from './parser';

export function runPageDiagnostics(): {
  pageUrl: string;
  leadRows: number;
  leadLinks: number;
  sampleNames: string[];
} {
  const rows = findLeadRows();
  const names: string[] = [];
  for (const row of rows.slice(0, 5)) {
    const s = parseRowElement(row);
    if (s) names.push(s.name);
  }
  const leadLinks = document.querySelectorAll(
    'a[href*="/sales/lead/"], a[href*="/sales/people/"]',
  ).length;

  return {
    pageUrl: location.href,
    leadRows: rows.length,
    leadLinks,
    sampleNames: names,
  };
}
