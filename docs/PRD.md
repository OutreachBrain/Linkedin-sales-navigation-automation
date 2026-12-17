# Product Requirements Document

## AI Prospect Qualifier Chrome Extension

**Version:** V1 — Personal MVP  
**Date:** October 2026  
**Primary user:** Internal/personal use  
**Primary objective:** Rapidly create high-quality outbound prospect lists from prospect searches using AI-assisted qualification.

---

# 1. Product Summary

The AI Prospect Qualifier is a lightweight Chrome extension that helps a user evaluate large numbers of potential prospects against a natural-language Ideal Customer Profile (ICP).

The user:

1. Defines what a good prospect looks like.
2. Opens a prospect search.
3. Starts the extension.
4. The extension evaluates prospects against the ICP.
5. Clearly irrelevant prospects are rejected.
6. Promising prospects can be inspected in greater detail.
7. Qualified prospects are stored.
8. If too many prospects fail qualification, the extension pauses and recommends changing the search filters.
9. Qualified prospects can be exported as CSV for outbound use.

The product is designed around one fundamental idea:

> **Do not build a huge prospect list and clean it afterward. Validate prospect quality while the list is being built.**

---

# 2. Problem

Prospect searches often return large numbers of people who technically match search filters but are poor actual sales prospects.

For example, a search intended to find:

> Founders of US recruitment agencies with 2–50 employees

may also surface:

- internal recruiters
- recruitment employees
- freelance recruiters
- career coaches
- executive-search consultants
- unrelated founders
- companies outside the desired segment

Manually opening hundreds of profiles and judging each person is slow.

Exporting everyone creates a second problem: the user then has to manually clean the list.

The desired workflow is:

**Search → AI qualification → qualified list**

rather than:

**Search → huge list → manual cleanup → qualified list**

---

# 3. Product Goal

The extension should allow the user to turn a reasonably targeted prospect search into a **high-confidence outbound list with minimal manual work**.

Success means the user can define an ICP in natural language, allow the extension to evaluate prospects, and export a clean list containing primarily people they would genuinely want to contact.

---

# 4. Non-Goals

V1 is intentionally not a complete outbound platform.

It will NOT include:

- automated LinkedIn connection requests
- automated LinkedIn messaging
- follow-up sequences
- meeting booking
- CRM functionality
- employee management
- lead distribution
- OutreachBrain integration
- multiple users
- billing
- account authentication unless technically necessary
- complex analytics dashboards
- company enrichment through multiple external databases
- campaign automation
- lead scoring based on previous conversion history

Those may be considered later.

The V1 objective is simply:

> **Find → Judge → Save → Export**

---

# 5. Target User

Initially there is only one target user:

### Founder / outbound salesperson

Someone who:

- uses prospect databases/search tools
- knows approximately what their ideal customer looks like
- needs hundreds of targeted prospects
- does not want to manually inspect every person
- values prospect quality more than raw list size

Example:

A software agency owner wants:

> Owners and founders of US recruitment agencies with approximately 2–50 employees who appear capable of purchasing software development, automation, websites, or SaaS services.

---

# 6. Primary User Journey

## Step 1 — User creates a prospect search

The user manually configures their search filters.

Example:

**Keyword:** recruitment

**Titles:**
- Founder
- CEO
- Owner
- Managing Director

**Geography:** United States

**Company size:** 2–50

The extension does not need to build the initial search itself in V1.

---

# 7. Define Qualification Context

The user opens the Chrome extension.

The first screen asks:

### What type of prospect are you looking for?

Large textarea.

Example:

> I am looking for founders, owners or CEOs of recruitment and staffing agencies in the United States. The company should actively provide recruitment, staffing, talent placement, executive hiring or related B2B recruitment services. Prefer established agencies with multiple employees. Exclude internal recruiters, employees of recruitment companies, career coaches, HR consultants, independent recruiters and job seekers.

Optional fields:

### Target number of qualified prospects

Example:

`500`

### Minimum qualification score

Default:

`70 / 100`

### Additional must-have criteria

Optional.

### Exclusions

Optional.

Example:

