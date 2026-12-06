# FoundersReach AI

**Your skills. The right founders. Better opportunities.**

FoundersReach AI is a full-stack Indian startup discovery, founder matching, and personalized cold-email outreach platform built for developers, fresh graduates, and AI/full-stack engineers.

---

## Features

- **PDF Resume Upload & Extraction**: Upload a text-based PDF resume (`pdfjs-dist`) with live upload progress, deterministic skill/project/education extraction, and full manual review and editing before saving.
- **Weighted Startup & Founder Matching Engine**: Evaluates every startup against your profile using configurable backend weights (`40%` technical skills, `25%` industry, `15%` location & work mode, `10%` role compatibility, `10%` startup stage), surfaces explicit `missingFieldNotes` when profile/startup data is incomplete, and renders a data-grounded *"Why this match?"* explanation.
- **Curated Indian Startup Database**: 28 real, source-traceable Indian startups and 43 real founders across Bengaluru, Delhi NCR, Mumbai, Hyderabad, Chennai, and Pune. Curated `sourced` records are protected read-only; authenticated users can add and manage their own `user_added` records.
- **Personalized Cold Email Generator**: Generates structured, concise outreach emails grounded strictly in verified profile skills/projects and startup data. Works 100% deterministically with zero paid API keys, with optional Gemini or local Ollama support.
- **Account Email Verification & Verified Self Test-Send**: Supports Brevo-compatible SMTP (`smtp-relay.brevo.com:587`) with startup `transporter.verify()` diagnostics on `/api/health` and `/api/auth/status`. New non-demo accounts verify email ownership via a 6-digit expiring code, and `Test-Send` strictly enforces sending only to the authenticated user's own verified account email (`req.user.email`). Real founder addresses and unverified recipients are always blocked.
- **Outreach Tracking (Table & Kanban)**: Track `Draft`, `Ready to send`, `Test sent`, `Sent`, `Replied`, `Follow-up required`, and `Not interested` statuses with follow-up date scheduling, search, editing, and confirmation-guarded deletion.
- **Email Research & Backend DNS MX Validation**: Verify email syntax and perform real backend DNS MX lookups (`node:dns/promises`) alongside a 1,000-founder cost estimation breakdown.
- **CSV Import & Export**: Bulk import/export startups and founders using `data/startups.csv` (all 28 startups and 43 founders) with spreadsheet formula-injection protection.
- **Engineering & Product Methodology Deliverable**: Complete 9-section methodology stored in `docs/methodology.md` and served cleanly via `/api/methodology/markdown` and `/api/methodology/download` without cluttering the product sidebar.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, React Router, Lucide React
- **Backend**: Node.js 22, Express.js, Multer, Nodemailer
- **Database**: MongoDB + Mongoose explicitly targeting the `foundersReach` database (with honest `local-demo` JSON fallback in `data/local-db.json` when `MONGODB_URI` is unset or unreachable)
- **PDF, Validation & Security**: `pdfjs-dist`, `@napi-rs/canvas`, `tesseract.js`, Node.js `dns.promises.resolveMx`, `scrypt` + HMAC-SHA256 `HttpOnly` cookie/Bearer sessions, per-route rate limiters

---

## Architecture Overview

```text
foundersreach-ai/
  server.ts                  # Express + Vite dev middleware / static prod server (port 3000)
  server/
    config/                  # Environment config (env.ts) & MongoDB connection (db.ts -> foundersReach)
    models/                  # Mongoose schemas (User, Startup, Founder, Outreach, SavedFounder, SearchHistory)
    services/                # store.ts, seedData.ts, resumeParser.ts, matchingEngine.ts, aiService.ts, emailValidator.ts, emailSender.ts, csvService.ts
    middleware/              # Auth (scrypt + HttpOnly cookie / Bearer HMAC token), rateLimit.ts, errorHandler.ts
    routes/                  # REST API routes under /api/*
  src/
    types/                   # Frontend TypeScript interfaces
    services/                # Typed API client with upload progress tracking
    context/                 # AuthContext & ToastContext
    components/              # AppShell, MatchBreakdown, ConfirmModal, EmptyState, SkeletonLoader
    pages/                   # Landing, Auth, Onboarding, Dashboard, Discovery, FounderProfile, EmailGenerator, Outreach, StartupDatabase, EmailResearch, ProfileSettings
  data/
    startups.csv             # Synchronized 28-startup, 43-founder CSV dataset
  docs/
    methodology.md           # Full 9-section engineering & product methodology
```

---

## Prerequisites

- Node.js `>= 20` (tested on Node `v22`)
- npm `>= 9`
- Optional: MongoDB Atlas URI (`foundersReach` database) and Brevo SMTP credentials

---

