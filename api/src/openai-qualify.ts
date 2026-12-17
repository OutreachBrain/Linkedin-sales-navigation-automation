import OpenAI from 'openai';
import {
  QUALIFICATION_JSON_SCHEMA,
  qualificationResultSchema,
  type QualifyRequest,
  type QualificationResult,
} from './schemas.js';
import { buildQualifyMessages } from './prompt.js';
import { enforceFullProfileEvidenceRules } from './full-profile-guard.js';
import { enforceSearchCardEvidenceRules } from './search-card-guard.js';

const MODEL = 'gpt-4o-mini';
const MAX_RETRIES = 2;

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

function normalizeCategory(value: unknown): unknown {
  if (value == null) return null;
  if (typeof value === 'string') {
    const t = value.trim();
    if (t === '' || t.toLowerCase() === 'null' || t.toLowerCase() === 'none') {
      return null;
    }
  }
  return value;
}

function normalizeParsed(json: Record<string, unknown>): Record<string, unknown> {
  if (
    typeof json.confidence === 'number' &&
    json.confidence > 1 &&
    json.confidence <= 100
  ) {
    json.confidence = json.confidence / 100;
  }
  if (json.rejection_reason != null && json.rejectionReason == null) {
    json.rejectionReason = json.rejection_reason;
  }
  json.category = normalizeCategory(json.category);
  if (
    json.score == null &&
    json.category != null &&
    !['A', 'B', 'C'].includes(String(json.category))
  ) {
    json.category = null;
  }
  if (json.qualifyingCompany === undefined) json.qualifyingCompany = null;
  if (json.qualifyingRole === undefined) json.qualifyingRole = null;
  if (json.serviceEvidence === undefined) json.serviceEvidence = null;
  if (json.serviceEvidenceSource === undefined) {
    json.serviceEvidenceSource = null;
  }
  return json;
}

export async function qualifyProspect(
  client: OpenAI,
  body: QualifyRequest,
): Promise<QualificationResult> {
  const { system, user } = buildQualifyMessages(body);
  if (
    body.stage === 'full_profile' &&
    process.env.QUALIFY_DEV_LOG !== '0'
  ) {
    console.log('[qualify:full_profile:system-prompt]', system);
    console.log('[qualify:full_profile:campaign-context]', {
      campaignName: body.campaignName,
      icp: body.icp,
      mustHave: body.mustHave,
      exclusions: body.exclusions,
      prospectName: body.prospect.name,
    });
  }
  let lastError: unknown;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      const completion = await client.chat.completions.create({
        model: MODEL,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        response_format: {
          type: 'json_schema',
          json_schema: {
            name: 'qualification_result',
            strict: true,
            schema: QUALIFICATION_JSON_SCHEMA,
          },
        },
      });

      const raw = completion.choices[0]?.message?.content;
      if (!raw) throw new Error('Empty model response');

      let parsed = qualificationResultSchema.parse(
        normalizeParsed(JSON.parse(raw) as Record<string, unknown>),
      );
      if (body.stage === 'search_card') {
        parsed = enforceSearchCardEvidenceRules(parsed, {
          icp: body.icp,
          mustHave: body.mustHave,
          prospect: body.prospect,
        });
      } else if (body.stage === 'full_profile') {
        parsed = enforceFullProfileEvidenceRules(parsed, {
          icp: body.icp,
          mustHave: body.mustHave,
          prospect: body.prospect,
        });
      }
      console.log(
        `[qualify:${body.stage}] ${body.prospect.name} → ${parsed.decision}${parsed.score != null ? ` (${parsed.score})` : ''}`,
      );
      return parsed;
    } catch (err) {
      lastError = err;
      const message = err instanceof Error ? err.message : String(err);
      const status = (err as { status?: number }).status;
      const transient =
        message.includes('Premature close') ||
        message.includes('ECONNRESET') ||
        message.includes('ETIMEDOUT');
      if (
        attempt < MAX_RETRIES &&
        (transient || status === 429 || (status && status >= 500))
      ) {
        await sleep(1000 * (attempt + 1));
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}
