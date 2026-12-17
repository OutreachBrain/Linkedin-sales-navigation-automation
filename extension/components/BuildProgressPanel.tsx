import { useState } from 'react';
import type { BuildUiState } from '../lib/types';
import { ob } from '../lib/ui/classes';

interface Props {
  ui: BuildUiState;
  onExportCsv?: () => void;
}

export function BuildProgressPanel({ ui, onExportCsv }: Props) {
  const [debugOpen, setDebugOpen] = useState(false);
  const d = ui.harvestDebug;

  if (ui.targetReached) {
    return (
      <div className={`${ob.cardPad} mb-3 border-ob-success/20 bg-emerald-50/40`}>
        <div className="flex items-center gap-2">
          <span className={ob.pillSuccess}>Target reached</span>
        </div>
        <p className="mt-2 text-sm text-ob-text">
          {ui.finalQualifiedCount} / {ui.targetQualified} qualified prospects
        </p>
        <div className="mt-2 space-y-1.5">
          {(
            [
              ['Pages processed', ui.pagesProcessed, ob.statValue],
              ['Checked', ui.sessionChecked, ob.statValue],
              ['Qualified', ui.finalQualifiedCount, ob.statValueSuccess],
              ['Maybe', ui.sessionMaybe, ob.statValue],
              ['Rejected', ui.sessionRejected, ob.statValue],
            ] as const
          ).map(([label, value, valueClass]) => (
            <div key={label} className={ob.statRow}>
              <span className={ob.statRowLabel}>{label}</span>
              <span className={valueClass}>{value}</span>
            </div>
          ))}
        </div>
        {onExportCsv && (
          <button type="button" className={`mt-3 ${ob.btnPrimary}`} onClick={onExportCsv}>
            Export CSV
          </button>
        )}
      </div>
    );
  }

  if (ui.searchExhausted) {
    return (
      <div className={`${ob.cardPad} mb-3 border-ob-warning/20 bg-amber-50/50`}>
        <span className={ob.pillWarning}>Search exhausted</span>
        <p className="mt-2 text-sm text-ob-text-secondary">
          Requested: {ui.targetQualified} qualified
        </p>
        <p className="text-sm font-medium text-ob-text">
          Found: {ui.finalQualifiedCount} qualified
        </p>
        <p className="mt-2 text-xs text-ob-text-muted">
          No more result pages are available.
        </p>
      </div>
    );
  }

  const qualifiedLine =
    ui.targetQualified > 0
      ? `${ui.finalQualifiedCount} / ${ui.targetQualified}`
      : String(ui.finalQualifiedCount);

  return (
    <div className={`${ob.cardPad} mb-3`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className={ob.pillPrimary}>Building list</span>
        {ui.harvestStatus === 'scroll_failed' && (
          <span className={ob.pillDanger}>Scroll failed</span>
        )}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <div className={ob.cardInner}>
          <div className="text-[10px] text-ob-text-muted">Qualified</div>
          <div className="text-lg font-semibold text-ob-primary">{qualifiedLine}</div>
        </div>
        <div className={ob.cardInner}>
          <div className="text-[10px] text-ob-text-muted">Page</div>
          <div className="text-lg font-semibold text-ob-text">{ui.currentSearchPage}</div>
        </div>
      </div>

      <div className="mt-3 space-y-1.5">
        {(
          [
            ['Checked', ui.sessionChecked, ob.statValue],
            ['Qualified', ui.finalQualifiedCount, ob.statValueSuccess],
            ['Maybe', ui.sessionMaybe, ob.statValue],
            ['Rejected', ui.sessionRejected, ob.statValue],
          ] as const
        ).map(([label, value, valueClass]) => (
          <div key={label} className={ob.statRow}>
            <span className={ob.statRowLabel}>{label}</span>
            <span className={valueClass}>{value}</span>
          </div>
        ))}
      </div>

      {ui.returningToSearch && (
        <div className="mt-2 text-xs text-ob-text-secondary">Returning to search…</div>
      )}
      {ui.waitingForSearchDom && (
        <div className={`mt-2 ${ob.alertInfo}`}>Waiting for Sales Navigator results…</div>
      )}

      {ui.scanningCurrentPage && (
        <div className="mt-2 text-xs text-ob-text-muted">
          Scanning Page {ui.currentSearchPage}…
        </div>
      )}

      {ui.loadingMoreProspects && !ui.loadingNextPage && (
        <div className="mt-1 text-xs text-ob-text-muted">Loading more prospects…</div>
      )}

      {ui.endOfPageReached &&
        ui.resolvingTotal > 0 &&
        ui.buildState === 'resolving_page_queue' && (
          <>
            <div className="mt-2 text-xs text-ob-text-muted">
              Page {ui.currentSearchPage} scanned
            </div>
            <div className="text-xs text-ob-primary">
              Resolving uncertain prospects… {ui.resolvingProgress} / {ui.resolvingTotal}
            </div>
          </>
        )}

      {ui.pageComplete && !ui.loadingNextPage && (
        <div className="mt-2 text-xs font-medium text-ob-success">
          Page {ui.currentSearchPage} complete
        </div>
      )}

      {ui.buildState === 'navigating_to_next_page' && (
        <div className="mt-1 text-xs text-ob-text-secondary">
          Moving to next page…
        </div>
      )}

      {ui.buildState === 'waiting_for_next_page' && (
        <div className="mt-1 text-xs text-ob-text-secondary">
          Waiting for Sales Navigator…
        </div>
      )}

      {ui.loadingNextPage &&
        ui.buildState === 'harvesting_page' &&
        ui.currentSearchPage > 1 && (
        <div className="mt-1 text-xs text-ob-text-secondary">
          Harvesting page {ui.currentSearchPage}…
        </div>
      )}

      {ui.buildState === 'resolving_page_queue' && ui.inspectingName && (
        <div className="mt-1 text-xs text-ob-text-muted">
          Inspecting: <span className="text-ob-text">{ui.inspectingName}</span>
        </div>
      )}

      {ui.searchReadinessLog.length > 0 && ui.waitingForSearchDom && (
        <ul className="mt-2 max-h-24 space-y-0.5 overflow-auto text-[10px] text-ob-text-muted">
          {ui.searchReadinessLog.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}

      <button
        type="button"
        className={`mt-3 ${ob.btnGhost}`}
        onClick={() => setDebugOpen((v) => !v)}
      >
        {debugOpen ? 'Hide' : 'Show'} harvest debug
      </button>
      {debugOpen && d && (
        <pre className={ob.debugPre}>
          {[
            `Search DOM ready: ${d.searchDomReady ? 'yes' : 'no'}`,
            `Visible cards: ${d.visibleCards}`,
            `Known on page (build): ${d.knownOnPage}`,
            `New cards (last scan): ${d.newCards}`,
            `Pagination element exists: ${d.paginationExists ? 'yes' : 'no'}`,
            `Pagination visible: ${d.paginationVisible ? 'yes' : 'no'}`,
            `Scroll container: ${d.scrollContainer || '—'}`,
            `scrollTop: ${d.scrollTop}`,
            `clientHeight: ${d.clientHeight}`,
            `scrollHeight: ${d.scrollHeight}`,
            `distanceFromBottom: ${d.distanceFromBottom ?? '—'}`,
            `At bottom: ${d.atBottom ? 'yes' : 'no'}`,
            `Scroll attempts: ${d.scrollAttempts}`,
            `Successful scrolls: ${d.successfulScrolls}`,
          ].join('\n')}
        </pre>
      )}
    </div>
  );
}
