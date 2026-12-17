import { useState } from 'react';
import { LinkedInUrlCaptureDebugPanel } from './LinkedInUrlCaptureDebugPanel';
import type { LinkedInUrlCaptureDebugReport } from '../lib/sales-nav/linkedin-url-capture-debug';
import { sendToBackground } from '../lib/messaging';
import { ob } from '../lib/ui/classes';

interface Props {
  disabled?: boolean;
}

export function DevLinkedInCaptureTest({ disabled }: Props) {
  const [report, setReport] = useState<LinkedInUrlCaptureDebugReport | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function runCapture() {
    setBusy(true);
    setError(null);
    try {
      const res = await sendToBackground({ type: 'TEST_CAPTURE_LINKEDIN_URL' });
      if (!res.ok) {
        setError(res.error ?? 'Capture failed');
        setReport(null);
        return;
      }
      if ('linkedInCaptureDebug' in res && res.linkedInCaptureDebug) {
        setReport(res.linkedInCaptureDebug);
      } else {
        setError('No debug report returned');
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3">
      <button
        type="button"
        className={ob.btnGhost}
        disabled={disabled || busy}
        onClick={() => void runCapture()}
      >
        {busy ? 'Capturing…' : 'Test capture LinkedIn URL (dev)'}
      </button>
      <p className="mt-1 text-[10px] text-ob-text-muted">
        Open a Sales Navigator lead profile panel first, then run this test.
      </p>
      {error && <div className={`mt-2 ${ob.alertError}`}>{error}</div>}
      <LinkedInUrlCaptureDebugPanel report={report} />
    </div>
  );
}
