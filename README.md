# TRUTHTRACE AI

**Beyond Contradictions. Into Evidence.**  
HACKDAY 2.0 | FOR07 · Team **POTTER HEAD** · Developed by **Sandeep Kumar** (Solo)

TRUTHTRACE AI is an explainable cross-statement fact-checking and evidence intelligence platform that analyzes multiple documents, detects potential contradictions and omitted information (Silence Detector), links every finding to verified verbatim source excerpts, supports human-in-the-loop review, and generates audit-ready downloadable PDF reports.

## Architecture Notes

To run cleanly with zero paid cloud dependencies:

- **Frontend:** React 19, TypeScript, Tailwind CSS v4, React Router, Lucide Icons, Vite.
- **Backend:** Express + TypeScript (`server.ts`) with Zod validation, Multer uploads, `unpdf` PDF extraction, `mammoth` DOCX extraction, and `pdfkit` PDF report generation.
- **Database:** Embedded **SQLite** (`better-sqlite3` with WAL mode, foreign keys, and automatic migrations) behind a pluggable **`DatabaseAdapter`** interface (`src/server/db/adapter.ts`). Matching PostgreSQL DDL is ready in `src/server/db/migrations/001_initial_postgres.sql` — see `docs/POSTGRES_MIGRATION.md`.
- **AI Engine:** Works 100% locally via a deterministic rule-based extraction and comparison pipeline. Optionally enriches comparisons using Gemini (`@google/genai` Interactions API) when `GEMINI_API_KEY` is configured on the server.
- **Authentication & Security:** Per-user salted `scrypt` password hashing, HMAC-SHA256 hashed server-side sessions, `HttpOnly; Secure; SameSite=None; Partitioned` cookies + in-memory `Authorization: Bearer` tokens, Origin CSRF check, login/API rate limiting, magic-byte upload validation, SHA-256 duplicate detection, path-traversal protection, prompt-injection sanitization, verbatim substring citation verification, and user-level isolation on every query.

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Running Automated Tests

```bash
npm test
```

## One-Click Demo Investigation

Sign up for an account, open the Dashboard, and click **Load Fictional Demo** to create **Meridian Cold-Chain Delivery #MC-4821** (three fictional statements demonstrating conflicting arrival times, differing event dates, a Silence Detector omission, consistent cargo details, alternative explanations, timeline events, human review, and PDF report export).

## Docker Deployment

```bash
docker compose up --build
```
