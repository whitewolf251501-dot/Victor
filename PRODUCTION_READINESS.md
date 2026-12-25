# PRODUCTION READINESS — VICTOR

**Date:** 2026-12-25  
**Production Target:** Vercel (`apps/web`, project `prj_ku1SQcGcZF0exQwM37XAsdcZ83mo`, team `team_JnDsls4Vy1GxMM27EhQZ1BYq`) + Supabase (`seaicpwexrhauggyvsjl`) + Android (`apps/android`) + Windows Agent (`apps/windows-agent`)

## 1. Required Environment Variables (Names Only)
- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`
- `VICTOR_AUTH_SECRET`, `VICTOR_CREDENTIAL_KEY`, `VICTOR_BOOTSTRAP_TOKEN`, `VICTOR_SESSION_SECRET`, `VICTOR_ALLOWED_ORIGINS`
- `GEMINI_API_KEY` (and optional `GROQ_API_KEY`, `OPENAI_API_KEY`, `BRAVE_SEARCH_API_KEY`, `RESEND_API_KEY`, `EMAIL_FROM_ADDRESS`)

## 2. Database Migrations, Build & Startup
- **Migrations:** 11 timestamped files in `supabase/migrations/` (`00000000000000_init.sql` – `20261208000001_productivity_mvp.sql`).
- **Build:** `npm run type-check && npm test && npm run lint && npm run build`
- **Startup:** `npm --workspace=@victor/web run start` (Vercel Next.js); `npm --workspace=@victor/desktop run start` (Electron).

## 3. Rollback & Post-Deployment Smoke Tests
- **Rollback:** `git revert` Mission 02/04 commits or roll back to previous Vercel deployment; `AuthorityEngine` and Supabase schema are additive/backwards-compatible.
- **Post-Deploy Smoke Tests:** `GET /login` (`200`), `GET /api/auth/owner/status` (`200`), `GET /api/victor/gateway` (`200`, no wildcard `*`), unauthenticated `POST /api/victor/chat` (`401`), authenticated chat + L3 `vic_email_send` approval staging, and physical Android (`BLK-018`) voice/vision check.

## 4. Mission 07 Live Probe Status (2026-12-25)
- **Supabase RLS (`productivity_items`):** `HTTP 200, rows=0` (anon) — **PASS (Live Read-Only)**
- **Gemini API (`/v1beta/models`):** `HTTP 200, 50 models` — **PASS (Live Read-Only)**
- **Android Unit Tests (`testDebugUnitTest`):** `BUILD SUCCESSFUL in 38s` — **PASS (Local)**
- **Physical Android (`BLK-018`) & Electron Binary:** **BLOCKED** (see `BLOCKERS_AND_OWNER_ACTIONS.md`).
