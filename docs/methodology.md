# FoundersReach AI — Engineering & Product Methodology

## 1. Approach

FoundersReach AI addresses a recurring bottleneck for early-career software engineers, full-stack builders, and AI developers in India: identifying relevant startups, finding the right founders, verifying whether contact channels exist, tailoring cold outreach without sounding automated, and tracking follow-ups in one place.

Rather than starting with an open-ended chatbot or scraped contact lists, the product was designed around a structured workflow:
1. **Grounded Candidate Profile**: Extract real text from an uploaded PDF resume (`pdfjs-dist`), extract structured entities deterministically without inventing missing fields, and require manual review before saving.
2. **Source-Traceable Startup Registry**: Curate real Indian startups across Bengaluru, Mumbai, Delhi NCR, Pune, Hyderabad, and Chennai, storing explicit source URLs and leaving unverified contact fields `null`. Curated `sourced` records are protected read-only against unauthorized edits.
3. **Transparent Weighted Matching**: Compute a 0–100 compatibility score using configurable factor weights (40% skills, 25% industry, 15% location, 10% role, 10% stage), surface `missingFieldNotes` whenever missing/neutral inputs occur, and render a human-readable explanation strictly derived from stored attributes.
4. **Zero-Hallucination Cold Email Drafting**: Generate concise outreach emails with an interchangeable AI service layer whose default mode is a grounded deterministic template engine, keeping the entire product functional without paid API keys.
5. **Verified Account Test-Send & Tracking**: Validate recipient syntax and domain MX records on the backend, enforce account email verification (6-digit expiring code) before allowing SMTP Test-Send strictly to the authenticated user's own verified email (`req.user.email`), and track outreach states across Table and Kanban views.

## 2. Data sourcing

The initial database contains **28 real Indian startups** and **43 verified founders** spanning Generative AI, Artificial Intelligence, Developer Tools, SaaS, Fintech, HealthTech, HRTech, and E-commerce.

- **Public Sources Used**: Official company websites, public team/about pages, and the public Y Combinator company directory (`ycombinator.com/companies`).
- **Strict Data Hygiene**:
  - No fictional startups, founder names, or guessed LinkedIn profile handles are generated.
  - Every record tracks `sourceUrls`, `dataOrigin` (`sourced`, `sample`, or `user_added`), and `lastVerifiedAt`.
  - Unavailable fields (`linkedinUrl`, `publicEmail`, `emailSource`) remain explicitly `null` and render as `"Not available"` in the UI.
  - Curated `sourced` and `sample` records are locked against destructive modification by users or demo accounts; authenticated real users can add and manage their own `user_added` records scoped by `createdByUserId`.
- **Extensibility**: Authenticated non-demo users can add startup and founder records directly in the Startup Database manager or bulk-import/export via RFC-4180 CSV (`data/startups.csv`, synchronized 1:1 with all 28 startups and 43 founders, with formula-injection neutralization on export).
- **Compliance**: No automated scraping of LinkedIn or restricted pages is performed.

## 3. Email-finding method

Founder email discovery follows a conservative, compliance-first methodology:
1. **Public Pages & Company Websites**: Check official company websites, `/contact`, `/about`, or `/team` pages, engineering blogs, press kits, and founder-published GitHub or personal website links.
2. **Official Profiles & Directories**: Cross-reference public accelerator directories (such as YC company pages) and official founder announcements. When an email is observed publicly, `emailSource` attributes the exact source URL.
3. **Ethical Discovery & Pattern Discovery Guardrails**: No automated scraping of private directories or guessing of unverified addresses as "verified". Domain email patterns are only considered when public evidence supports the company's official pattern, and even then any unconfirmed address stays explicitly marked rather than assumed valid.
4. **Syntax Validation**: Server-side RFC-oriented validation checks local-part formatting, `@`, domain labels, and TLD syntax before any DNS check.
5. **DNS MX Validation**: Node.js `dns.promises.resolveMx(domain)` checks whether the target domain publishes active Mail Exchanger (MX) records.
6. **Commercial Verification APIs (Optional Extension)**: At larger scale, commercial enrichment/verification APIs can supplement manual curation, subject to catch-all detection and opt-out compliance.
7. **MX Presence vs. Individual Mailbox Existence**: A valid DNS MX record proves only that a company domain is configured to receive email; it does **not** verify that an individual founder's mailbox exists or accepts mail (especially on catch-all domains). Records are labeled honestly as `not_checked`, `invalid_syntax`, `domain_unavailable`, `mx_record_found`, `manually_verified`, or `unknown`.

