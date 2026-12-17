import { icpRequiresOwnB2BSoftwareProduct } from './b2b-software-product-evidence.js';
import type { QualifyRequest, QualifyStage } from './schemas.js';

function formatSearchContext(ctx: QualifyRequest['searchContext']): string {
  if (!ctx) return '';
  const lines: string[] = [];
  if (ctx.geography?.trim()) lines.push(`Geography filter: ${ctx.geography.trim()}`);
  if (ctx.companyHeadcount?.trim()) {
    lines.push(`Company headcount filter: ${ctx.companyHeadcount.trim()}`);
  }
  if (ctx.industry?.trim()) lines.push(`Industry filter: ${ctx.industry.trim()}`);
  if (ctx.titleFilters?.length) {
    lines.push(`Title filters: ${ctx.titleFilters.join('; ')}`);
  }
  if (ctx.rawFilterLabels?.length) {
    lines.push(
      `Other visible search filters: ${ctx.rawFilterLabels.slice(0, 12).join('; ')}`,
    );
  }
  if (lines.length === 0) return '';
  return `\nSales Navigator search context (supporting only — cannot satisfy hard must-haves by itself):\n${lines.map((l) => `- ${l}`).join('\n')}\n`;
}

const EVIDENCE_RULE = `Judge only from supplied evidence. The reason field must cite ONLY facts explicitly present in the supplied prospect fields — never inferred.

Company names alone are NEVER evidence of industry or service type.
Substrings inside a company name (Executive, Resources, Talent, People, Staff, HR, etc.) must NOT be treated as proof of services.

Founder, President, CEO, Owner confirm leadership/decision-maker fit only — not that the company offers any particular service.

When the campaign ICP or must-have criteria require a specific offering/industry fit, return needs_more_context at search-card stage unless non-company-name fields explicitly confirm that fit — not qualified on inference alone.

Scores of 90+ require positive evidence (true, not null) for every important must-have, including industryFit when industry/service is required.

Missing evidence must not be treated as confirmation.
If a must-have criterion cannot be verified but the prospect could plausibly fit, return needs_more_context (search-card) or needs_enrichment / needs_company_enrichment (later stages) — not qualified.

Reject ONLY when visible information affirmatively shows the prospect violates the campaign ICP or exclusions.

Senior employee titles do not automatically mean company owner/founder unless leadership is explicitly stated.`;

function formatProspect(prospect: QualifyRequest['prospect']): string {
  const lines = [
    `Name: ${prospect.name}`,
    prospect.headline ? `Headline: ${prospect.headline}` : null,
    prospect.title ? `Current title: ${prospect.title}` : null,
    prospect.company ? `Company: ${prospect.company}` : null,
    prospect.location ? `Location: ${prospect.location}` : null,
    prospect.companySize ? `Company size: ${prospect.companySize}` : null,
    prospect.industry ? `Industry: ${prospect.industry}` : null,
    prospect.about ? `About: ${prospect.about}` : null,
    prospect.experience ? `Experience: ${prospect.experience}` : null,
    prospect.specialties ? `Specialties: ${prospect.specialties}` : null,
    prospect.searchCardCurrentRoles?.length
      ? `Search card current roles:\n${prospect.searchCardCurrentRoles
          .map((r) => `- ${r.raw}${r.isPrimary ? ' (primary display)' : ''}`)
          .join('\n')}`
      : null,
    prospect.latestExperience
      ? [
          'Latest experience (from lead profile):',
          prospect.latestExperience.title
            ? `  Title: ${prospect.latestExperience.title}`
            : null,
          prospect.latestExperience.company
            ? `  Company: ${prospect.latestExperience.company}`
            : null,
          prospect.latestExperience.date
            ? `  Date: ${prospect.latestExperience.date}`
            : null,
          prospect.latestExperience.description
            ? `  Description: ${prospect.latestExperience.description}`
            : null,
        ]
          .filter(Boolean)
          .join('\n')
      : null,
    prospect.experienceEntries?.length
      ? `Structured experience (current roles marked):\n${prospect.experienceEntries
          .map((e) => {
            const head = [
              e.title,
              e.company ? `@ ${e.company}` : null,
              e.isCurrent ? '(current)' : null,
            ]
              .filter(Boolean)
              .join(' ');
            const dates = [e.startDate, e.endDate].filter(Boolean).join(' – ');
            const loc = e.location ? `Location: ${e.location}` : null;
            const desc = e.description ? `Description: ${e.description}` : null;
            return [`- ${head}`, dates || null, loc, desc].filter(Boolean).join('\n  ');
          })
          .join('\n')}`
      : null,
    prospect.companyDescription
      ? `Company description: ${prospect.companyDescription}`
      : null,
    `Profile URL: ${prospect.profileUrl}`,
  ].filter(Boolean);
  return lines.join('\n');
}

