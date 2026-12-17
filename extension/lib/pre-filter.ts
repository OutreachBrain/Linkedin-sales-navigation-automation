import { defaultEvidence } from './qualify-policy';
import type { ProspectSnippet, QualificationResult } from './types';

/** Affirmative-only rejects: role/title clearly incompatible with typical agency-owner ICP. */
const AFFIRMATIVE_REJECT_PATTERNS: { pattern: RegExp; reason: string }[] = [
  { pattern: /\bstudent\b/i, reason: 'Student' },
  { pattern: /\bintern\b/i, reason: 'Intern' },
  { pattern: /\bjob seeker\b/i, reason: 'Job seeker' },
  { pattern: /\bcareer coach\b/i, reason: 'Career coach' },
  {
    pattern: /\b(senior|lead|staff|principal)\s+(recruiter|talent acquisition)/i,
    reason: 'Senior internal recruiter role',
  },
  {
    pattern: /\btalent acquisition manager\b/i,
    reason: 'Talent acquisition manager (typically internal)',
  },
  {
    pattern: /\brecruiter at (microsoft|amazon|google|meta|apple|netflix)\b/i,
    reason: 'Internal recruiter at large enterprise',
  },
];

function haystack(snippet: ProspectSnippet): string {
  return [
    snippet.name,
    snippet.headline,
    snippet.title,
    snippet.company,
  ]
    .filter(Boolean)
    .join(' ');
}

function rejectResult(reason: string, rejectionReason: string): QualificationResult {
  return {
    decision: 'rejected',
    score: 15,
    confidence: 0.92,
    category: null,
    evidence: {
      decisionMaker: false,
      industryFit: false,
      geographyFit: null,
      companySizeFit: null,
    },
    missingInformation: [],
    reason,
    rejectionReason,
    source: 'prefilter',
  };
}

export function runPreFilter(
  snippet: ProspectSnippet,
  exclusionsText: string,
): QualificationResult | null {
  const text = haystack(snippet);

  for (const { pattern, reason } of AFFIRMATIVE_REJECT_PATTERNS) {
    if (pattern.test(text)) {
      return rejectResult(
        `Affirmative mismatch: ${reason}.`,
        reason,
      );
    }
  }

  const exclusionLines = exclusionsText
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 4);

  for (const rule of exclusionLines) {
    const re = new RegExp(rule.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    if (re.test(text)) {
      return rejectResult(
        `Matched user exclusion: ${rule}`,
        rule,
      );
    }
  }

  return null;
}
