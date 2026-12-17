import { useState } from 'react';
import type { SessionDraft } from '../lib/types';
import { DEFAULT_MIN_SCORE, DEFAULT_TARGET_COUNT } from '../lib/constants';
import { ob } from '../lib/ui/classes';

interface Props {
  initial?: SessionDraft;
  onSubmit: (draft: SessionDraft) => Promise<void>;
  onStartCalibration: (draft: SessionDraft) => Promise<void>;
  disabled?: boolean;
}

export function DefineForm({
  initial,
  onSubmit,
  onStartCalibration,
  disabled,
}: Props) {
  const [campaignName, setCampaignName] = useState(initial?.campaignName ?? '');
  const [icpText, setIcpText] = useState(initial?.icpText ?? '');
  const [targetCount, setTargetCount] = useState(
    initial?.targetCount ?? DEFAULT_TARGET_COUNT,
  );
  const [minScore, setMinScore] = useState(
    initial?.minScore ?? DEFAULT_MIN_SCORE,
  );
  const [mustHave, setMustHave] = useState(initial?.mustHave ?? '');
  const [exclusions, setExclusions] = useState(initial?.exclusions ?? '');

  function draft(): SessionDraft {
    return {
      campaignName,
      icpText,
      targetCount,
      minScore,
      mustHave,
      exclusions,
    };
  }

  return (
    <div className={`${ob.cardPad} space-y-3`}>
      <label className="block">
        <span className={ob.label}>Campaign name</span>
        <input
          className={ob.input}
          value={campaignName}
          onChange={(e) => setCampaignName(e.target.value)}
          placeholder="US Recruitment Agencies"
        />
      </label>
      <label className="block">
        <span className={ob.label}>What type of prospect are you looking for?</span>
        <textarea
          className={`${ob.textarea} h-28`}
          value={icpText}
          onChange={(e) => setIcpText(e.target.value)}
          placeholder="Founders of US recruitment agencies..."
        />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className={ob.label}>Target qualified</span>
          <input
            type="number"
            className={ob.input}
            value={targetCount}
            onChange={(e) => setTargetCount(Number(e.target.value))}
          />
        </label>
        <label className="block">
          <span className={ob.label}>Min score</span>
          <input
            type="number"
            className={ob.input}
            value={minScore}
            onChange={(e) => setMinScore(Number(e.target.value))}
          />
        </label>
      </div>
      <label className="block">
        <span className={ob.label}>Must-have (optional)</span>
        <textarea
          className={`${ob.textarea} h-16`}
          value={mustHave}
          onChange={(e) => setMustHave(e.target.value)}
        />
      </label>
      <label className="block">
        <span className={ob.label}>Exclusions (optional)</span>
        <textarea
          className={`${ob.textarea} h-16`}
          value={exclusions}
          onChange={(e) => setExclusions(e.target.value)}
        />
      </label>
      <div className="flex flex-wrap gap-2 pt-1">
        <button
          type="button"
          disabled={disabled || !icpText.trim()}
          onClick={() => void onSubmit(draft())}
          className={ob.btnSecondary}
        >
          Save
        </button>
        <button
          type="button"
          disabled={disabled || !icpText.trim()}
          onClick={() => void onStartCalibration(draft())}
          className={ob.btnPrimary}
        >
          Test first 20
        </button>
      </div>
    </div>
  );
}