## Installation & Local Development

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure environment variables**:
   Copy `.env.example` to `.env` and add your MongoDB Atlas URI (`foundersReach`), `AUTH_SECRET`, and optional Brevo SMTP credentials:
   ```bash
   cp .env.example .env
   ```

3. **Start the full-stack dev server** (Express API + Vite frontend on `http://localhost:3000`):
   ```bash
   npm run dev
   ```

4. **Type-check & build for production**:
   ```bash
   npm run lint
   npm run build
   NODE_ENV=production AUTH_SECRET="your-secret" npm run start
   ```

---

## MongoDB Atlas (`foundersReach`) Setup

- Mongoose connects explicitly with `dbName: 'foundersReach'`.
- On startup, the store idempotently seeds the 28 curated Indian startups, 43 founders, and read-only Demo Account without duplicating records across restarts.
- If `MONGODB_URI` is missing or fails to connect, `/api/health` and `/api/auth/status` honestly report `databaseMode: "local-demo"` and `databaseName: null`.

---

## Brevo SMTP & Test-Send Security

1. Configure `SMTP_HOST=smtp-relay.brevo.com`, `SMTP_PORT=587`, `SMTP_SECURE=false`, `SMTP_USER`, `SMTP_PASS`, and a verified sender `SMTP_FROM`.
2. On startup, the server executes `transporter.verify()` and exposes `smtpConfigured`, `smtpVerified`, `smtpProvider`, and `smtpStatusMessage` on `GET /api/health` and `GET /api/auth/status` (no secrets exposed).
3. To run **Test-Send**:
   - Sign up with your real email address (Demo accounts cannot verify or test-send).
   - Verify your account email via the 6-digit expiring verification code on **Resume & Profile** (`POST /api/auth/request-verification` -> `POST /api/auth/verify-email`).
   - Click **Review & Test-Send to Myself** in the Email Generator; the server strictly restricts delivery to `req.user.email` and only marks `test_sent` after SMTP confirms delivery.

---

## Environment Variables

| Variable | Required | Description |
| :--- | :--- | :--- |
| `PORT` | No | Server port (defaults to `3000`) |
| `MONGODB_URI` | No | MongoDB Atlas URI (connects to `foundersReach`; falls back to `data/local-db.json` if unset) |
| `AUTH_SECRET` | In prod | Signing secret for `HttpOnly` cookie / Bearer tokens (required in `NODE_ENV=production`) |
| `GEMINI_API_KEY` | No | Optional server-side Gemini key for AI email rewriting |
| `OLLAMA_URL` | No | Optional local Ollama endpoint (e.g. `http://localhost:11434`) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | No | Optional Brevo-compatible SMTP credentials for verification & Test-Send delivery |
| `MATCH_WEIGHT_SKILLS`, `MATCH_WEIGHT_INDUSTRY`, `MATCH_WEIGHT_LOCATION`, `MATCH_WEIGHT_ROLE`, `MATCH_WEIGHT_STAGE` | No | Configurable matching weights (defaults: `40, 25, 15, 10, 10`) |

---

## API Endpoint Overview

- `GET /api/health` & `GET /api/auth/status` — Database (`foundersReach` vs `local-demo`), SMTP verification status, and AI provider status
- `POST /api/auth/signup`, `POST /api/auth/login`, `POST /api/auth/demo`, `GET /api/auth/me`, `POST /api/auth/logout`
- `POST /api/auth/request-verification` & `POST /api/auth/verify-email`
- `GET /api/profile` / `PUT /api/profile`
- `POST /api/resume/parse` (multipart PDF) & `POST /api/resume/parse-text`
- `GET /api/dashboard/summary` & `GET /api/dashboard/search-history`
- `GET /api/founders`, `GET /api/founders/:id`, `POST /api/founders`, `PUT /api/founders/:id` (`user_added` only)
- `POST /api/founders/:id/verify-email` & `POST /api/founders/verify-email` (DNS MX lookup)
- `POST /api/founders/saved/toggle` & `GET /api/founders/saved`
- `GET /api/startups`, `POST /api/startups`, `PUT /api/startups/:id` (`user_added` only), `GET /api/startups/export-csv`, `POST /api/startups/import-csv`
- `GET /api/outreach`, `POST /api/outreach/generate`, `POST /api/outreach`, `PUT /api/outreach/:id`, `DELETE /api/outreach/:id`, `POST /api/outreach/:id/test-send`
- `GET /api/methodology/markdown` & `GET /api/methodology/download`

---

## Limitations

- Image-only scanned PDFs trigger automatic PDF.js page rendering + Tesseract.js OCR fallback (up to 6 scanned pages per upload); extremely blurry, password-protected, or blank scans still prompt manual profile entry.
- DNS MX checks confirm domain mail routing, not individual inbox existence.
- Live email delivery to third-party or founder addresses is blocked; Test-Send only transmits to your own verified account email when SMTP is verified and active.
