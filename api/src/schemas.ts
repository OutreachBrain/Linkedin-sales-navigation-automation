import { z } from 'zod';

export const searchCardCurrentRoleSchema = z.object({
  title: z.string().optional(),
  company: z.string().optional(),
  raw: z.string(),
  isPrimary: z.boolean().optional(),
});

export const experienceEntrySchema = z.object({
  title: z.string().nullable(),
  company: z.string().nullable(),
  startDate: z.string().nullable(),
  endDate: z.string().nullable(),
  isCurrent: z.boolean(),
  location: z.string().nullable(),
  description: z.string().nullable(),
});

export const latestExperienceSchema = z.object({
  title: z.string().nullable(),
  company: z.string().nullable(),
  date: z.string().nullable(),
  description: z.string().nullable(),
});

export type LatestExperience = z.infer<typeof latestExperienceSchema>;

export const searchContextSchema = z.object({
  geography: z.string().nullable().optional(),
  companyHeadcount: z.string().nullable().optional(),
  industry: z.string().nullable().optional(),
  titleFilters: z.array(z.string()).optional(),
  rawFilterLabels: z.array(z.string()).optional(),
});

export const prospectSnippetSchema = z.object({
  name: z.string(),
  headline: z.string().optional(),
  title: z.string().optional(),
  company: z.string().optional(),
  location: z.string().optional(),
  profileUrl: z.string(),
  companySize: z.string().optional(),
  industry: z.string().optional(),
  about: z.string().optional(),
  companyDescription: z.string().optional(),
  experience: z.string().optional(),
  specialties: z.string().optional(),
  searchCardCurrentRoles: z.array(searchCardCurrentRoleSchema).optional(),
  experienceEntries: z.array(experienceEntrySchema).optional(),
  latestExperience: latestExperienceSchema.optional(),
});

export const qualifyStageSchema = z.enum([
  'search_card',
  'profile_enriched',
  'company_enriched',
  'full_profile',
]);

export const qualifyRequestSchema = z.object({
  stage: qualifyStageSchema,
  campaignName: z.string().optional(),
  icp: z.string().min(1),
  mustHave: z.string().optional(),
  exclusions: z.string().optional(),
  minScore: z.number().min(0).max(100).optional(),
  calibrationRules: z.array(z.string()).optional(),
  prospect: prospectSnippetSchema,
  searchContext: searchContextSchema.optional(),
});

export const evidenceStateSchema = z.union([
  z.literal(true),
  z.literal(false),
  z.null(),
]);

export const qualificationEvidenceSchema = z.object({
  decisionMaker: evidenceStateSchema,
  industryFit: evidenceStateSchema,
  geographyFit: evidenceStateSchema,
  companySizeFit: evidenceStateSchema,
});

export const qualificationDecisionSchema = z.enum([
  'qualified',
  'rejected',
  'needs_more_context',
  'needs_enrichment',
  'needs_company_enrichment',
  'maybe',
]);

function coerceCategoryInput(value: unknown): unknown {
  if (value == null) return null;
  if (typeof value === 'string') {
    const t = value.trim();
    if (t === '' || t.toLowerCase() === 'null' || t.toLowerCase() === 'none') {
      return null;
    }
  }
  return value;
}

export const qualificationCategorySchema = z.preprocess(
  coerceCategoryInput,
  z.enum(['A', 'B', 'C']).nullable(),
);

export const qualificationResultSchema = z.object({
  decision: qualificationDecisionSchema,
  score: z.number().min(0).max(100).nullable(),
  confidence: z.number().min(0).max(1),
  category: qualificationCategorySchema,
  evidence: qualificationEvidenceSchema,
  missingInformation: z.array(z.string()),
  reason: z.string(),
  rejectionReason: z.string().nullable(),
  qualifyingCompany: z.string().nullable().optional(),
  qualifyingRole: z.string().nullable().optional(),
  serviceEvidence: z.string().nullable().optional(),
  serviceEvidenceSource: z
    .enum([
      'headline',
      'about',
      'experience_description',
      'company_description',
    ])
    .nullable()
    .optional(),
  softwareProductCandidates: z
    .array(
      z.object({
        company: z.string(),
        role: z.string(),
        isCurrent: z.boolean(),
        isFounderOwner: z.boolean(),
        ownProductEvidence: z.array(z.string()).optional(),
        b2bEvidence: z.union([z.array(z.string()), z.boolean()]).optional(),
        otherCompanyEvidenceIgnored: z.array(z.string()).optional(),
        productEvidence: z.string().nullable(),
        productType: z.string(),
        b2bEvidenceFlag: z.boolean().optional(),
        isOwnProduct: z.boolean(),
        qualifies: z.boolean(),
        finalCandidateDecision: z.string(),
      }),
    )
    .optional(),
});

export type QualifyRequest = z.infer<typeof qualifyRequestSchema>;
export type QualificationResult = z.infer<typeof qualificationResultSchema>;
export type ProspectSnippet = z.infer<typeof prospectSnippetSchema>;
export type QualifyStage = z.infer<typeof qualifyStageSchema>;

export const analyzeRejectionsRequestSchema = z.object({
  icp: z.string().min(1),
  rejections: z.array(
    z.object({
      rejectionReason: z.string().nullable(),
      reason: z.string().optional(),
    }),
  ),
});

export const analyzeRejectionsResponseSchema = z.object({
  categories: z.array(
    z.object({
      label: z.string(),
      count: z.number(),
    }),
  ),
  diagnosis: z.string(),
  filterSuggestions: z.object({
    titles: z.object({
      add: z.array(z.string()),
      exclude: z.array(z.string()),
    }),
    headcount: z.string().optional(),
    industry: z.string().optional(),
  }),
});

export type AnalyzeRejectionsResponse = z.infer<
  typeof analyzeRejectionsResponseSchema
>;

export const QUALIFICATION_JSON_SCHEMA = {
  type: 'object',
  properties: {
    decision: {
      type: 'string',
      enum: [
        'qualified',
        'rejected',
        'needs_more_context',
        'needs_enrichment',
        'needs_company_enrichment',
        'maybe',
      ],
    },
    score: { type: ['number', 'null'] },
    confidence: { type: 'number' },
    category: {
      type: ['string', 'null'],
      enum: ['A', 'B', 'C', null],
    },
    evidence: {
      type: 'object',
      properties: {
        decisionMaker: { type: ['boolean', 'null'] },
        industryFit: { type: ['boolean', 'null'] },
        geographyFit: { type: ['boolean', 'null'] },
        companySizeFit: { type: ['boolean', 'null'] },
      },
      required: [
        'decisionMaker',
        'industryFit',
        'geographyFit',
        'companySizeFit',
      ],
      additionalProperties: false,
    },
    missingInformation: { type: 'array', items: { type: 'string' } },
    reason: { type: 'string' },
    rejectionReason: { type: ['string', 'null'] },
    qualifyingCompany: { type: ['string', 'null'] },
    qualifyingRole: { type: ['string', 'null'] },
    serviceEvidence: { type: ['string', 'null'] },
    serviceEvidenceSource: {
      type: ['string', 'null'],
      enum: [
        'headline',
        'about',
        'experience_description',
        'company_description',
        null,
      ],
    },
  },
  required: [
    'decision',
    'score',
    'confidence',
    'category',
    'evidence',
    'missingInformation',
    'reason',
    'rejectionReason',
    'qualifyingCompany',
    'qualifyingRole',
    'serviceEvidence',
    'serviceEvidenceSource',
  ],
  additionalProperties: false,
} as const;
