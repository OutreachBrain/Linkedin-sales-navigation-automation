import type { Session } from '../lib/types';
import { ob } from '../lib/ui/classes';

interface Props {
  session: Session;
  onContinueAnyway: () => void;
}

export function PoorSearchBanner({ session, onContinueAnyway }: Props) {
  const analysis = session.poorSearchAnalysis;
  const recentChecked = Math.min(session.checked, 20);

  return (
    <div className={`${ob.cardPad} border-ob-warning/25 bg-amber-50/60`}>
      <span className={ob.pillWarning}>Low quality search</span>
      <div className="mt-2 text-xs text-ob-text-secondary">
        Checked {recentChecked} · Qualified {session.qualified} · Rejected{' '}
        {session.rejected}
        <br />
        Match rate: {session.yieldPct}%
      </div>
      {analysis && (
        <>
          <p className="mt-2 text-sm text-ob-text">{analysis.diagnosis}</p>
          {analysis.categories.length > 0 && (
            <ul className="mt-2 list-inside list-disc text-xs text-ob-text-muted">
              {analysis.categories.map((c) => (
                <li key={c.label}>
                  {c.count} — {c.label}
                </li>
              ))}
            </ul>
          )}
          {(analysis.filterSuggestions.titles.add.length > 0 ||
            analysis.filterSuggestions.titles.exclude.length > 0) && (
            <div className="mt-2 text-xs text-ob-text-muted">
              <div>
                Titles to add:{' '}
                {analysis.filterSuggestions.titles.add.join(', ') || '—'}
              </div>
              <div>
                Consider excluding:{' '}
                {analysis.filterSuggestions.titles.exclude.join(', ') || '—'}
              </div>
              {analysis.filterSuggestions.headcount && (
                <div>Headcount: {analysis.filterSuggestions.headcount}</div>
              )}
              {analysis.filterSuggestions.industry && (
                <div>Industry: {analysis.filterSuggestions.industry}</div>
              )}
            </div>
          )}
        </>
      )}
      <p className="mt-2 text-xs text-ob-text-muted">
        Change filters in Sales Navigator, then resume or continue anyway.
      </p>
      <button type="button" onClick={onContinueAnyway} className={`mt-3 ${ob.btnSecondary}`}>
        Continue anyway
      </button>
    </div>
  );
}
