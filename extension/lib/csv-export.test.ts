import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { formatLatestExperience, prospectsToCsv } from './csv-export';
import type { Prospect } from './types';

function prospect(partial: Partial<Prospect> = {}): Prospect {
  return {
    id: '1',
    sessionId: 's1',
    name: 'Test User',
    profileUrl: 'https://www.linkedin.com/sales/lead/1',
    qualification: {
      decision: 'qualified',
      score: 90,
      confidence: 1,
      category: 'B',
      evidence: {
        decisionMaker: null,
        industryFit: null,
        geographyFit: null,
        companySizeFit: null,
      },
      missingInformation: [],
      reason: 'test',
      rejectionReason: null,
    },
    createdAt: '2026-01-01T00:00:00.000Z',
    ...partial,
  };
}

describe('formatLatestExperience', () => {
  it('joins title, company, date, description', () => {
    assert.equal(
      formatLatestExperience({
        title: 'Founder & CEO',
        company: 'Acme Growth',
        date: 'Jan 2023–Present',
        description: 'We help B2B SaaS companies book meetings.',
      }),
      'Founder & CEO | Acme Growth | Jan 2023–Present | We help B2B SaaS companies book meetings.',
    );
  });

  it('omits missing fields without empty separators', () => {
    assert.equal(
      formatLatestExperience({
        title: 'Founder & CEO',
        company: 'Acme Growth',
        date: 'Jan 2023–Present',
        description: null,
      }),
      'Founder & CEO | Acme Growth | Jan 2023–Present',
    );
    assert.equal(
      formatLatestExperience({
        title: 'Founder & CEO',
        company: 'Acme Growth',
        date: null,
        description: null,
      }),
      'Founder & CEO | Acme Growth',
    );
    assert.equal(formatLatestExperience(null), '');
    assert.equal(formatLatestExperience(undefined), '');
  });
});

describe('prospectsToCsv latest_experience', () => {
  it('includes latest_experience column and escapes special characters', () => {
    const p = prospect({
      latestExperience: {
        title: 'Co-Founder',
        company: 'SCALRR',
        date: 'Feb 2023–Present',
        description: 'Helping companies hire, "executive" talent.\nSecond line.',
      },
    });
    const csv = prospectsToCsv([p]);
    assert.match(csv, /latest_experience/);
    const rows = parseCsv(csv);
    assert.equal(rows.length, 2);
    const headerFields = rows[0]!;
    const fields = rows[1]!;
    assert.equal(headerFields.length, fields.length);
    const idx = headerFields.indexOf('latest_experience');
    assert.ok(idx >= 0);
    assert.equal(
      fields[idx],
      'Co-Founder | SCALRR | Feb 2023–Present | Helping companies hire, "executive" talent.\nSecond line.',
    );
  });

  it('keeps individual Latest Experience columns', () => {
    const csv = prospectsToCsv([
      prospect({
        latestExperience: {
          title: 'CEO',
          company: 'X',
          date: '2020–Present',
          description: 'Desc',
        },
      }),
    ]);
    assert.match(csv, /Latest Experience Title/);
    assert.match(csv, /Latest Experience Company/);
    assert.match(csv, /Latest Experience Date/);
    assert.match(csv, /Latest Experience Description/);
  });
});

/** Minimal CSV parser for tests (handles quoted fields and embedded newlines). */
function parseCsv(content: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < content.length; i++) {
    const ch = content[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (content[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cur);
      cur = '';
    } else if (ch === '\n') {
      row.push(cur);
      rows.push(row);
      row = [];
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.length > 0 || row.length > 0) {
    row.push(cur);
    rows.push(row);
  }
  return rows;
}
