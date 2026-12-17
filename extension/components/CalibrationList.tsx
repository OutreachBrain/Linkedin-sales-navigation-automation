import { useState } from 'react';
import type { Prospect } from '../lib/types';
import { firstPassDisplay } from '../lib/stored-qualification';
import { ProfileEnrichmentDebugPanel } from './ProfileEnrichmentDebugPanel';
import { QualifyDebugPanel } from './QualifyDebugPanel';
import { ob } from '../lib/ui/classes';

interface Props {
  prospects: Prospect[];
  autoResolving?: boolean;
  inspectingProfileUrl: string | null;
  onInspectProfile: (profileUrl: string) => void;
  onOverride: (
    profileUrl: string,
    decision: 'qualified' | 'maybe' | 'rejected',
    why?: string,
  ) => void;
}

function decisionLabel(decision: string): string {
  if (decision === 'needs_more_context') return 'NEEDS MORE CONTEXT';
  return decision.toUpperCase();
}

export function CalibrationList({
  prospects,
  autoResolving = false,
  inspectingProfileUrl,
  onInspectProfile,
  onOverride,
}: Props) {
  const [editingUrl, setEditingUrl] = useState<string | null>(null);
  const [why, setWhy] = useState('');

  if (prospects.length === 0) {
    return <p className="text-ob-text-muted">Waiting for calibration sample...</p>;
  }

  return (
    <ul className="max-h-[28rem] space-y-2 overflow-y-auto">
      {prospects.map((p) => {
        const first = firstPassDisplay(p);
        const finalQ = p.finalQualification;
        const inspecting = inspectingProfileUrl === p.profileUrl;

        return (
          <li key={p.id} className={ob.listItem}>
            <div className="font-medium text-ob-text">{p.name}</div>

            <div
              className={
                first.decision === 'needs_more_context'
                  ? 'font-medium text-ob-primary'
                  : 'text-ob-text-secondary'
              }
            >
              {decisionLabel(first.decision)}
              {first.score != null ? ` — ${first.score}` : ''}
            </div>
            <div className="text-ob-text-muted">{first.reason}</div>

            {first.decision === 'needs_more_context' &&
              !finalQ &&
              !autoResolving && (
              <div className="mt-2">
                <button
                  type="button"
                  disabled={inspecting}
                  className={ob.btnSoft}
                  onClick={() => onInspectProfile(p.profileUrl)}
                >
                  {inspecting ? 'Inspecting profile…' : 'Inspect profile'}
                </button>
              </div>
            )}

            {finalQ && (
              <div className="mt-3 rounded-ob-control border border-ob-success/20 bg-emerald-50/80 p-2">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-ob-success">
                  Final result
                </div>
                <div className="font-medium text-ob-text">
                  {decisionLabel(finalQ.decision)}
                  {finalQ.score != null ? ` — ${finalQ.score}` : ''}
                </div>
                <div className="text-sm text-ob-text-secondary">{finalQ.reason}</div>
              </div>
            )}

            <ProfileEnrichmentDebugPanel prospect={p} />

            <QualifyDebugPanel
              debug={p.qualifyDebug}
              fallbackSnippet={p}
              label="Dev: first-pass API payload"
            />
            {p.fullProfileQualifyDebug && (
              <QualifyDebugPanel
                debug={p.fullProfileQualifyDebug}
                fallbackSnippet={p}
                label="Dev: full_profile API payload"
              />
            )}

            {p.userOverride && (
              <div className="text-[10px] text-ob-warning">User corrected</div>
            )}
            <div className="mt-2 flex flex-wrap gap-1">
              {(p.qualification.decision === 'qualified' ||
                p.qualification.decision === 'maybe' ||
                p.qualification.decision === 'rejected') && (
                <button
                  type="button"
                  className={ob.btnSecondarySm}
                  onClick={() =>
                    onOverride(p.profileUrl, p.qualification.decision as
                      | 'qualified'
                      | 'maybe'
                      | 'rejected')
                  }
                >
                  Correct
                </button>
              )}
              {(['qualified', 'maybe', 'rejected'] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  className={ob.btnSecondarySm}
                  onClick={() => {
                    setEditingUrl(p.profileUrl);
                    setWhy('');
                  }}
                >
                  → {d}
                </button>
              ))}
            </div>
            {editingUrl === p.profileUrl && (
              <div className="mt-2 space-y-1">
                <input
                  className={`${ob.input} mt-0 text-xs`}
                  placeholder="Why? (optional rule for AI)"
                  value={why}
                  onChange={(e) => setWhy(e.target.value)}
                />
                <div className="flex flex-wrap gap-1">
                  {(['qualified', 'maybe', 'rejected'] as const).map((d) => (
                    <button
                      key={d}
                      type="button"
                      className={ob.btnSoft}
                      onClick={() => {
                        onOverride(p.profileUrl, d, why || undefined);
                        setEditingUrl(null);
                      }}
                    >
                      Set {d}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