> Career coaches, freelancers, internal recruiters, solo consultants.

---

# 8. Calibration Mode

Before running at scale, the extension evaluates an initial sample.

Default sample:

**20 prospects**

The extension determines whether each prospect is:

- Qualified
- Maybe
- Rejected

and assigns a score.

Example:

| Prospect | Score | Result | Reason |
|---|---:|---|---|
| Sarah Smith | 94 | Qualified | Founder of 18-person staffing agency |
| David Lee | 88 | Qualified | CEO of recruitment company |
| John Morris | 19 | Rejected | Internal recruiter |
| Amy Jones | 43 | Rejected | Independent career coach |
| Kevin Patel | 63 | Maybe | Recruitment consultant; ownership unclear |

The user can review the sample before allowing the extension to continue.

---

# 9. User Feedback During Calibration

The user should be able to override the AI.

For every sample result:

**✓ Correct**

or

**Change decision**

Example:

AI:

> Kevin Adams  
> Qualified — 82

User changes:

> Rejected

Optional prompt:

### Why?

User:

> Executive search firms are not relevant.

The qualification context is updated:

> Exclude executive-search-only companies.

No model fine-tuning is required.

The updated rule is simply added to the session's AI qualification context.

---

# 10. Qualification Architecture

Qualification should occur in multiple stages to minimize unnecessary AI calls and profile inspection.

## Stage 1 — Search Result Inspection

Use information immediately visible in the prospect result.

Possible fields:

- name
- headline
- current title
- current company
- geography
- profile URL
- other visible metadata

The system asks:

> Can this prospect confidently be accepted or rejected using currently available information?

Example:

**Senior Talent Acquisition Manager @ Microsoft**

ICP requires recruitment agency owners.

Result:

**Reject**

No additional profile inspection required.

---

# 11. Stage 2 — Detailed Inspection

If the prospect appears potentially relevant but available information is insufficient:

> Open / inspect additional prospect information.

Possible additional information:

- About section
- current roles
- current company
- current employment description
- company description
- company headcount if available
- industry
- relevant profile information

The AI receives only the information necessary to make the qualification decision.

---

# 12. AI Qualification Output

AI responses must use structured JSON.

Example:

```json
{
  "decision": "qualified",
  "score": 91,
  "confidence": 0.94,
  "category": "A",
  "reason": "Founder of a 14-person recruitment agency serving B2B clients.",
  "rejection_reason": null
}
```

Possible decisions:

```text
qualified
maybe
rejected
```

---

# 13. Prospect Classes

Prospects should be divided into four groups.

### A — Excellent Fit

Score:

**85–100**

Highly aligned with ICP.

Prioritize these prospects.

---

### B — Good Fit

Score:

**70–84**

Meets major ICP requirements.

Suitable for outreach.

---

### C — Maybe

Score:

**50–69**

Potential fit, but information is insufficient or some criteria are weak.

Do not include in primary export by default.

---

### Reject

Score:

**0–49**

Does not sufficiently match the ICP.

---

# 14. Qualified Prospect Storage

For every qualified prospect store:

### Required

- Name
- Profile URL
- Headline
- Current title
- Current company
- Location
- Qualification score
- Qualification category
- Qualification reason
- Date added

### Optional where available

- Company size
- Company industry
- Company website
- Company description
- Search/campaign name

---

# 15. Deduplication

Primary deduplication key:

**Profile URL**

Before storing a prospect:

```text
Does profile URL already exist?
```

If yes:

> Skip prospect.

The system should never duplicate the same prospect within the saved dataset.

---

# 16. Search Quality Detection

One of the most important product features is identifying bad prospect searches early.

After the initial sample, calculate:

### Qualification Yield

```text
Qualified prospects
--------------------- × 100
Prospects evaluated
```

Example:

```text
20 evaluated
14 qualified

Yield = 70%
```

---

# 17. Initial Search Quality Rules

Suggested V1 defaults:

### Good search

**≥ 50% qualified**

Action:

> Continue automatically.

---

### Medium search

**30–49% qualified**

Action:

Show warning:

> Your search contains a significant number of low-fit prospects.

