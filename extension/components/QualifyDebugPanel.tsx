import { useState } from 'react';
import {
  PROSPECT_DEBUG_LABELS,
  normalizeProspectForApi,
} from '../lib/normalize-prospect';
import { ob } from '../lib/ui/classes';
import type {
  ProspectQualifyDebug,
  ProspectSnippet,
  QualifyApiCallDebug,
} from '../lib/types';

function resolveSourceContext(
  debug: ProspectQualifyDebug,
): ProspectQualifyDebug['sourceContext'] {
  return debug.sourceContext ?? debug.contextSource ?? 'search_result_only';
}

function ContextBadge({ source }: { source: ProspectQualifyDebug['sourceContext'] }) {
  const isFull =
    source === 'full_profile_context' || source === 'full_profile';
  return (
    <span className={isFull ? ob.pillPrimary : ob.pill}>{source}</span>
  );
}

function ProspectFields({ prospect }: { prospect: ProspectSnippet }) {
  const normalized = normalizeProspectForApi(prospect);
  const keys = Object.keys(PROSPECT_DEBUG_LABELS) as (keyof ProspectSnippet)[];

  return (
    <dl className="space-y-1 text-[11px]">
      {keys.map((key) => {
        const value = normalized[key];
        const missing =
          value == null ||
          (typeof value === 'string' ? value.trim() === '' : false);
        const display =
          missing
            ? '(empty)'
            : typeof value === 'string'
              ? value
              : JSON.stringify(value, null, 2);
        return (
          <div key={key} className="grid grid-cols-[7.5rem_1fr] gap-2">
            <dt className="text-ob-text-muted">{PROSPECT_DEBUG_LABELS[key]}</dt>
            <dd
              className={
                missing
                  ? 'italic text-ob-text-muted'
                  : 'break-words whitespace-pre-wrap text-ob-text-secondary'
              }
            >
              {display}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

function QualificationContextBlock({
  ctx,
}: {
  ctx: NonNullable<QualifyApiCallDebug['qualificationContext']>;
}) {
  return (
    <div className={`${ob.cardInner} text-[11px]`}>
      <div className="mb-1 font-semibold uppercase tracking-wide text-ob-text">
        Qualification context sent to API
      </div>
      <dl className="space-y-1">
        <div>
          <dt className="text-ob-text-muted">Campaign</dt>
          <dd className="whitespace-pre-wrap text-ob-text">{ctx.campaignName}</dd>
        </div>
        <div>
          <dt className="text-ob-text-muted">ICP</dt>
          <dd className="whitespace-pre-wrap text-ob-text">{ctx.icp}</dd>
        </div>
        <div>
          <dt className="text-ob-text-muted">Must-have</dt>
          <dd className="whitespace-pre-wrap text-ob-text">
            {ctx.mustHave.trim() || '(empty)'}
          </dd>
        </div>
        <div>
          <dt className="text-ob-text-muted">Exclusions</dt>
          <dd className="whitespace-pre-wrap text-ob-text">
            {ctx.exclusions.trim() || '(empty)'}
          </dd>
        </div>
        <div>
          <dt className="text-ob-text-muted">Minimum score</dt>
          <dd className="text-ob-text">{ctx.minScore}</dd>
        </div>
        <div>
          <dt className="text-ob-text-muted">Source context</dt>
          <dd className="font-mono text-ob-text">{ctx.sourceContext}</dd>
        </div>
      </dl>
    </div>
  );
}

function ApiCallBlock({ call, index }: { call: QualifyApiCallDebug; index: number }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={ob.cardInner}>
      <button
        type="button"
        className="flex w-full items-center justify-between gap-2 text-left text-[11px] text-ob-text-muted"
        onClick={() => setOpen((v) => !v)}
      >
        <span>
          Call {index + 1}: <span className="text-ob-text">{call.stage}</span>
        </span>
        <ContextBadge
          source={call.sourceContext ?? call.contextSource ?? 'search_result_only'}
        />
      </button>
      {open && (
        <div className="mt-2 space-y-2 border-t border-ob-border-subtle pt-2">
          {call.qualificationContext && (
            <QualificationContextBlock ctx={call.qualificationContext} />
          )}
          <ProspectFields prospect={call.prospect} />
        </div>
      )}
    </div>
  );
}

interface Props {
  debug: ProspectQualifyDebug | undefined;
  fallbackSnippet?: ProspectSnippet;
  label?: string;
}

export function QualifyDebugPanel({
  debug,
  fallbackSnippet,
  label = 'Dev: API prospect payload',
}: Props) {
  const [open, setOpen] = useState(false);

  if (!debug && !fallbackSnippet) return null;

  const effective: ProspectQualifyDebug = debug ?? {
    sourceContext: 'search_result_only',
    finalStage: null,
    sentToApi: normalizeProspectForApi(fallbackSnippet!),
    apiCalls: [],
  };
  const sourceContext = resolveSourceContext(effective);

  return (
    <div className="mt-2 border-t border-dashed border-ob-border pt-2">
      <button
        type="button"
        className="flex w-full items-center justify-between gap-2 text-left text-[11px] font-medium text-ob-text-muted"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <span>
          {label} {open ? '▾' : '▸'}
        </span>
        <ContextBadge source={sourceContext} />
      </button>
      {open && (
        <div className={`mt-2 space-y-2 ${ob.devPanel}`}>
          <div className="flex flex-wrap items-center gap-2 text-[10px] text-ob-text-muted">
            {effective.prefilter ? (
              <span className="text-ob-warning">Prefilter only — not sent to API</span>
            ) : (
              <>
                <span>
                  Final stage:{' '}
                  <span className="text-ob-text">{effective.finalStage ?? '—'}</span>
                </span>
                <span>
                  sourceContext:{' '}
                  <span className="font-mono text-ob-text-secondary">{sourceContext}</span>
                </span>
              </>
            )}
          </div>

          {effective.qualificationContext && (
            <QualificationContextBlock ctx={effective.qualificationContext} />
          )}

          <div>
            <div className="mb-1 text-[10px] uppercase tracking-wide text-ob-text-muted">
              Sent to POST /qualify (normalized prospect)
            </div>
            <ProspectFields prospect={effective.sentToApi} />
          </div>

          {effective.apiCalls.length > 1 && (
            <div>
              <div className="mb-1 text-[10px] uppercase tracking-wide text-ob-text-muted">
                All API calls ({effective.apiCalls.length})
              </div>
              <div className="space-y-1">
                {effective.apiCalls.map((call, i) => (
                  <ApiCallBlock key={`${call.stage}-${i}`} call={call} index={i} />
                ))}
              </div>
            </div>
          )}

          <pre className={ob.debugPre}>
            {JSON.stringify(effective.sentToApi, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
}
