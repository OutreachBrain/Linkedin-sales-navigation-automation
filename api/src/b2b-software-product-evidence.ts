import type { ProspectSnippet } from './schemas.js';
import {
  collectCurrentCompanyNames,
  textReferencesCompany,
} from './service-evidence-company-alignment.js';
import { collectCurrentRoleCompanySlots, type RoleCompanySlot } from './role-company-alignment.js';
import { hasCompanyLeadershipTitle } from './search-card-titles.js';

export type SoftwareProductType =
  | 'own_software_product'
  | 'it_services'
  | 'network_or_media_platform'
  | 'ambiguous_platform'
  | 'non_software_company'
  | 'none';

export interface SoftwareProductCandidate {
  company: string;
  role: string;
  isCurrent: boolean;
  isFounderOwner: boolean;
  ownProductEvidence: string[];
  b2bEvidence: string[];
  otherCompanyEvidenceIgnored: string[];
  /** Primary snippet for qualifying pair / legacy consumers */
  productEvidence: string | null;
  productType: SoftwareProductType;
  b2bEvidenceFlag: boolean;
  isOwnProduct: boolean;
  qualifies: boolean;
  finalCandidateDecision: 'qualified' | 'rejected' | 'needs_more_context' | 'maybe' | 'not_evaluated';
}

const LOG_PREFIX = '[full-profile-candidates]';

export function icpRequiresOwnB2BSoftwareProduct(
  icp: string,
  mustHave?: string,
): boolean {
  const text = `${icp}\n${mustHave ?? ''}`.toLowerCase();
  return (
    /\b(saas|software product|software platform|b2b software|own saas|operate a\b.{0,30}software|subscription software|enterprise software)\b/.test(
      text,
    ) ||
    /\b(not services-only|services-only or staffing|own qualifying software product)\b/.test(
      text,
    )
  );
}

const IT_SERVICES_MARKERS =
  /\b(implementation services|crm implementation|erp implementation|consulting firm|systems integrator|custom software development|software development services|dev shop|integration services|api integrations? for clients|we build .{0,80} for (?:clients|customers)|building and scaling .{0,40} for (?:clients|customers)|platform development services)\b/i;

const BUILD_FOR_OTHERS =
  /\b(build(?:ing)?|develop(?:ing)?|scale(?:ing)?|deliver(?:ing)?)\s+(?:enterprise\s+)?(?:saas|software|platforms?)\s+for\s+(?:clients|customers|enterprises)\b/i;

const EXPLICIT_OWN_B2B_SOFTWARE =
  /\b(b2b\s+saas|bootstrapped\s+b2b\s+saas|saas\s+product|software\s+platform|ai\s+platform|ai-powered\s+platform|enterprise\s+software|business\s+software|software\s+product|browser automation platform|automation platform|unified platform|data provider powering|top b2b data provider)\b/i;

const OWN_PRODUCT_IS_A =
  /\b(?:is|are)\s+(?:a|an|the)\s+(?:mobile-first|cloud-based|cloud|ai-powered|enterprise|business|field sales|sales enablement|qualitative research|workflow|hr|finance|subscription|deterministic)?\s*[\w-]*\s*(?:software\s+)?(?:platform|application|product|software product|enterprise software product|business software|cloud platform|ai platform)\b/i;

const NAMED_COMPANY_COMMA_PRODUCT =
  /\b[A-Z][A-Za-z0-9&+.]{1,40},\s*a\s+[\w\s-]{0,80}(?:platform|application|software|saas)\b/i;

const OWN_PRODUCT_PLATFORM_FOR =
  /\b(?:software|sales|field sales|research|enablement|workflow|hr|finance|ai-powered|browser automation|deterministic browser automation|mobile-first)\s+[\w-]*\s*platform\b/i;

const BUILT_COMPANY_PRODUCT =
  /\bbuilt\s+[A-Z][A-Za-z0-9&+.]{1,40},?\s+a\b/i;