### Cost Estimation per 1,000 Founders (Estimates & Assumptions)

*Note: All prices below are rough planning estimates based on typical public pricing tiers and should be verified directly with vendors before purchasing.*

| Approach | Estimated Cost / 1,000 Founders | Key Assumptions | Trade-offs |
| :--- | :--- | :--- | :--- |
| **Low-Cost Public Source + Built-in DNS MX Check** | **$0 – $25** (tooling/hosting only; ~$0 software cost if self-researched, or ~$15–$25 for lightweight manual research tooling) | ~3–5 minutes per startup via official websites, press kits, and built-in Node.js `resolveMx`; no paid enrichment APIs. | Highest accuracy and compliance; lower throughput (manual curation). |
| **Semi-Automated Enrichment + Commercial Verification** | **~$49 – $149** (estimated) | Assumes entry SaaS enrichment tier (~$49–$99/mo for ~1,000 credits) plus bulk SMTP verification checks (~$10–$50/1,000 checks). | Faster discovery; catch-all domains still show risk; requires strict opt-out/compliance review. |

## 4. Matching and personalisation

### Weighted Matching Formula

Each startup-founder pair is scored from `0` to `100` against the candidate's saved profile and preferences using configurable backend weights:
- **Technical Skills Compatibility (40%)**: Case-insensitive exact and normalized overlap between candidate skills (languages, frameworks, databases, project tech) and startup technologies.
- **Industry Match (25%)**: Alignment between candidate `preferredIndustries` / `careerInterests` and the startup's primary industry.
- **Location & Work Mode Match (15%)**: Evaluates `workMode` (`Remote`, `Hybrid`, `Onsite`, `Any`) alongside `preferredLocations` (`Bengaluru`, `Delhi NCR`, `Mumbai`, `Hyderabad`, `Chennai`, `Pune`, or `Remote`):
  - `Remote`: `100%` when startup offers remote/distributed work or candidate targets remote, `85%` when the city also matches, and `65%` otherwise (since remote preference still values flexible Indian startups without claiming a hard city mismatch).
  - `Hybrid`: `100%` on city/remote match, `55%` when candidate prefers different Indian cities, `35%` when non-Indian city mismatch.
  - `Onsite`: `100%` on exact city match, `15%` when candidate specifies different cities.
  - `Any`: `100%` on city match or `65%` when location differs slightly, `25%` if neither aligns cleanly, or `50%` neutral when `preferredLocations` is blank.
- **Role Compatibility (10%)**: Overlap between candidate `preferredRoles` and the startup's `hiringRoles`.
- **Startup Stage Preference (10%)**: Alignment with target stages (`Pre-Seed`, `Seed`, `Series A`, `Series B`, etc.).

Weights are configurable via environment variables (`MATCH_WEIGHT_*`) and normalized automatically so they always sum to 100%.

### Missing Data Transparency & Hallucination Prevention

- **Neutral Fallback Explanation (`missingFieldNotes`)**: Whenever a candidate profile omits skills, preferred industries, preferred locations, preferred roles, or target stages (or when a startup lists empty fields), the matching engine returns explicit `missingFieldNotes` explaining why a factor received a `0%` or neutral `50%` score instead of hiding the reason.
- **Match Explanations**: Generated purely by deterministic rules from matched tokens and preferences—never invented by an LLM.
- **Email Drafting**: The default deterministic template engine injects only verified user skills, education, projects, and stored startup facts. When optional Gemini (`GEMINI_API_KEY`) or local Ollama (`OLLAMA_URL`) providers are enabled, prompts receive a strict JSON fact payload with explicit constraints prohibiting fabricated shared experiences or unverified claims.

