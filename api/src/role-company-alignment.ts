import {
  findSoftwareProductQualifyingCandidate,
  icpRequiresOwnB2BSoftwareProduct,
} from './b2b-software-product-evidence.js';
import type { ProspectSnippet, QualificationResult } from './schemas.js';
import {
  findSubstantiveServiceEvidenceForSlot,
  type ServiceEvidenceSource,
} from './service-evidence-validation.js';
import { hasCompanyLeadershipTitle, icpRequiresAgencyLeadership } from './search-card-titles.js';

export interface RoleCompanySlot {
  company: string;
  title: string | null;
  description: string | null;
}

export interface AlignedQualifyingPair {
  company: string;
  role: string;
  serviceEvidence: string;
  serviceEvidenceSource: ServiceEvidenceSource;
}

function normalizeCompanyKey(company: string): string {
  return company.trim().toLowerCase().replace(/\s+/g, ' ');
}

function slotKey(slot: RoleCompanySlot): string {
  return `${normalizeCompanyKey(slot.company)}|${(slot.title ?? '').trim().toLowerCase()}`;
}

function profileFieldsForCompanyMatch(
  prospect: ProspectSnippet,
  company: string,
): string {
  const key = normalizeCompanyKey(company);
  const primaryKey = normalizeCompanyKey(prospect.company ?? '');
  if (!key || !primaryKey || key !== primaryKey) return '';
  return [
    prospect.headline,
    prospect.about,
    prospect.specialties,
    prospect.companyDescription,
    prospect.industry,
    prospect.experience,
  ]
    .filter(Boolean)
    .join(' ')
    .trim();
}

function slotEvidenceText(
  slot: RoleCompanySlot,
  prospect: ProspectSnippet,
  allSlots: RoleCompanySlot[],
): string {
  const slotText = [slot.title, slot.company, slot.description]
    .filter(Boolean)
    .join(' ')
    .trim();
  const shared =
    allSlots.length === 1
      ? [
          prospect.headline,
          prospect.about,
          prospect.specialties,
          prospect.companyDescription,
          prospect.industry,
          prospect.experience,
        ]
          .filter(Boolean)
          .join(' ')
          .trim()
      : profileFieldsForCompanyMatch(prospect, slot.company);
  return [slotText, shared].filter(Boolean).join(' ').trim();
}

export function collectCurrentRoleCompanySlots(
  prospect: ProspectSnippet,
): RoleCompanySlot[] {
  const slots: RoleCompanySlot[] = [];
  const seen = new Set<string>();

  const add = (company: string | null | undefined, title: string | null | undefined, description?: string | null) => {
    const c = company?.trim();
    if (!c) return;
    const slot: RoleCompanySlot = {
      company: c,
      title: title?.trim() || null,
      description: description?.trim() || null,
    };
    const key = slotKey(slot);
    if (seen.has(key)) return;
    seen.add(key);
    slots.push(slot);
  };

  for (const entry of prospect.experienceEntries ?? []) {
    if (!entry.isCurrent) continue;
    add(entry.company, entry.title, entry.description);
  }

  for (const role of prospect.searchCardCurrentRoles ?? []) {
    add(role.company, role.title ?? role.raw, null);
  }

  add(prospect.company, prospect.title, null);

  const latest = prospect.latestExperience;
  if (latest?.company?.trim()) {
    add(latest.company, latest.title, latest.description);
  }

  return slots;
}

export function slotHasLeadership(
  slot: RoleCompanySlot,
  prospect: ProspectSnippet,
  allSlots: RoleCompanySlot[],
): boolean {
  return hasCompanyLeadershipTitle(slotEvidenceText(slot, prospect, allSlots));
}

export function slotHasCampaignServiceFit(
  slot: RoleCompanySlot,
  prospect: ProspectSnippet,
  allSlots: RoleCompanySlot[],
  icp: string,
  mustHave?: string,
): boolean {
  return (
    findSubstantiveServiceEvidenceForSlot(
      slot,
      prospect,
      allSlots,
      icp,
      mustHave,
    ) != null
  );
}