function fullProfileSoftwareInstructions(): string {
  return `Stage: Full Sales Navigator profile (sourceContext full_profile — final qualification).

Allowed decisions: qualified, maybe, rejected, needs_more_context (only if critical must-have evidence is still genuinely absent after full profile review).
This is the FINAL decision — re-evaluate using all supplied fields and the campaign ICP/must-have/exclusions below. Prior search-card needs_more_context is not binding; decide from full profile evidence only.

Evaluate PRODUCT FIT (own B2B software/SaaS/platform used by business customers), not agency/service delivery.

qualified = current founder/co-founder/owner at a company that operates its own software product/platform for business use, per campaign ICP/must-have.
maybe = borderline (unclear scale, ambiguous platform).
rejected = wrong offering (services-only, non-software venture, employee not owner, etc.).

Multiple current roles: leadership and product evidence must refer to the SAME current company-role pair.

When qualified, set qualifyingCompany, qualifyingRole, serviceEvidence (verbatim product/platform excerpt), and serviceEvidenceSource (headline | about | experience_description | company_description).

Product excerpt must describe the SAME company as qualifyingCompany and prove that company operates its own software/SaaS/platform for businesses — not biography about other employers.

Do NOT require subscription, churn, retention, recurring revenue, or client-facing services language when the profile explicitly describes an own B2B software/SaaS/platform product.

Never infer product type from company name alone.`;
}

function fullProfileServiceCampaignInstructions(): string {
  return `Stage: Full Sales Navigator profile (sourceContext full_profile — final qualification).

Allowed decisions: qualified, maybe, rejected, needs_more_context (only if critical must-have evidence is still genuinely absent after full profile review).
This is the FINAL decision — re-evaluate the complete campaign ICP using all supplied fields.

qualified = important must-have criteria are positively supported in supplied data.
maybe = enough information to judge, but fit is borderline.
rejected = prospect clearly fails an important criterion.

Multiple current roles/companies: leadership and campaign-fit evidence must come from the SAME current company-role pair.

When qualified, set qualifyingCompany, qualifyingRole, serviceEvidence, and serviceEvidenceSource for the single aligned current company-role pair (all null when not qualified).

serviceEvidence must describe the SAME company as qualifyingCompany and substantively match campaign ICP/must-have criteria — not role titles alone, not biography about unrelated businesses.

serviceEvidenceSource: headline | about | experience_description | company_description.

Never infer fit from company name alone.`;
}

function stageInstructions(
  stage: QualifyStage,
  icp: string,
  mustHave?: string,
): string {
  switch (stage) {
    case 'search_card':
      return `Stage: Search result card (search_result_only — limited visible fields).

Allowed decisions ONLY: qualified, rejected, needs_more_context.
Do NOT use needs_enrichment, needs_company_enrichment, or maybe at this stage.

Decision hierarchy (apply in order):
1. Explicit hard exclusion OR clear failure of a hard must-have → rejected (even if other fields are missing).
2. All important must-haves positively supported in supplied data → qualified.
3. Plausible fit but a material criterion genuinely cannot be determined AND could change the outcome → needs_more_context.

needs_more_context ONLY when missing information could realistically change the final decision.

Evaluate hard leadership/ownership must-haves BEFORE defaulting to needs_more_context.
Set evidence.industryFit true ONLY when non-company-name fields explicitly support the campaign ICP/must-have criteria.
Set evidence.decisionMaker true only for founder, owner, CEO, president, managing partner, or equivalent company leader — false for clear employee/practitioner roles when leadership is required.

Company headcount/size is a preference only unless the campaign explicitly makes it a hard must-have.`;
    case 'full_profile':
      return icpRequiresOwnB2BSoftwareProduct(icp, mustHave)
        ? fullProfileSoftwareInstructions()
        : fullProfileServiceCampaignInstructions();
    case 'profile_enriched':
      return `Stage: Profile enrichment (full_profile_context — search card + lead profile details).

Allowed decisions: qualified, rejected, needs_company_enrichment, maybe, needs_enrichment.
Use needs_company_enrichment when person/role looks plausible but company type/industry is still unclear.
Never infer service/industry from company name alone.`;
    case 'company_enriched':
      return `Stage: Company enrichment (full available evidence).

Allowed decisions: qualified, rejected, maybe.
Make a final decision. Use maybe (not rejected) if company type remains genuinely unknown.`;
    default:
      return '';
  }
}

export function buildQualifyMessages(body: QualifyRequest) {
  const calibration =
    body.calibrationRules && body.calibrationRules.length > 0
      ? `\nCalibration rules (from user corrections):\n${body.calibrationRules.map((r) => `- ${r}`).join('\n')}`
      : '';

  const system = `You are a strict B2B sales prospect qualification analyst.
Preserve list quality; do not maximize acceptances.

${EVIDENCE_RULE}

Evidence fields (true = affirmatively met in supplied data, false = affirmatively failed, null = unknown):
decisionMaker, industryFit, geographyFit, companySizeFit

Do not treat unknown (null) as true. Do not qualify when a must-have is unverified.

Score bands when score applies: A 85-100, B 70-84, C 50-69.
Set score and category null when decision is needs_more_context.
Minimum score threshold for this campaign: ${body.minScore ?? 70} (scores below this should not be qualified unless decision is needs_more_context).

${stageInstructions(body.stage, body.icp, body.mustHave)}`;

  const user = `Campaign:
${body.campaignName?.trim() || '(unnamed campaign)'}

ICP:
${body.icp}

${body.mustHave ? `Must-have criteria:\n${body.mustHave}\n` : ''}
${body.exclusions ? `Exclusions:\n${body.exclusions}\n` : ''}
${calibration}
${formatSearchContext(body.searchContext)}

Prospect information:
${formatProspect(body.prospect)}

Return JSON: decision, score, confidence, category, evidence, missingInformation, reason, rejectionReason.`;

  return { system, user };
}
