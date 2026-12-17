import type { LinkedInUrlCaptureDebugReport } from '../lib/sales-nav/linkedin-url-capture-debug';
import { ob } from '../lib/ui/classes';

function formatReport(report: LinkedInUrlCaptureDebugReport): string {
  const lines: string[] = [
    `Lead detected: ${report.leadDetected ?? '(none)'}`,
    '',
    `Overflow button found: ${report.overflowButtonFound ? 'yes' : 'no'}`,
    `Selector: ${report.selectorUsed}`,
    `aria-controls (debug only): ${report.ariaControls ?? '(none)'}`,
    `aria-expanded before: ${report.ariaExpandedBefore ?? '(none)'}`,
    `Click attempted: ${report.clickAttempted ? 'yes' : 'no'}`,
    `Click method: ${report.clickMethod ?? '(none)'}`,
    `aria-expanded after: ${report.ariaExpandedAfter ?? '(none)'}`,
    '',
    `Controlled menu found (optional debug): ${
      report.controlledMenuFound == null
        ? 'n/a'
        : report.controlledMenuFound
          ? 'yes'
          : 'no'
    }`,
    `LinkedIn anchors found globally: ${report.linkedInAnchorsFoundGlobally}`,
    `Matching visible anchor found: ${report.matchingVisibleAnchorFound ? 'yes' : 'no'}`,
    `Anchor text: ${report.anchorText ?? '(none)'}`,
    `Extraction source: ${report.extractionSource ?? '(none)'}`,
    `Wait: ${report.menuWaitMs}ms`,
    '',
    `Raw href: ${report.rawHref ?? '(none)'}`,
    `Normalized LinkedIn URL: ${report.normalizedLinkedInUrl ?? '(none)'}`,
    '',
    `Capture status: ${report.captureStatus}`,
  ];
  if (report.overflowButtonOuterHtml) {
    lines.push('', `Overflow button outerHTML: ${report.overflowButtonOuterHtml}`);
  }
  if (report.error) {
    lines.push('', `Error: ${report.error}`);
  }
  return lines.join('\n');
}

interface Props {
  report: LinkedInUrlCaptureDebugReport | null;
}

export function LinkedInUrlCaptureDebugPanel({ report }: Props) {
  if (!report) return null;
  return (
    <div className={`mt-3 ${ob.cardInner}`}>
      <div className="text-[10px] font-semibold uppercase tracking-wide text-ob-text-muted">
        LinkedIn URL capture debug
      </div>
      <pre className={`mt-2 ${ob.debugPre}`}>{formatReport(report)}</pre>
    </div>
  );
}