export function findAlignedQualifyingPair(
  prospect: ProspectSnippet,
  icp: string,
  mustHave?: string,
): AlignedQualifyingPair | null {
  const requiresLeadership = icpRequiresAgencyLeadership(icp, mustHave);
  const slots = collectCurrentRoleCompanySlots(prospect);

  for (const slot of slots) {
    const leadership = slotHasLeadership(slot, prospect, slots);
    const service = slotHasCampaignServiceFit(
      slot,
      prospect,
      slots,
      icp,
      mustHave,
    );
    const substantive = findSubstantiveServiceEvidenceForSlot(
      slot,
      prospect,
      slots,
      icp,
      mustHave,
    );
    if (requiresLeadership && leadership && service && substantive) {
      return {
        company: slot.company,
        role: slot.title ?? 'Leader',
        serviceEvidence: substantive.serviceEvidence,
        serviceEvidenceSource: substantive.serviceEvidenceSource,
      };
    }
    if (!requiresLeadership && service && substantive) {
      return {
        company: slot.company,
        role: slot.title ?? '',
        serviceEvidence: substantive.serviceEvidence,
        serviceEvidenceSource: substantive.serviceEvidenceSource,
      };
    }
  }

  return null;
}

/** Leadership and service evidence must come from the same current company slot. */
export function hasCrossCompanyQualificationLeak(
  prospect: ProspectSnippet,
  icp: string,
  mustHave?: string,
): boolean {
  if (!icpRequiresAgencyLeadership(icp, mustHave)) return false;
  const slots = collectCurrentRoleCompanySlots(prospect);
  const leadershipCompanies = new Set(
    slots
      .filter((s) => slotHasLeadership(s, prospect, slots))
      .map((s) => normalizeCompanyKey(s.company)),
  );
  const serviceCompanies = new Set(
    slots
      .filter((s) =>
        slotHasCampaignServiceFit(s, prospect, slots, icp, mustHave),
      )
      .map((s) => normalizeCompanyKey(s.company)),
  );
  if (leadershipCompanies.size === 0 || serviceCompanies.size === 0) return false;
  for (const c of leadershipCompanies) {
    if (serviceCompanies.has(c)) return false;
  }
  return true;
}

export function withQualifyingPairFields(
  result: QualificationResult,
  pair: AlignedQualifyingPair | null,
): QualificationResult {
  return {
    ...result,
    qualifyingCompany: pair?.company ?? null,
    qualifyingRole: pair?.role ?? null,
    serviceEvidence: pair?.serviceEvidence ?? null,
    serviceEvidenceSource: pair?.serviceEvidenceSource ?? null,
  };
}

export function applyRoleCompanyAlignment(
  result: QualificationResult,
  opts: { icp: string; mustHave?: string; prospect: ProspectSnippet },
): QualificationResult {
  let pair = findAlignedQualifyingPair(opts.prospect, opts.icp, opts.mustHave);
  if (!pair && icpRequiresOwnB2BSoftwareProduct(opts.icp, opts.mustHave)) {
    const software = findSoftwareProductQualifyingCandidate(
      opts.prospect,
      opts.icp,
      opts.mustHave,
    );
    if (software?.productEvidence) {
      pair = {
        company: software.company,
        role: software.role,
        serviceEvidence: software.productEvidence,
        serviceEvidenceSource: 'about',
      };
    }
  }
  let r = withQualifyingPairFields(result, pair);

  if (r.decision === 'qualified' && !pair) {
    const leak = hasCrossCompanyQualificationLeak(
      opts.prospect,
      opts.icp,
      opts.mustHave,
    );
    return withQualifyingPairFields(
      {
        ...r,
        decision: leak ? 'rejected' : 'needs_more_context',
        score: null,
        category: null,
        evidence: {
          ...r.evidence,
          industryFit: leak ? false : null,
          decisionMaker: leak ? false : r.evidence.decisionMaker,
        },
        rejectionReason: leak
          ? 'Leadership and service evidence refer to different companies'
          : null,
        reason: leak
          ? 'Leadership/decision-maker evidence and campaign service-fit evidence must refer to the same current company. Cannot combine founder role at one company with service evidence at another.'
          : 'No single current company role satisfies both leadership and campaign service-fit requirements in the supplied profile.',
      },
      null,
    );
  }

  if (r.decision === 'qualified' && pair) {
    r = {
      ...r,
      evidence: {
        ...r.evidence,
        decisionMaker: true,
        industryFit: true,
      },
      reason: `Founder/leader of ${pair.company} (${pair.role}) with service evidence at the same company: ${pair.serviceEvidence}`,
      rejectionReason: null,
    };
  }

  return withQualifyingPairFields(r, pair);
}