## 5. Tools and AI used

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, React Router, Lucide React.
- **Backend**: Node.js 22, Express.js, Mongoose (MongoDB ODM targeting `foundersReach`), Multer (multipart PDF uploads), Nodemailer (Brevo-compatible SMTP).
- **PDF & OCR Processing**: `pdfjs-dist` (`legacy/build/pdf.mjs`) for local server-side selectable text extraction first, with automatic page rendering via `@napi-rs/canvas` and `tesseract.js` OCR fallback across pages when a PDF is scanned/image-only.
- **Email Validation & Security**: Node.js built-in `node:dns/promises` (`resolveMx`), `node:crypto` (`scryptSync`, `timingSafeEqual`, HMAC-SHA256), and zero-dependency sliding-window rate limiters.
- **Optional AI Layer**: Interchangeable `aiService.ts` supporting deterministic templates (default, zero cost), optional `@google/genai` (`gemini-2.5-flash` when `GEMINI_API_KEY` is configured), and optional local open-source models via Ollama (`OLLAMA_URL`).

## 6. Tech stack and architecture

FoundersReach AI runs as a unified TypeScript full-stack application:
- **Client (`src/`)**: Modular SPA with `AuthContext` (persisted via `HttpOnly`, `SameSite=Lax` session cookie `fr_session` + optional in-memory Bearer header), `ToastContext`, reusable UI primitives (`AppShell`, `MatchBreakdown`, `ConfirmModal`, `EmptyState`, `SkeletonLoader`), and dedicated route views for every workflow.
- **Server (`server.ts` & `server/`)**: Express REST API mounted alongside Vite dev middleware in development (`npm run dev`) and serving the compiled `dist/` bundle in production (`npm run start`). Exposes `GET /api/health` and `GET /api/auth/status` with live database mode/name and SMTP `transporter.verify()` status without exposing secrets.
- **Persistence Abstraction (`server/services/store.ts`)**: Connects Mongoose explicitly to the `foundersReach` database (`mongoose.connect(uri, { dbName: 'foundersReach' })`) with `User`, `Startup`, `Founder`, `Outreach`, `SavedFounder`, and `SearchHistory` schemas, unique compound indexes (`{ companyId: 1, normalizedName: 1 }` on founders, `{ userId: 1, founderId: 1 }` on saved founders), and internal-field stripping (`_id`, `__v`, `normalizedName`). When `MONGODB_URI` is unset or invalid, it reports `local-demo` mode honestly and persists state in `data/local-db.json`.
- **Security & Abuse Controls**: `AUTH_SECRET` is required in `production`; rate limiters protect auth, verification, DNS lookup, and AI generation endpoints; `sourced` catalog records are read-only; demo accounts cannot verify email, test-send, or mutate the startup catalog; Test-Send enforces `confirmed: true`, SMTP delivery confirmation, and `recipient === req.user.email`; CSV exports neutralize leading `=`, `+`, `-`, `@`, `\t`, `\r` characters against spreadsheet formula injection.

## 7. Costs

- **Prototype Running Cost**: **$0 / month** on free/local tiers.
  - Database: Local file-backed persistence or MongoDB Atlas M0 Free Tier (512 MB, database `foundersReach`).
  - Hosting: Render / Railway / Cloud Run / Node host.
  - PDF Extraction & Matching: $0 (executed locally in Node.js).
  - Email Generation: $0 (deterministic template engine requires no paid LLM key).
  - Email Test-Send & Account Verification: $0 on Brevo SMTP Free Tier (up to 300 emails/day) or disabled when unconfigured.
- **Projected Scale Cost (1,000+ active users)**:
  - Managed MongoDB (M10+): ~$57/month estimated.
  - Managed Node/Compute (1–2 instances): ~$15–$50/month estimated.
  - Transactional SMTP (Brevo / Postmark / SES): ~$0–$15/month depending on volume.
  - Optional Gemini Flash API for AI rewriting (~3,000 short drafts/month): <$1–$5/month estimated under standard token pricing.

## 8. Limitations and trade-offs