Allow:

**Continue**

or

**Change filters**

---

### Poor search

**< 30% qualified**

Action:

Automatically pause.

Display:

> Your current search appears poorly targeted.

Example:

```text
20 checked

4 qualified
16 rejected

Match rate: 20%
```

---

# 18. Rejection Analysis

The AI should categorize rejection reasons.

Example:

```text
16 rejected

8 — employee, not company owner
4 — freelancer / independent consultant
2 — wrong industry
1 — wrong geography
1 — company too large
```

The extension then produces a concise diagnosis.

Example:

> Most rejected prospects are recruitment employees rather than agency owners.

---

# 19. Filter Recommendations

When search quality is poor, GPT should recommend possible search changes based on rejection patterns.

Example:

### Suggested changes

**Titles**

Add:

- Founder
- Co-Founder
- CEO
- Owner
- Managing Director

Consider excluding:

- Recruiter
- Talent Acquisition
- Career Coach

**Company headcount**

Try:

> 2–50

**Industry**

Try:

> Staffing & Recruiting

The extension does NOT automatically modify search filters in V1.

The user changes filters manually.

---

# 20. Continuous Quality Monitoring

Search quality must continue to be monitored after the initial sample.

Example:

```text
Batch 1     72%
Batch 2     69%
Batch 3     63%
Batch 4     57%
Batch 5     24%
```

The extension should recognize that quality has deteriorated.

---

# 21. Rolling Batch Logic

Recommended V1 batch size:

**20–25 prospects**

After each batch calculate:

- batch qualification rate
- overall qualification rate
- most common rejection reason

Avoid stopping because of one anomalous batch.

Suggested rule:

Pause when:

**Two consecutive batches fall below 30% qualification**

or when:

**Qualification quality drops dramatically compared with previous batches.**

Example:

```text
Previous average: 68%
Last two batches: 27%, 21%
```

Action:

> Pause prospect collection.

---

# 22. Progress Interface

The extension should display a compact progress panel.

Example:

```text
PROSPECT QUALIFIER

Campaign
US Recruitment Agencies

Target
500 prospects

Checked                  143
Qualified                 91
Rejected                  52

Yield                   63.6%

A Prospects               49
B Prospects               42
Maybe                     11

[ Pause ]

[ Export CSV ]
```

---

# 23. Poor Search State

If the system detects poor quality:

```text
⚠ LOW QUALITY SEARCH

Last 20 prospects

Qualified          4
Rejected          16

Match rate       20%

Primary issue:

11 prospects were employees,
not business owners.

Suggested action:

Add Founder / CEO / Owner
filters to your search.

[ Change Filters ]

[ Continue Anyway ]
```

---

# 24. User Controls

V1 should include:

### Start

Begins qualification.

### Pause

Immediately stops processing new prospects.

### Resume

Continues the current session.

### Stop

Ends the session.

### Continue Anyway

Overrides a quality warning.

### Export CSV

Exports saved qualified prospects.

### Clear Session

Starts a new prospecting task.

---

# 25. CSV Export

Default filename:

```text
{campaign-name}-{date}.csv
```

Example:

```text
us-recruitment-agencies-2026-10-05.csv
```

Columns:

```text
Name
Profile URL
Headline
Title
Company
Location
Company Size
Industry
Qualification Score
Qualification Category
Qualification Reason
Date Added
```

CSV is preferred over XLSX for V1 because it is simpler to generate and works with:

- Excel
- Google Sheets
- Airtable
- CRMs
- OutreachBrain imports

---

# 26. Session Management

A qualification session should contain:

```text
Session ID
Campaign name
ICP prompt
Must-have criteria
Exclusion criteria
Minimum score
Target prospect count
Started at
Status
Checked count
Qualified count
Rejected count
Maybe count
Current qualification yield
```

Session state should survive closing and reopening the extension whenever practical.

---

# 27. Prospect Data Model

Example:

