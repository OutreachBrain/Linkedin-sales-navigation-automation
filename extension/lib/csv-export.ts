import { prospectSalesNavigatorUrl } from './linkedin-url-resolution';
import type { LatestExperience, Prospect } from './types';

export function formatLatestExperience(
  experience?: LatestExperience | null,
): string {
  if (!experience) return '';

  return [
    experience.title,
    experience.company,
    experience.date,
    experience.description,
  ]
    .map((value) => value?.trim())
    .filter(Boolean)
    .join(' | ');
}

function escapeCsv(value: string): string {
  if (/[",\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'campaign'
  );
}

export function buildExportFilename(campaignName: string): string {
  const date = new Date().toISOString().slice(0, 10);
  return `${slugify(campaignName)}-${date}.csv`;
}

export function exportProfileUrl(prospect: Prospect): string {
  return prospect.linkedinUrl ?? prospectSalesNavigatorUrl(prospect);
}

export function prospectsToCsv(prospects: Prospect[]): string {
  const headers = [
    'Name',
    'LinkedIn URL',
    'Sales Navigator URL',
    'Headline',
    'Title',
    'Company',
    'Location',
    'Qualification Score',
    'Qualification Category',
    'Qualification Reason',
    'About',
    'Latest Experience Title',
    'Latest Experience Company',
    'Latest Experience Date',
    'Latest Experience Description',
    'latest_experience',
    'Profile URL',
    'Date Added',
  ];

  const rows = prospects.map((p) =>
    [
      p.name,
      p.linkedinUrl ?? '',
      prospectSalesNavigatorUrl(p),
      p.headline ?? '',
      p.title ?? '',
      p.company ?? '',
      p.location ?? '',
      p.qualification.score != null ? String(p.qualification.score) : '',
      p.qualification.category ?? '',
      p.qualification.reason,
      p.about ?? '',
      p.latestExperience?.title ?? '',
      p.latestExperience?.company ?? '',
      p.latestExperience?.date ?? '',
      p.latestExperience?.description ?? '',
      formatLatestExperience(p.latestExperience),
      exportProfileUrl(p),
      p.createdAt,
    ]
      .map(escapeCsv)
      .join(','),
  );

  return [headers.join(','), ...rows].join('\n');
}

export function downloadCsv(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
