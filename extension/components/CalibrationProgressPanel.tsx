import type { CalibrationUiState } from '../lib/types';
import { ob } from '../lib/ui/classes';

interface Props {
  ui: CalibrationUiState;
}

function harvestStatusLabel(
  status: CalibrationUiState['harvestStatus'],
): string {
  switch (status) {
    case 'scroll_failed':
      return 'Scroll failed';
    case 'page_exhausted':
      return 'Page exhausted';
    case 'target_reached':
      return 'Target reached';
    default:
      return 'Harvesting';
  }
}

function isQualifyingPhase(phase: CalibrationUiState['workflowPhase']): boolean {
  return (
    phase === 'qualifying_sample' ||
    phase === 'first_pass' ||
    phase === 'first_pass_complete'
  );
}

function isContextResolvingPhase(phase: CalibrationUiState['workflowPhase']): boolean {
  return phase === 'resolving_sample_context' || phase === 'resolving';
}

function isSampleCompletePhase(phase: CalibrationUiState['workflowPhase']): boolean {
  return phase === 'sample_complete' || phase === 'complete';
}

function LinkedInUrlDevSummary({
  stats,
}: {
  stats: NonNullable<CalibrationUiState['sampleLinkedInStats']>;
}) {
  return (
    <div className="mt-3 border-t border-ob-border pt-2 text-[10px] text-ob-text-muted">
      <div className="font-semibold uppercase tracking-wide">LinkedIn URLs (dev)</div>
      <div className="mt-1 space-y-0.5">
        <div>Sample qualified: {stats.sampleQualified}</div>
        <div>URLs resolved: {stats.urlsResolved}</div>
        <div>URLs unresolved: {stats.urlsUnresolved}</div>
        <div>URLs not attempted: {stats.urlsNotAttempted}</div>
      </div>
    </div>
  );
}