const USED_BY_BUSINESS =
  /\b(used by\s+(?:field sales|sales|enterprise|business|market research|consumer insights|teams|customers|companies)|for\s+(?:market research|consumer insights|enterprise|business|b2b|field sales|healthcare|firms)|helps firms|enterprise customers|fortune 500|powering thousands of|sales teams|small and medium service companies|b2b global)\b/i;

const GENERIC_NETWORK_PLATFORM =
  /\bglobal platform connecting\b|\bplatform connecting\b.{0,40}\b(decision-makers|professionals|community|members)\b/i;

const NON_SOFTWARE_VENTURE =
  /\b(customer education lab|education lab|podcast|media company|thought leadership|community lab)\b/i;

const OTHER_COMPANY_NAME_IN_SENTENCE =
  /\b(?:at|@|for|with)\s+([A-Z][A-Za-z0-9&+.]{2,40})\b|\b(Gainsight|Outreach|Azuqua|Salesforce|HubSpot|Stripe|Reteno|Stripo|Yespo)\b/;

function normalizeBlob(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

function splitSentences(text: string): string[] {
  return normalizeBlob(text)
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 8);
}

function otherCurrentCompanies(
  slotCompany: string,
  allCompanies: string[],
): string[] {
  const key = slotCompany.trim().toLowerCase();
  return allCompanies.filter((c) => c.trim().toLowerCase() !== key);
}

function sentenceReferencesForeignCurrentCompany(
  sentence: string,
  slotCompany: string,
  allCompanies: string[],
): boolean {
  for (const other of otherCurrentCompanies(slotCompany, allCompanies)) {
    if (textReferencesCompany(sentence, other)) return true;
  }
  return false;
}

function sentenceIsOtherCompanySaaSLeak(
  sentence: string,
  slotCompany: string,
): boolean {
  if (textReferencesCompany(sentence, slotCompany)) return false;
  if (!OTHER_COMPANY_NAME_IN_SENTENCE.test(sentence)) return false;
  if (!EXPLICIT_OWN_B2B_SOFTWARE.test(sentence) && !/\bplatform\b/i.test(sentence)) {
    return false;
  }
  return true;
}

export function sentenceHasExplicitOwnProductEvidence(sentence: string): boolean {
  const s = normalizeBlob(sentence);
  if (!s) return false;
  if (IT_SERVICES_MARKERS.test(s) && !EXPLICIT_OWN_B2B_SOFTWARE.test(s)) return false;
  if (BUILD_FOR_OTHERS.test(s) && !/\bbuilt\s+[A-Z]/i.test(s)) return false;
  return (
    EXPLICIT_OWN_B2B_SOFTWARE.test(s) ||
    OWN_PRODUCT_IS_A.test(s) ||
    OWN_PRODUCT_PLATFORM_FOR.test(s) ||
    NAMED_COMPANY_COMMA_PRODUCT.test(s) ||
    BUILT_COMPANY_PRODUCT.test(s) ||
    (/\bplatform\b/i.test(s) && USED_BY_BUSINESS.test(s))
  );
}

function sentenceHasB2bEvidence(sentence: string): boolean {
  const s = normalizeBlob(sentence).toLowerCase();
  return (
    USED_BY_BUSINESS.test(s) ||
    /\b(b2b|business customers|enterprise|teams|companies|saas|software product|for business|sales teams|helps firms|healthcare)\b/.test(
      s,
    )
  );
}

export interface CompanyEvidenceBuckets {
  scopedText: string;
  ownProductEvidence: string[];
  b2bEvidence: string[];
  otherCompanyEvidenceIgnored: string[];
}