```json
{
  "id": "prospect_uuid",
  "session_id": "session_uuid",
  "name": "Sarah Jones",
  "profile_url": "...",
  "headline": "Founder at Apex Staffing",
  "title": "Founder",
  "company": "Apex Staffing",
  "location": "Austin, Texas",
  "company_size": "11-50",
  "industry": "Staffing & Recruiting",

  "qualification": {
    "decision": "qualified",
    "score": 92,
    "confidence": 0.96,
    "category": "A",
    "reason": "Founder of an established B2B staffing company."
  },

  "created_at": "..."
}
```

---

# 28. AI System Behavior

The AI should act as a strict prospect qualification analyst.

It should NOT try to maximize the number of accepted prospects.

Its goal should be:

> Preserve list quality.

The model should reject prospects that clearly fail ICP requirements.

When evidence is insufficient, it should use:

> Maybe

rather than inventing information.

---

# 29. AI Prompt Structure

Every qualification request should contain:

### ICP

What the user wants.

### Exclusions

What the user explicitly does not want.

### Calibration rules

Rules learned from user corrections.

### Prospect information

Only currently available information.

### Output schema

Strict structured response.

---

# 30. Example AI Instruction

```text
You are qualifying B2B sales prospects.

ICP:

Founder, owner or CEO of a recruitment or staffing
agency in the United States.

Prefer established companies with multiple employees.

Exclude:

- employees
- internal recruiters
- independent recruiters
- career coaches
- job seekers
- HR consultants

Judge only from the supplied evidence.

Do not assume missing facts.

Return:
decision
score
confidence
category
reason
rejection_reason
```

---

# 31. AI Cost Optimization

AI usage should follow a funnel.

### First

Use deterministic rules where possible.

Example:

```text
Title = Student
→ Reject
```

### Second

Use a low-cost AI model for normal classification.

### Third

Only send ambiguous prospects for deeper analysis if required.

This architecture prevents expensive models from processing every prospect unnecessarily.

---

# 32. Backend Architecture

Recommended architecture:

```text
Chrome Extension
        ↓
Backend API
        ↓
Qualification Engine
        ↓
OpenAI API
        ↓
Structured Output
        ↓
Database / Session Storage
        ↓
Chrome Extension
```

Do not place the OpenAI API secret directly inside the Chrome extension.

The backend should own:

- API key
- prompt templates
- model selection
- retries
- rate limiting
- AI spending limits
- qualification logic

---

# 33. Suggested Technical Stack

Because this is a personal MVP, development speed matters more than infrastructure sophistication.

### Chrome extension

- Manifest V3
- TypeScript
- React
- Tailwind CSS

### Backend

Existing preferred stack can be used.

Possible:

- Node.js
- Express / Next.js API routes

### Database

For V1:

- SQLite
- MongoDB
- PostgreSQL

or potentially local/session storage where appropriate.

### AI

OpenAI API with structured outputs.

---

# 34. Extension Components

Suggested structure:

```text
/background
  service-worker.ts

/content
  prospect-page.ts
  search-results.ts

/popup
  App.tsx

/services
  api.ts
  parser.ts

/utils
  storage.ts
  dedupe.ts
```

---

# 35. Reliability Requirements

The extension should:

- never duplicate prospects
- gracefully handle missing fields
- preserve progress after temporary errors
- pause if repeated extraction failures occur
- allow manual stopping at any time
- avoid losing already-qualified prospects
- provide clear error messages
- retry temporary AI/network failures
- not classify prospects when required information cannot be obtained

---

# 36. Rate Controls

V1 should deliberately operate conservatively rather than maximizing throughput.

The user should be able to pause at any point.

Do not design V1 around bypassing platform limits, CAPTCHAs, security systems, or anti-automation protections.

---

# 37. Platform Risk

There is an important external constraint.

LinkedIn currently states that it does not permit third-party browser extensions, bots, crawlers or other software used to scrape profiles, copy LinkedIn data, modify the service, or automate LinkedIn activity. Its User Agreement specifically mentions browser plugins/add-ons used for scraping, and LinkedIn warns that violating accounts can be restricted.

Therefore this implementation carries platform/account risk if it automatically traverses and extracts LinkedIn profile data.

V1 should not attempt to:

