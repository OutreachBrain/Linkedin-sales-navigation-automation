import { normalizeCanonicalProfileUrl } from './sales-nav/canonical-profile-url';
import {
  isCountedAsMaybe,
  isCountedAsQualified,
  isCountedAsRejected,
  shouldPersistQualified,
} from './qualify-policy';
import { effectiveQualificationResult, firstPassDisplay } from './stored-qualification';
import type { Prospect, QualificationDecision, Session } from './types';

export interface CampaignStats {
  totalChecked: number;
  totalQualified: number;
  totalMaybe: number;
  totalRejected: number;
  totalNeedsReview: number;
  yieldPct: number;
  countA: number;
  countB: number;
}

export interface CampaignStatsDebug {
  persistedUniqueProspects: number;
  withFirstPass: number;
  withFinalQualification: number;
  effectiveQualified: number;
  effectiveMaybe: number;
  effectiveRejected: number;
  unresolved: number;
}

/** Effective decision for campaign counting (matches product rules). */
export function getEffectiveDecision(
  prospect: Prospect,
): QualificationDecision {
  if (prospect.finalQualification) {
    return prospect.finalQualification.decision;
  }
  const first = firstPassDisplay(prospect);
  if (first.decision === 'qualified' || first.decision === 'rejected') {
    return first.decision;
  }
  if (first.decision === 'maybe') {
    return 'maybe';
  }
  return 'needs_more_context';
}

export function dedupeProspectsByCanonicalUrl(
  prospects: Prospect[],
): Prospect[] {
  const byUrl = new Map<string, Prospect>();
  for (const p of prospects) {
    const url = normalizeCanonicalProfileUrl(p.profileUrl);
    if (!url) continue;
    const prev = byUrl.get(url);
    if (!prev || p.createdAt >= prev.createdAt) {
      byUrl.set(url, p);
    }
  }
  return [...byUrl.values()];
}

export function computeCampaignYield(stats: Pick<
  CampaignStats,
  'totalQualified' | 'totalMaybe' | 'totalRejected'
>): number {
  const finalized =
    stats.totalQualified + stats.totalMaybe + stats.totalRejected;
  if (finalized === 0) return 0;
  return Math.round((stats.totalQualified / finalized) * 1000) / 10;
}

export function calculateCampaignStats(
  prospects: Prospect[],
): CampaignStats {
  const unique = dedupeProspectsByCanonicalUrl(prospects);
  let totalQualified = 0;
  let totalMaybe = 0;
  let totalRejected = 0;
  let totalNeedsReview = 0;
  let countA = 0;
  let countB = 0;

  for (const p of unique) {
    const first = firstPassDisplay(p);
    if (!first.decision) continue;

    const effective = effectiveQualificationResult(p);
    if (isCountedAsQualified(effective)) {
      totalQualified += 1;
      if (effective.category === 'A') countA += 1;
      if (effective.category === 'B') countB += 1;
    } else if (isCountedAsRejected(effective)) {
      totalRejected += 1;
    } else if (isCountedAsMaybe(effective)) {
      totalMaybe += 1;
    }

    if (
      first.decision === 'needs_more_context' &&
      !p.finalQualification
    ) {
      totalNeedsReview += 1;
    }
  }

  const totals = {
    totalQualified,
    totalMaybe,
    totalRejected,
  };

  return {
    totalChecked: unique.length,
    totalQualified,
    totalMaybe,
    totalRejected,
    totalNeedsReview,
    yieldPct: computeCampaignYield(totals),
    countA,
    countB,
  };
}

function hasFirstPassQualification(prospect: Prospect): boolean {
  return (
    prospect.firstPassQualification != null ||
    prospect.qualification?.decision != null
  );
}

export function buildCampaignStatsDebug(
  prospects: Prospect[],
): CampaignStatsDebug {
  const unique = dedupeProspectsByCanonicalUrl(prospects);
  const stats = calculateCampaignStats(unique);
  let withFirstPass = 0;
  let withFinalQualification = 0;
  let unresolved = 0;

  for (const p of unique) {
    if (hasFirstPassQualification(p)) withFirstPass += 1;
    if (p.finalQualification) withFinalQualification += 1;
    const first = firstPassDisplay(p);
    if (first.decision === 'needs_more_context' && !p.finalQualification) {
      unresolved += 1;
    }
  }

  return {
    persistedUniqueProspects: unique.length,
    withFirstPass,
    withFinalQualification,
    effectiveQualified: stats.totalQualified,
    effectiveMaybe: stats.totalMaybe,
    effectiveRejected: stats.totalRejected,
    unresolved,
  };
}

/** Map derived stats onto session fields used by UI and target logic. */
export function syncSessionCampaignStats(
  session: Session,
  prospects: Prospect[],
): Session {
  const stats = calculateCampaignStats(prospects);
  return {
    ...session,
    checked: stats.totalChecked,
    qualified: stats.totalQualified,
    rejected: stats.totalRejected,
    maybe: stats.totalMaybe,
    yieldPct: stats.yieldPct,
    countA: stats.countA,
    countB: stats.countB,
  };
}

export function isBuildTargetReachedFromStats(
  stats: CampaignStats,
  targetQualified: number,
): boolean {
  return targetQualified > 0 && stats.totalQualified >= targetQualified;
}

export function filterQualifiedProspectsForExport(
  prospects: Prospect[],
  session: Session,
): Prospect[] {
  const unique = dedupeProspectsByCanonicalUrl(prospects);
  return unique.filter((p) => {
    const effective = effectiveQualificationResult(p);
    return shouldPersistQualified(effective, session);
  });
}

export function countQualifiedForExport(
  prospects: Prospect[],
  session: Session,
): number {
  return filterQualifiedProspectsForExport(prospects, session).length;
}

/** Stats for the initial calibration sample (first N unique by createdAt). */
export function calculateCalibrationSampleStats(
  prospects: Prospect[],
  sampleSize: number,
): CampaignStats {
  const unique = dedupeProspectsByCanonicalUrl(prospects).sort((a, b) =>
    a.createdAt.localeCompare(b.createdAt),
  );
  return calculateCampaignStats(unique.slice(0, sampleSize));
}