- **Implemented vs. Future**:
  - *Implemented*: Real PDF text extraction with automatic Tesseract.js OCR fallback for scanned PDFs, manual profile editing, 28 real sourced Indian startups (43 founders), weighted matching with `missingFieldNotes` and work-mode scoring, deterministic + optional AI email drafting, DNS MX checks, account email verification + verified-self-only SMTP Test-Send, Outreach Table/Kanban tracking, formula-safe CSV import/export, MongoDB `foundersReach` + honest `local-demo` persistence fallback.
  - *Not Implemented (Intentional Scope)*: Automated web crawling/scraping, live cold-email dispatch to third-party founder addresses, automated email open/reply pixel tracking (to avoid misleading metrics), and OAuth Gmail inbox sync.
- **Trade-offs**:
  - **Scanned PDFs**: `pdfjs-dist` extracts selectable text first, and pages with empty/insufficient text trigger bounded-resolution PDF.js rendering and `tesseract.js` OCR across pages (up to 6 scanned pages per upload). Extremely blurry or blank scans still surface a clear error guiding users to manual entry.
  - **Cookie + In-Memory Session Auth**: Sessions persist across browser reloads using an `HttpOnly`, `SameSite=Lax` cookie (`fr_session`) alongside optional in-memory Bearer tokens; production deployments require setting a persistent `AUTH_SECRET` environment variable.
  - **SMTP Verification & Test-Send**: Account verification codes and Test-Send delivery require valid SMTP credentials (`SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`); when SMTP is absent or unreachable, draft creation, editing, saving, and clipboard copy remain fully functional while `test_sent` is never faked.
  - **MX Lookup Scope**: DNS MX checks confirm domain mail routing, not individual inbox existence, because SMTP `VRFY`/RCPT probing is widely blocked and unreliable.

## 9. Beyond the product (brownie points)

To evolve FoundersReach AI into a scalable startup recruitment and networking platform:

### Product Extensions
- **AI-powered opportunity matching**: Semantic embedding similarity alongside deterministic keyword overlap for nuanced project-to-product matching.
- **Startup hiring signal detection**: Track public careers pages, YC Work at a Startup listings, and engineering blog posts to surface active hiring windows.
- **Founder activity and company growth signals**: Surface recent product launches, open-source releases, and funding announcements from public RSS/news feeds.
- **Smart follow-up recommendations**: Suggest polite 5–7 day follow-up angles based on outreach status and elapsed days.
- **Contact enrichment pipeline**: Human-in-the-loop verification queues combining official team pages with domain MX and SPF/DMARC health checks.
- **Email deliverability monitoring**: Track bounce rates and domain warm-up thresholds if optional user-authorized Gmail/SMTP sending is enabled.
- **Outreach analytics**: Measure response rates across role types, startup stages, and message lengths using user-confirmed reply statuses.
- **Resume-to-startup compatibility**: Highlight specific skill gaps and mini-project ideas to strengthen applications before reaching out.
- **Founder relationship management**: Notes, warm-intro paths, and interview stage tracking per founder.
- **Automated job opportunity discovery**: Map matching startups directly to open engineering internships and full-time postings.
- **Feedback-based matching improvements**: Adjust factor weights per user based on saved founders and positive replies.

### Scaling Architecture
- **Background jobs & queue-based processing**: Offload PDF parsing, bulk CSV imports, and DNS MX verification batches to BullMQ/Redis worker queues.
- **Database indexing**: Compound MongoDB indexes on `{ industry, location, startupStage }`, `{ userId, status, updatedAt }`, `{ companyId, normalizedName }`, and `{ userId, founderId }`.
- **Caching**: Redis caching for startup facets, match calculations, and domain MX lookup TTLs (24h).
- **Rate limiting**: Distributed Redis-backed rate limits across auth, email verification, resume upload, AI generation, and DNS lookup endpoints.
- **Data deduplication**: Canonical domain and normalized company/founder uniqueness checks during CSV imports and user submissions.
- **Modular services & observability**: Structured request logging, health checks (`/api/health`, `/api/auth/status`), and strict separation between matching, AI providers, and persistence repositories.
- **Secure authentication**: Short-lived access tokens, refresh token rotation via `HttpOnly` cookies, and per-user role guards.
