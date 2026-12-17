import OpenAI from 'openai';
import {
  analyzeRejectionsResponseSchema,
  type AnalyzeRejectionsResponse,
} from './schemas.js';

const MODEL = 'gpt-4o-mini';

export async function analyzeRejections(
  client: OpenAI,
  icp: string,
  rejections: { rejectionReason: string | null; reason?: string }[],
): Promise<AnalyzeRejectionsResponse> {
  const summary = rejections
    .map((r) => r.rejectionReason || r.reason || 'unknown')
    .join('\n');

  const completion = await client.chat.completions.create({
    model: MODEL,
    messages: [
      {
        role: 'system',
        content:
          'You analyze rejected sales prospects and suggest search filter improvements. Be concise.',
      },
      {
        role: 'user',
        content: `ICP: ${icp}

Rejection reasons (${rejections.length} total):
${summary}

Return JSON with:
- categories: array of { label, count } grouping similar rejection reasons
- diagnosis: one sentence primary issue
- filterSuggestions: { titles: { add: string[], exclude: string[] }, headcount?: string, industry?: string }`,
      },
    ],
    response_format: { type: 'json_object' },
  });

  const raw = completion.choices[0]?.message?.content;
  if (!raw) throw new Error('Empty model response');
  return analyzeRejectionsResponseSchema.parse(JSON.parse(raw));
}