export function classifyCompanyEvidence(
  slot: RoleCompanySlot,
  prospect: ProspectSnippet,
  allSlots: RoleCompanySlot[],
): CompanyEvidenceBuckets {
  const allCompanies = collectCurrentCompanyNames(prospect);
  const ownProductEvidence: string[] = [];
  const b2bEvidence: string[] = [];
  const otherCompanyEvidenceIgnored: string[] = [];
  const scopedParts: string[] = [];

  if (slot.title) scopedParts.push(slot.title);
  if (slot.description) scopedParts.push(slot.description);

  const ingestField = (raw: string | null | undefined) => {
    if (!raw?.trim()) return;
    for (const sentence of splitSentences(raw)) {
      if (sentenceIsOtherCompanySaaSLeak(sentence, slot.company)) {
        otherCompanyEvidenceIgnored.push(sentence);
        continue;
      }
      if (sentenceReferencesForeignCurrentCompany(sentence, slot.company, allCompanies)) {
        otherCompanyEvidenceIgnored.push(sentence);
        continue;
      }

      const mentionsSlot = textReferencesCompany(sentence, slot.company);
      const orphanProduct =
        allSlots.length === 1 &&
        sentenceHasExplicitOwnProductEvidence(sentence) &&
        !OTHER_COMPANY_NAME_IN_SENTENCE.test(sentence);
      const orphanItServices =
        allSlots.length === 1 &&
        IT_SERVICES_MARKERS.test(sentence) &&
        !sentenceHasExplicitOwnProductEvidence(sentence);

      if (!mentionsSlot && !orphanProduct && !orphanItServices) {
        if (OTHER_COMPANY_NAME_IN_SENTENCE.test(sentence)) {
          otherCompanyEvidenceIgnored.push(sentence);
        }
        continue;
      }

      scopedParts.push(sentence);
      if (sentenceHasExplicitOwnProductEvidence(sentence)) {
        ownProductEvidence.push(sentence);
      }
      if (sentenceHasB2bEvidence(sentence)) {
        b2bEvidence.push(sentence);
      }
    }
  };

  ingestField(prospect.headline);
  ingestField(prospect.about);
  ingestField(prospect.companyDescription);
  ingestField(prospect.specialties);

  if (prospect.latestExperience?.company?.trim()) {
    const le = prospect.latestExperience;
    if (textReferencesCompany(le.company ?? '', slot.company) || allSlots.length === 1) {
      scopedParts.push([le.title, le.company, le.description].filter(Boolean).join(' '));
    }
  }

  return {
    scopedText: normalizeBlob(scopedParts.join(' ')),
    ownProductEvidence,
    b2bEvidence,
    otherCompanyEvidenceIgnored,
  };
}

export function companyScopedProfileText(
  slot: RoleCompanySlot,
  prospect: ProspectSnippet,
  allSlots: RoleCompanySlot[],
): string {
  return classifyCompanyEvidence(slot, prospect, allSlots).scopedText;
}

export function detectProductTypeForText(text: string): SoftwareProductType {
  const blob = normalizeBlob(text);
  if (!blob) return 'none';

  if (NON_SOFTWARE_VENTURE.test(blob) && !sentenceHasExplicitOwnProductEvidence(blob)) {
    return 'non_software_company';
  }

  if (
    IT_SERVICES_MARKERS.test(blob) &&
    !sentenceHasExplicitOwnProductEvidence(blob)
  ) {
    return 'it_services';
  }
  if (BUILD_FOR_OTHERS.test(blob) && !BUILT_COMPANY_PRODUCT.test(blob)) {
    return 'it_services';
  }

  if (GENERIC_NETWORK_PLATFORM.test(blob) && !EXPLICIT_OWN_B2B_SOFTWARE.test(blob)) {
    return 'network_or_media_platform';
  }

  if (sentenceHasExplicitOwnProductEvidence(blob)) {
    return 'own_software_product';
  }

  if (/\bplatform\b/i.test(blob)) {
    return 'ambiguous_platform';
  }

  return 'none';
}

export function extractBestProductEvidence(text: string): string | null {
  for (const sentence of splitSentences(text)) {
    if (sentenceHasExplicitOwnProductEvidence(sentence)) {
      return sentence.length <= 220 ? sentence : `${sentence.slice(0, 217)}…`;
    }
  }
  if (sentenceHasExplicitOwnProductEvidence(text)) {
    const t = normalizeBlob(text);
    return t.length <= 220 ? t : `${t.slice(0, 217)}…`;
  }
  return null;
}