export function CalibrationProgressPanel({ ui }: Props) {
  if (ui.workflowPhase === 'harvesting') {
    return (
      <div className={`${ob.cardPad} mb-3`}>
        <span className={ob.pillPrimary}>{harvestStatusLabel(ui.harvestStatus)}</span>
        <div className="mt-2 text-sm text-ob-text">
          Unique prospects: {ui.harvestProgress} / {ui.harvestTarget}
        </div>
        <div className="mt-1 space-y-0.5 text-xs text-ob-text-muted">
          <div>Scroll attempts: {ui.scrollAttempts}</div>
          <div>Successful scrolls: {ui.successfulScrolls}</div>
          <div>New prospects last scan: {ui.lastScanNewCount}</div>
        </div>
        {ui.harvestLoadingMore && (
          <div className="mt-2 text-xs text-ob-text-secondary">Loading more results…</div>
        )}
        {ui.pageExhausted && ui.harvestProgress < ui.harvestTarget && (
          <div className={`mt-2 ${ob.alertWarning}`}>Current page exhausted.</div>
        )}
      </div>
    );
  }

  if (isQualifyingPhase(ui.workflowPhase)) {
    return (
      <div className={`${ob.cardPad} mb-3`}>
        <div className={`${ob.heading} text-sm`}>Checking search results</div>
        <div className="mt-1 text-ob-text-secondary">
          {ui.firstPassProgress} / {ui.firstPassTotal}
        </div>
        {ui.pageExhausted && ui.harvestProgress < ui.harvestTarget && (
          <div className={`mt-2 ${ob.alertWarning}`}>
            {ui.harvestProgress} / {ui.harvestTarget} prospects collected. Current page
            exhausted.
          </div>
        )}
      </div>
    );
  }

  if (
    ui.firstPassCounts &&
    isContextResolvingPhase(ui.workflowPhase) &&
    ui.resolvingProgress === 0
  ) {
    const c = ui.firstPassCounts;
    return (
      <div className={`${ob.cardPad} mb-3`}>
        <div className="text-sm font-medium text-ob-success">
          Sample qualification complete
        </div>
        <div className="mt-2 space-y-1.5">
          <div className={ob.statRow}>
            <span className={ob.statRowLabel}>Qualified</span>
            <span className={ob.statValueSuccess}>{c.qualified}</span>
          </div>
          <div className={ob.statRow}>
            <span className={ob.statRowLabel}>Needs more context</span>
            <span className={ob.statValueAccent}>{c.needsMoreContext}</span>
          </div>
          <div className={ob.statRow}>
            <span className={ob.statRowLabel}>Rejected</span>
            <span className={ob.statValue}>{c.rejected}</span>
          </div>
        </div>
        {ui.sampleLinkedInStats && (
          <div className="mt-2 text-xs text-ob-text-muted">
            LinkedIn URLs already captured: {ui.sampleLinkedInStats.urlsResolved}
            {ui.sampleLinkedInResolvingTotal > 0 && (
              <>
                {' '}
                · Missing:{' '}
                {Math.max(
                  0,
                  ui.sampleLinkedInResolvingTotal -
                    ui.sampleLinkedInResolvingProgress,
                )}
              </>
            )}
          </div>
        )}
      </div>
    );
  }

  if (isContextResolvingPhase(ui.workflowPhase)) {
    return (
      <div className={`${ob.cardPad} mb-3 bg-ob-primary-soft/30`}>
        <span className={ob.pillPrimary}>Resolving uncertain prospects</span>
        <div className="mt-2 text-ob-text-secondary">
          {ui.resolvingProgress} / {ui.resolvingTotal}
        </div>
        {ui.inspectingName && (
          <div className="mt-2 text-xs text-ob-text-muted">
            Currently inspecting:{' '}
            <span className="text-ob-text">{ui.inspectingName}</span>
          </div>
        )}
      </div>
    );
  }

  if (ui.workflowPhase === 'resolving_sample_linkedin_urls') {
    return (
      <div className={`${ob.cardPad} mb-3 bg-ob-primary-soft/30`}>
        <span className={ob.pillPrimary}>Resolving LinkedIn profiles</span>
        <div className="mt-2 text-ob-text-secondary">
          {ui.sampleLinkedInResolvingProgress} / {ui.sampleLinkedInResolvingTotal}
        </div>
        {ui.inspectingName && (
          <div className="mt-2 text-xs text-ob-text-muted">
            Currently inspecting:{' '}
            <span className="text-ob-text">{ui.inspectingName}</span>
          </div>
        )}
        {ui.sampleLinkedInStats && import.meta.env.DEV && (
          <LinkedInUrlDevSummary stats={ui.sampleLinkedInStats} />
        )}
      </div>
    );
  }

  if (isSampleCompletePhase(ui.workflowPhase) && ui.finalCounts) {
    const c = ui.finalCounts;
    const li = ui.sampleLinkedInStats;
    return (
      <div className={`${ob.cardPad} mb-3 border-ob-success/20 bg-emerald-50/40`}>
        <span className={ob.pillSuccess}>Sample complete</span>
        <div className="mt-2 space-y-1.5">
          {(
            [
              ['Checked', c.checked, ob.statValue],
              ['Qualified', c.qualified, ob.statValueSuccess],
              ['Maybe', c.maybe, ob.statValue],
              ['Rejected', c.rejected, ob.statValue],
            ] as const
          ).map(([label, value, valueClass]) => (
            <div key={label} className={ob.statRow}>
              <span className={ob.statRowLabel}>{label}</span>
              <span className={valueClass}>{value}</span>
            </div>
          ))}
        </div>
        {li && li.sampleQualified > 0 && (
          <div className="mt-3 border-t border-ob-border/60 pt-2">
            <div className="text-xs font-medium text-ob-text">LinkedIn URLs</div>
            <div className="mt-1 text-sm text-ob-text-secondary">
              {li.urlsResolved} / {li.sampleQualified} resolved
              {li.urlsUnresolved > 0 && (
                <span className="text-ob-text-muted">
                  {' '}
                  · {li.urlsUnresolved} unresolved
                </span>
              )}
            </div>
          </div>
        )}
        {ui.finalYieldPct != null && (
          <div className="mt-2 text-xs text-ob-text-muted">
            Final yield{' '}
            <span className="font-semibold text-ob-success">{ui.finalYieldPct}%</span>
          </div>
        )}
        {li && import.meta.env.DEV && <LinkedInUrlDevSummary stats={li} />}
      </div>
    );
  }

  return null;
}
