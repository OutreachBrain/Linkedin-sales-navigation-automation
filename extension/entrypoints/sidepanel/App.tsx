import { useCallback, useEffect, useState } from 'react';
import { CalibrationList } from '../../components/CalibrationList';
import { BuildProgressPanel } from '../../components/BuildProgressPanel';
import { CalibrationProgressPanel } from '../../components/CalibrationProgressPanel';
import { DefineForm } from '../../components/DefineForm';
import { PoorSearchBanner } from '../../components/PoorSearchBanner';
import { DevLinkedInCaptureTest } from '../../components/DevLinkedInCaptureTest';
import { ProgressPanel } from '../../components/ProgressPanel';
import {
  buildExportFilename,
  downloadCsv,
  prospectsToCsv,
} from '../../lib/csv-export';
import { PRODUCT_NAME } from '../../lib/branding';
import { CALIBRATION_SAMPLE_SIZE } from '../../lib/constants';
import { sendToBackground } from '../../lib/messaging';
import type { Prospect, Session, SessionDraft } from '../../lib/types';
import { ob } from '../../lib/ui/classes';

const MOCK_PROSPECT = {
  name: 'Sarah Smith',
  headline: 'Founder at Apex Staffing',
  title: 'Founder',
  company: 'Apex Staffing',
  location: 'Austin, TX',
  profileUrl: 'https://www.linkedin.com/in/example',
};

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [calibrationProspects, setCalibrationProspects] = useState<Prospect[]>(
    [],
  );
  const [apiOk, setApiOk] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<string | null>(null);
  const [scrollDebug, setScrollDebug] = useState<string | null>(null);
  const [inspectingProfileUrl, setInspectingProfileUrl] = useState<
    string | null
  >(null);

  const refresh = useCallback(async () => {
    const res = await sendToBackground({ type: 'GET_SESSION' });
    if (res.ok && 'session' in res) {
      setSession(res.session);
    }
    if (
      res.ok &&
      'session' in res &&
      res.session &&
      (res.session.phase === 'calibration' ||
        res.session.status === 'paused')
    ) {
      const cal = await sendToBackground({ type: 'GET_CALIBRATION_PROSPECTS' });
      if (cal.ok && 'prospects' in cal) {
        setCalibrationProspects(cal.prospects);
      }
    }
  }, []);

  useEffect(() => {
    void refresh();
    const id = setInterval(() => void refresh(), 1500);
    return () => clearInterval(id);
  }, [refresh]);

  useEffect(() => {
    sendToBackground({ type: 'HEALTH_CHECK' })
      .then((r) => {
        if (r.ok && 'health' in r) setApiOk(r.health.ok);
        else setApiOk(false);
      })
      .catch(() => setApiOk(false));
  }, []);

  async function run(action: () => Promise<{ ok: boolean; error?: string }>) {
    setBusy(true);
    setError(null);
    try {
      const res = await action();
      if (!res.ok) setError(res.error ?? 'Request failed');
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  const agreementRate =
    session && session.calibrationProcessed > 0
      ? Math.round(
          (1 -
            session.calibrationOverrides /
              Math.min(session.calibrationProcessed, CALIBRATION_SAMPLE_SIZE)) *
            100,
        )
      : null;

  const showDefine = !session || session.phase === 'define';
  const showWorkflow = session != null && session.phase !== 'define';

  const calibrationDone =
    session &&
    session.phase === 'calibration' &&
    (session.calibrationUi?.sampleComplete === true ||
      (session.calibrationProcessed >= CALIBRATION_SAMPLE_SIZE &&
        session.status === 'paused' &&
        !session.calibrationUi));

  async function handleExport() {
    const res = await sendToBackground({ type: 'GET_QUALIFIED_PROSPECTS' });
    if (!res.ok || !('prospects' in res)) {
      setError('Export failed');
      return;
    }
    if (res.prospects.length === 0) {
      setError(
        'No qualified prospects to export yet. Run calibration on Sales Navigator first.',
      );
      return;
    }
    if ('linkedInExportNote' in res && res.linkedInExportNote) {
      setError(res.linkedInExportNote);
    } else {
      setError(null);
    }
    const name = session?.campaignName ?? 'campaign';
    downloadCsv(
      buildExportFilename(name),
      prospectsToCsv(res.prospects),
    );
  }

  return (
    <div className={`${ob.page} space-y-4 p-4`}>
      <header className="border-b border-ob-border pb-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h1 className="text-base font-semibold leading-snug text-ob-text">
              {PRODUCT_NAME}
            </h1>
            <p className="mt-1 text-[10px] leading-snug text-ob-text-secondary">
              Build cleaner outbound lists with AI.
            </p>
          </div>
          <span
            className={
              apiOk === null
                ? ob.pill
                : apiOk
                  ? ob.pillSuccess
                  : ob.pillDanger
            }
          >
            API:{' '}
            {apiOk === null ? '…' : apiOk ? 'Connected' : 'Offline'}
          </span>
        </div>
      </header>

      {error && <div className={ob.alertError}>{error}</div>}

      {session?.lastError === 'medium_yield_warning' && (
        <div className={ob.alertWarning}>
          Your search contains a significant number of low-fit prospects. Consider
          tightening filters.
        </div>
      )}

      {session?.lastError &&
        session.lastError !== 'medium_yield_warning' &&
        session.status === 'paused' && (
          <div className="text-xs text-ob-text-secondary">{session.lastError}</div>
        )}

      {showDefine && (
        <section>
          <p className={`mb-3 ${ob.subheading}`}>
            {PRODUCT_NAME} is ready. Fill in your ICP, open a Sales
            Navigator people search in this browser window, then click{' '}
            <strong className="text-ob-text">Test first 20</strong>.
            {import.meta.env.DEV &&
              ' Use the test snippet below only to verify the API.'}
          </p>
          <h2 className={ob.sectionTitle}>1. Define</h2>
          <DefineForm
            disabled={busy}
            initial={
              session
                ? {
                    campaignName: session.campaignName,
                    icpText: session.icpText,
                    mustHave: session.mustHave,
                    exclusions: session.exclusions,
                    minScore: session.minScore,
                    targetCount: session.targetCount,
                  }
                : undefined
            }
            onSubmit={(draft: SessionDraft) =>
              run(async () =>
                sendToBackground({ type: 'CREATE_SESSION', draft }),
              )
            }
            onStartCalibration={(draft: SessionDraft) =>
              run(async () => {
                const created = await sendToBackground({
                  type: 'CREATE_SESSION',
                  draft,
                });
                if (!created.ok) return created;
                return sendToBackground({ type: 'START_CALIBRATION' });
              })
            }
          />
          {import.meta.env.DEV && (
            <div className={`mt-4 border-t ${ob.divider} pt-3`}>
              <button
                type="button"
                className={ob.btnGhost}
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    const r = await sendToBackground({
                      type: 'QUALIFY_TEST',
                      prospect: MOCK_PROSPECT,
                    });
                    if (r.ok && 'result' in r && r.result) {
                      setTestResult(JSON.stringify(r.result, null, 2));
                    }
                    return r;
                  })
                }
              >
                Qualify test snippet (API)
              </button>
              {testResult && (
                <pre className={ob.debugPre}>{testResult}</pre>
              )}
              <button
                type="button"
                className={`mt-3 block ${ob.btnGhost}`}
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    const r = await sendToBackground({
                      type: 'TEST_SEARCH_PAGE_SCROLL',
                    });
                    if (r.ok && 'scroll' in r && r.scroll) {
                      const s = r.scroll;
                      setScrollDebug(
                        [
                          `Scroll target:\n${s.scrollTarget}`,
                          `Method:\n${s.method}`,
                          `Before scrollTop:\n${s.beforeScrollTop}`,
                          `After scrollTop:\n${s.afterScrollTop}`,
                          `Scroll height:\n${s.scrollHeight}`,
                          `Client height:\n${s.clientHeight}`,
                          `Moved:\n${s.moved ? 'true' : 'false'}`,
                          `Leads moved (visual list):\n${
                            s.leadsMoved ? 'true' : 'false'
                          }`,
                          `DOM changed after scroll:\n${
                            s.domChanged ? 'true' : 'false'
                          }`,
                        ].join('\n\n'),
                      );
                    }
                    return r;
                  })
                }
              >
                Test search-page scroll (dev)
              </button>
              {scrollDebug && (
                <pre className={ob.debugPre}>{scrollDebug}</pre>
              )}
              <DevLinkedInCaptureTest disabled={busy} />
            </div>
          )}
        </section>
      )}

      {showWorkflow && session && (
        <>
          {import.meta.env.DEV && (
            <div className={ob.devPanel}>
              <DevLinkedInCaptureTest disabled={busy} />
              <button
                type="button"
                className={ob.btnGhost}
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    const r = await sendToBackground({
                      type: 'TEST_SEARCH_PAGE_SCROLL',
                    });
                    if (r.ok && 'scroll' in r && r.scroll) {
                      const s = r.scroll;
                      setScrollDebug(
                        [
                          `Scroll target:\n${s.scrollTarget}`,
                          `Method:\n${s.method}`,
                          `Before scrollTop:\n${s.beforeScrollTop}`,
                          `After scrollTop:\n${s.afterScrollTop}`,
                          `Scroll height:\n${s.scrollHeight}`,
                          `Client height:\n${s.clientHeight}`,
                          `Moved:\n${s.moved ? 'true' : 'false'}`,
                          `Leads moved (visual list):\n${
                            s.leadsMoved ? 'true' : 'false'
                          }`,
                          `DOM changed after scroll:\n${
                            s.domChanged ? 'true' : 'false'
                          }`,
                        ].join('\n\n'),
                      );
                    }
                    return r;
                  })
                }
              >
                Test search-page scroll (dev)
              </button>
              {scrollDebug && (
                <pre className={ob.debugPre}>{scrollDebug}</pre>
              )}
            </div>
          )}
          <ProgressPanel session={session} />

          {(session.phase === 'calibration' || calibrationDone) && (
            <section>
              <h2 className={ob.sectionTitle}>2. Test first 20</h2>
              {session.calibrationUi && (
                <CalibrationProgressPanel ui={session.calibrationUi} />
              )}
              <p className={`mb-2 ${ob.subheading}`}>
                Sample {session.calibrationProcessed}/{CALIBRATION_SAMPLE_SIZE}
                {agreementRate !== null && calibrationDone && (
                  <> · Agreement ~{agreementRate}%</>
                )}
              </p>
              <CalibrationList
                prospects={calibrationProspects}
                autoResolving={
                  session.calibrationUi?.workflowPhase === 'resolving' ||
                  session.calibrationUi?.workflowPhase ===
                    'resolving_sample_context' ||
                  session.calibrationUi?.workflowPhase ===
                    'resolving_sample_linkedin_urls'
                }
                inspectingProfileUrl={inspectingProfileUrl}
                onInspectProfile={(url) => {
                  setInspectingProfileUrl(url);
                  setError(null);
                  void sendToBackground({ type: 'INSPECT_PROFILE', profileUrl: url })
                    .then((res) => {
                      if (!res.ok) {
                        setError(res.error ?? 'Inspect failed');
                      }
                      return refresh();
                    })
                    .finally(() => setInspectingProfileUrl(null));
                }}
                onOverride={(url, decision, why) =>
                  run(() =>
                    sendToBackground({
                      type: 'OVERRIDE_CALIBRATION',
                      profileUrl: url,
                      decision,
                      why,
                    }),
                  )
                }
              />
              {!calibrationDone && (
                <div className="mt-3 space-y-2">
                  {session.status === 'paused' &&
                    session.calibrationProcessed < CALIBRATION_SAMPLE_SIZE && (
                      <p className={ob.alertWarning}>
                        Paused at {session.calibrationProcessed}/
                        {CALIBRATION_SAMPLE_SIZE}.
                        {session.lastError ? (
                          <> {session.lastError}</>
                        ) : (
                          <>
                            {' '}
                            Scroll the Sales Nav results list, then click{' '}
                            <strong>Resume</strong>.
                          </>
                        )}
                      </p>
                    )}
                  <div className="flex flex-wrap gap-2">
                    {session.status === 'calibration' && (
                      <button
                        type="button"
                        disabled={busy}
                        className={ob.btnSecondary}
                        onClick={() =>
                          run(() => sendToBackground({ type: 'PAUSE' }))
                        }
                      >
                        Pause
                      </button>
                    )}
                    {session.status === 'paused' && (
                      <button
                        type="button"
                        disabled={busy}
                        className={ob.btnPrimary}
                        onClick={() =>
                          run(() => sendToBackground({ type: 'RESUME' }))
                        }
                      >
                        Resume
                      </button>
                    )}
                  </div>
                </div>
              )}
              {calibrationDone && (
                <button
                  type="button"
                  disabled={busy}
                  className={`mt-3 ${ob.btnPrimaryFull}`}
                  onClick={() =>
                    run(() => sendToBackground({ type: 'CONTINUE_TO_BUILD' }))
                  }
                >
                  Continue to build
                </button>
              )}
            </section>
          )}

          {session.phase === 'poor_search' && (
            <PoorSearchBanner
              session={session}
              onContinueAnyway={() =>
                run(() => sendToBackground({ type: 'CONTINUE_ANYWAY' }))
              }
            />
          )}

          {(session.phase === 'running' ||
            session.phase === 'completed' ||
            session.status === 'paused') &&
            session.phase !== 'calibration' &&
            session.phase !== 'poor_search' && (
              <section>
                <h2 className={ob.sectionTitle}>3. Build</h2>
                {session.buildUi && (
                  <BuildProgressPanel
                    ui={session.buildUi}
                    onExportCsv={() => void handleExport()}
                  />
                )}
                <div className="flex flex-wrap gap-2">
                  {(session.status === 'running' ||
                    session.status === 'calibration') && (
                    <button
                      type="button"
                      disabled={busy}
                      className={ob.btnSecondary}
                      onClick={() => run(() => sendToBackground({ type: 'PAUSE' }))}
                    >
                      Pause
                    </button>
                  )}
                  {session.status === 'paused' &&
                    session.phase !== 'define' &&
                    session.phase !== 'stopped' && (
                      <button
                        type="button"
                        disabled={busy}
                        className={ob.btnPrimary}
                        onClick={() =>
                          run(() => sendToBackground({ type: 'RESUME' }))
                        }
                      >
                        Resume
                      </button>
                    )}
                  <button
                    type="button"
                    disabled={busy}
                    className={ob.btnSecondary}
                    onClick={() => run(() => sendToBackground({ type: 'STOP' }))}
                  >
                    Stop
                  </button>
                </div>
              </section>
            )}

          <section className={ob.cardPad}>
            <h2 className={ob.sectionTitle}>4. Export</h2>
            <button
              type="button"
              disabled={busy || session.qualified === 0}
              className={`w-full ${ob.btnSecondary} py-2.5 disabled:opacity-40`}
              onClick={() => void handleExport()}
            >
              Export CSV
              {session.qualified > 0
                ? ` (${session.qualified} qualified)`
                : ''}
            </button>
            {session.qualified === 0 && (
              <p className={`mt-1 text-[11px] ${ob.muted}`}>
                Available after qualified prospects are saved during calibration
                or build.
              </p>
            )}
          </section>

          <button
            type="button"
            disabled={busy}
            className={`w-full ${ob.btnGhost}`}
            onClick={() => run(() => sendToBackground({ type: 'CLEAR_SESSION' }))}
          >
            Clear session
          </button>

          {import.meta.env.DEV && session.debugLastQualify && (
            <details className={`text-[10px] ${ob.muted}`}>
              <summary>Debug last qualify</summary>
              <pre className="overflow-auto">
                {JSON.stringify(session.debugLastQualify, null, 2)}
              </pre>
            </details>
          )}
        </>
      )}

      <footer className={`border-t ${ob.divider} pt-3 text-center text-[10px] text-ob-text-muted`}>
        {PRODUCT_NAME}
      </footer>
    </div>
  );
}
