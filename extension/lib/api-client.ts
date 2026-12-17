import { API_BASE } from './constants';
import type {
  PoorSearchAnalysis,
  ProspectSnippet,
  QualificationResult,
  QualifyStage,
  SearchContext,
} from './types';

export async function healthCheck(): Promise<{ ok: boolean }> {
  const res = await fetch(`${API_BASE}/health`);
  if (!res.ok) throw new Error(`Health check failed: ${res.status}`);
  return res.json();
}

export async function qualifyProspectApi(body: {
  stage: QualifyStage;
  campaignName?: string;
  icp: string;
  mustHave?: string;
  exclusions?: string;
  minScore?: number;
  calibrationRules?: string[];
  prospect: ProspectSnippet;
  searchContext?: SearchContext | null;
}): Promise<QualificationResult> {
  const res = await fetch(`${API_BASE}/qualify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(
      typeof data.error === 'string' ? data.error : `Qualify failed: ${res.status}`,
    );
  }
  return { ...data, source: 'ai' as const };
}

export async function analyzeRejectionsApi(
  icp: string,
  rejections: { rejectionReason: string | null; reason?: string }[],
): Promise<PoorSearchAnalysis> {
  const res = await fetch(`${API_BASE}/analyze-rejections`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ icp, rejections }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error ?? `Analysis failed: ${res.status}`);
  }
  return data;
}