- circumvent access controls
- bypass search/profile limits
- defeat CAPTCHAs
- conceal automation from LinkedIn
- bypass account restrictions

The qualification engine itself should remain data-source independent so it could later operate against authorized exports, CRM data, uploaded prospect lists, approved APIs, or other permitted sources.

---

# 38. Success Metrics

The main KPI is NOT:

> Profiles processed.

The primary KPI is:

### Qualified Prospects Produced

Additional metrics:

### Qualification yield

```text
Qualified / Evaluated
```

### Human agreement rate

Percentage of AI decisions the user believes are correct during calibration.

Target:

**≥ 85%**

### False-positive rate

Percentage of qualified prospects the user later considers irrelevant.

Target:

**< 10–15%**

### List-building efficiency

How many manually reviewed prospects were avoided.

### Time per 100 qualified prospects

Primary productivity metric.

---

# 39. Validation Plan

The extension should initially be tested against real prospecting campaigns.

Example campaigns:

### Campaign 1

Recruitment agency founders

### Campaign 2

Marketing agency founders

### Campaign 3

B2B SaaS founders

For each campaign:

1. Manually identify 20–30 good/bad prospects.
2. Give the extension the ICP.
3. Run calibration.
4. Compare AI decisions with human decisions.
5. Adjust prompt.
6. Process a larger batch.
7. Review resulting CSV.
8. Measure false positives.

---

# 40. V1 Launch Criteria

V1 is successful when the user can:

1. Define an ICP.
2. Start a qualification session.
3. Evaluate an initial sample.
4. See qualified/rejected prospects.
5. Correct AI decisions.
6. Automatically continue qualification.
7. Detect poor-quality searches.
8. Pause when search quality deteriorates.
9. Store qualified prospects without duplicates.
10. Export those prospects to CSV.

Nothing else is required for initial validation.

---

# 41. Build Priority

## P0 — Required

- Chrome extension shell
- ICP/context input
- qualification API
- structured AI output
- prospect extraction
- qualified/rejected decision
- score
- reason
- session counter
- deduplication
- CSV export
- pause/resume
- initial 20-prospect sample
- poor-search detection

---

## P1 — Strongly Useful

- calibration corrections
- rejection categories
- filter suggestions
- A/B/C scoring
- rolling quality detection
- persistent sessions
- campaign names

---

## P2 — Later

- multiple saved ICPs
- historical campaigns
- analytics
- company enrichment
- automatic filter generation
- CRM integrations
- OutreachBrain integration
- collaborative/team features

---

# 42. Recommended V1 User Experience

The entire UX should feel like four steps.

## 1. DEFINE

> Who are you looking for?

User writes ICP.

---

## 2. TEST

> Let's check the first 20 prospects.

Extension runs calibration.

---

## 3. BUILD

> Search quality: 68% ✓

Extension continues qualifying prospects.

---

## 4. EXPORT

> 500 qualified prospects ready.

User downloads CSV.

---

# 43. Core Product Principle

The product should optimize for:

> **Qualified prospects per minute**

not:

> Profiles scraped per minute.

If 1,000 profiles are available but only 100 genuinely match the ICP, the system should help identify those 100 rather than celebrating that it processed 1,000 profiles.

---

# 44. Simplest Possible MVP

If development speed is critical, the first usable build can contain only:

### Screen 1

ICP textarea + target count.

### Screen 2

Live status:

```text
Checked       62
Qualified     39
Rejected      23
Yield        62.9%
```

### AI

```text
Qualified / Reject / Maybe
Score
Reason
```

### Logic

Evaluate first 20.

If:

```text
<30% qualified
```

pause and warn.

Otherwise:

continue.

### Output

CSV containing qualified prospects.

That is sufficient to validate the entire product concept.

---

# 45. Final V1 Definition

**AI Prospect Qualifier V1 is a Chrome extension that allows a user to define an ICP in natural language, evaluate prospects against that ICP, identify bad prospect searches early, save only high-quality prospects, and export the resulting list for outbound use.**

The V1 hypothesis is:

> **AI-assisted real-time qualification can create better outbound lists faster than manually inspecting profiles or exporting large lists and cleaning them afterward.**