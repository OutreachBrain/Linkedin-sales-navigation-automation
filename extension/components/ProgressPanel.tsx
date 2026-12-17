import { useState } from 'react';
import type { Session } from '../lib/types';
import { ob } from '../lib/ui/classes';

interface Props {
  session: Session;
}

function phasePill(session: Session): { label: string; className: string } {
  if (session.buildUi?.targetReached || session.phase === 'completed') {
    return { label: 'Target reached', className: ob.pillSuccess };
  }
  if (session.buildUi?.searchExhausted) {
    return { label: 'Search exhausted', className: ob.pillWarning };
  }
  if (session.status === 'paused') {
    return { label: 'Paused', className: ob.pillWarning };
  }
  if (session.status === 'running' || session.status === 'calibration') {
    return { label: 'Running', className: ob.pillPrimary };
  }
  return { label: session.phase, className: ob.pill };
}

export function ProgressPanel({ session }: Props) {
  const [sampleOpen, setSampleOpen] = useState(false);
  const [debugOpen, setDebugOpen] = useState(false);
  const sample = session.calibrationSampleStats;
  const debug = session.campaignStatsDebug;
  const inBuild =
    session.phase === 'running' ||
    session.buildUi != null ||
    session.status === 'completed';
  const pill = phasePill(session);

  const stats: {
    label: string;
    value: string | number;
    valueClass: string;
  }[] = [
    { label: 'Checked', value: session.checked, valueClass: ob.statValue },
    { label: 'Qualified', value: session.qualified, valueClass: ob.statValueAccent },
    { label: 'Rejected', value: session.rejected, valueClass: ob.statValue },
    { label: 'Maybe', value: session.maybe, valueClass: ob.statValue },
    {
      label: 'Yield Rate (first 20)%',
      value: `${session.yieldPct}%`,
      valueClass: ob.statValueAccent,
    },
    { label: 'A prospects', value: session.countA, valueClass: ob.statValue },
    { label: 'B prospects', value: session.countB, valueClass: ob.statValue },
  ];

  return (
    <div className={`${ob.cardPad} font-mono text-xs leading-relaxed`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-wide text-ob-text-muted">
            Campaign
          </div>
          <div className={`mt-0.5 ${ob.heading} text-sm`}>{session.campaignName}</div>
          <div className="mt-0.5 text-ob-text-muted">
            Target: {session.targetCount} qualified
          </div>
        </div>
        <span className={pill.className}>{pill.label}</span>
      </div>

      <div className="text-[10px] font-semibold uppercase tracking-wide text-ob-text-muted">
        {inBuild ? 'Campaign total' : 'Progress'}
      </div>

      <div className="mt-2 space-y-1.5">
        {stats.map((s) => (
          <div key={s.label} className={ob.statRow}>
            <span className={ob.statRowLabel}>{s.label}</span>
            <span className={s.valueClass}>{s.value}</span>
          </div>
        ))}
      </div>

      {inBuild && sample && (
        <>
          <button
            type="button"
            className={`mt-3 ${ob.btnGhost}`}
            onClick={() => setSampleOpen((v) => !v)}
          >
            {sampleOpen ? 'Hide' : 'Show'} initial sample
          </button>
          {sampleOpen && (
            <div className={`mt-2 ${ob.cardInner}`}>
              <div className="text-[10px] font-medium text-ob-text-muted">
                Initial sample (first 20)
              </div>
              <div className="mt-2 space-y-1.5">
                <div className={ob.statRow}>
                  <span className={ob.statRowLabel}>Checked</span>
                  <span className={ob.statValue}>{sample.totalChecked}</span>
                </div>
                <div className={ob.statRow}>
                  <span className={ob.statRowLabel}>Qualified</span>
                  <span className={ob.statValueSuccess}>{sample.totalQualified}</span>
                </div>
                <div className={ob.statRow}>
                  <span className={ob.statRowLabel}>Yield Rate (first 20)%</span>
                  <span className={ob.statValue}>{sample.yieldPct}%</span>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {session.profileEnrichmentUi &&
        session.profileEnrichmentUi.resolvingTotal > 0 && (
          <div className={`mt-3 ${ob.cardInner}`}>
            {session.profileEnrichmentUi.phase === 'resolving' && (
              <>
                <div className="text-sm font-medium text-ob-text">
                  Enriching prospect profiles
                </div>
                <div className="mt-1 text-ob-text-secondary">
                  {session.profileEnrichmentUi.resolvingProgress} /{' '}
                  {session.profileEnrichmentUi.resolvingTotal}
                </div>
                <div className="mt-2 space-y-0.5 text-[10px] text-ob-text-muted">
                  <div>
                    About captured:{' '}
                    {session.profileEnrichmentUi.aboutCapturedCount}
                  </div>
                  <div>
                    Latest experience captured:{' '}
                    {session.profileEnrichmentUi.latestExperienceCapturedCount}
                  </div>
                </div>
                {session.profileEnrichmentUi.inspectingName && (
                  <div className="mt-1 text-[10px] text-ob-text-muted">
                    {session.profileEnrichmentUi.inspectingName}
                  </div>
                )}
              </>
            )}
            {session.profileEnrichmentUi.phase === 'complete' && (
              <div className="space-y-1 text-ob-text-secondary">
                <div className="font-medium text-ob-success">
                  Enrichment complete
                </div>
                <div>{session.profileEnrichmentUi.enrichedCount} enriched</div>
                {session.profileEnrichmentUi.partialCount > 0 && (
                  <div>{session.profileEnrichmentUi.partialCount} partial</div>
                )}
              </div>
            )}
          </div>
        )}

      {session.linkedinUrlUi &&
        session.linkedinUrlUi.qualifiedCount > 0 && (
          <div className={`mt-3 ${ob.cardInner}`}>
            {session.linkedinUrlUi.phase === 'resolving' &&
              session.linkedinUrlUi.resolvingTotal > 0 && (
                <div className="text-ob-text-secondary">
                  Resolving LinkedIn profiles
                  <div className="mt-1 text-ob-text">
                    {session.linkedinUrlUi.resolvingProgress} /{' '}
                    {session.linkedinUrlUi.resolvingTotal}
                  </div>
                  {session.linkedinUrlUi.inspectingName && (
                    <div className="mt-1 text-[10px] text-ob-text-muted">
                      {session.linkedinUrlUi.inspectingName}
                    </div>
                  )}
                </div>
              )}
            {(session.linkedinUrlUi.phase === 'complete' ||
              session.phase === 'completed') && (
              <div className="space-y-1 text-ob-text-secondary">
                <div>{session.linkedinUrlUi.qualifiedCount} qualified</div>
                <div>
                  {session.linkedinUrlUi.resolvedCount} LinkedIn URLs resolved
                </div>
                {session.linkedinUrlUi.unresolvedCount > 0 && (
                  <div>{session.linkedinUrlUi.unresolvedCount} unresolved</div>
                )}
              </div>
            )}
          </div>
        )}

      {debug && (
        <>
          <button
            type="button"
            className={`mt-2 ${ob.btnGhost}`}
            onClick={() => setDebugOpen((v) => !v)}
          >
            {debugOpen ? 'Hide' : 'Show'} stats debug
          </button>
          {debugOpen && (
            <pre className={ob.debugPre}>
              {[
                `Persisted unique prospects: ${debug.persistedUniqueProspects}`,
                `With first pass: ${debug.withFirstPass}`,
                `With final qualification: ${debug.withFinalQualification}`,
                `Effective qualified: ${debug.effectiveQualified}`,
                `Effective maybe: ${debug.effectiveMaybe}`,
                `Effective rejected: ${debug.effectiveRejected}`,
                `Unresolved: ${debug.unresolved}`,
              ].join('\n')}
            </pre>
          )}
        </>
      )}
    </div>
  );
}
