import type { Prospect } from '../lib/types';
import { ob } from '../lib/ui/classes';

interface Props {
  prospect: Prospect;
}

export function ProfileEnrichmentDebugPanel({ prospect }: Props) {
  const status = prospect.profileEnrichmentStatus ?? 'not_started';
  if (status === 'not_started') return null;

  const exp = prospect.latestExperience;
  return (
    <div className={`mt-2 ${ob.cardInner}`}>
      <div className="text-[10px] font-semibold uppercase tracking-wide text-ob-text-muted">
        Profile enrichment ({status})
      </div>
      <div className="mt-2 space-y-2 text-xs text-ob-text-secondary">
        <div>
          <div className="font-medium text-ob-text">About:</div>
          <pre className={`mt-1 whitespace-pre-wrap ${ob.debugPre}`}>
            {prospect.about?.trim() ? prospect.about : '(none)'}
          </pre>
        </div>
        <div>
          <div className="font-medium text-ob-text">Latest experience:</div>
          <div className="mt-1 space-y-0.5">
            <div>Title: {exp?.title ?? '(none)'}</div>
            <div>Company: {exp?.company ?? '(none)'}</div>
            <div>Date: {exp?.date ?? '(none)'}</div>
            <div>
              Description:{' '}
              {exp?.description?.trim() ? exp.description : '(none)'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