export function evaluateB2BSoftwareProductCandidates(
  prospect: ProspectSnippet,
  icp: string,
  mustHave?: string,
): SoftwareProductCandidate[] {
  if (!icpRequiresOwnB2BSoftwareProduct(icp, mustHave)) {
    return [];
  }

  const slots = collectCurrentRoleCompanySlots(prospect);
  const candidates: SoftwareProductCandidate[] = [];

  for (const slot of slots) {
    const buckets = classifyCompanyEvidence(slot, prospect, slots);
    const scoped = buckets.scopedText;
    const role = slot.title ?? prospect.title ?? '';
    const isFounderOwner = hasCompanyLeadershipTitle(
      [role, scoped].filter(Boolean).join(' '),
    );
    const productType = detectProductTypeForText(
      buckets.ownProductEvidence.join(' ') || scoped,
    );
    const productEvidence =
      buckets.ownProductEvidence[0] ?? extractBestProductEvidence(scoped);
    const b2bEvidenceFlag =
      buckets.b2bEvidence.length > 0 || sentenceHasB2bEvidence(scoped);
    const isOwnProduct =
      buckets.ownProductEvidence.length > 0 ||
      productType === 'own_software_product';

    let finalCandidateDecision: SoftwareProductCandidate['finalCandidateDecision'] =
      'not_evaluated';
    let qualifies = false;

    if (!isFounderOwner) {
      finalCandidateDecision = 'rejected';
    } else if (productType === 'non_software_company' || productType === 'it_services') {
      finalCandidateDecision = 'rejected';
    } else if (
      productType === 'network_or_media_platform' ||
      productType === 'ambiguous_platform'
    ) {
      finalCandidateDecision = 'needs_more_context';
    } else if (isOwnProduct && b2bEvidenceFlag && productEvidence) {
      qualifies = true;
      finalCandidateDecision = 'qualified';
    } else if (isOwnProduct && productEvidence) {
      qualifies = b2bEvidenceFlag;
      finalCandidateDecision = b2bEvidenceFlag ? 'qualified' : 'maybe';
    } else {
      finalCandidateDecision = 'needs_more_context';
    }

    candidates.push({
      company: slot.company,
      role,
      isCurrent: true,
      isFounderOwner,
      ownProductEvidence: buckets.ownProductEvidence,
      b2bEvidence: buckets.b2bEvidence,
      otherCompanyEvidenceIgnored: buckets.otherCompanyEvidenceIgnored,
      productEvidence,
      productType,
      b2bEvidenceFlag,
      isOwnProduct,
      qualifies,
      finalCandidateDecision,
    });
  }

  return candidates;
}

export function findSoftwareProductQualifyingCandidate(
  prospect: ProspectSnippet,
  icp: string,
  mustHave?: string,
): SoftwareProductCandidate | null {
  const candidates = evaluateB2BSoftwareProductCandidates(prospect, icp, mustHave);
  return candidates.find((c) => c.qualifies) ?? null;
}

export function logSoftwareProductCandidates(
  candidates: SoftwareProductCandidate[],
): void {
  if (candidates.length === 0) return;
  for (const c of candidates) {
    console.log(`${LOG_PREFIX} Candidate company: ${c.company}`);
    console.log(`${LOG_PREFIX} Candidate role: ${c.role}`);
    console.log(
      `${LOG_PREFIX} Current founder/owner: ${c.isFounderOwner ? 'yes' : 'no'}`,
    );
    console.log(
      `${LOG_PREFIX} Own software product: ${c.isOwnProduct ? 'yes' : 'no'}`,
    );
    console.log(`${LOG_PREFIX} B2B evidence: ${c.b2bEvidenceFlag ? 'yes' : 'no'}`);
    console.log(
      `${LOG_PREFIX} Evidence snippets: ${JSON.stringify(c.ownProductEvidence)}`,
    );
    console.log(
      `${LOG_PREFIX} Other-company evidence ignored: ${JSON.stringify(c.otherCompanyEvidenceIgnored)}`,
    );
    console.log(`${LOG_PREFIX} Decision: ${c.finalCandidateDecision}`);
  }
}
