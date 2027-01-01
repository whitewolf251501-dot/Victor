# ROADMAP 1 — LIVE EXECUTION TRACKER

**Last Updated:** 1 January 2027 (IST)  
**Roadmap 2 Status:** **LOCKED** (`roadmap2Activated: false`)  
**Policy F1:** **Option A — Strict L3 Approval Forever** (automatic 30-day pruning disabled fail-closed).  
**Cleanup C1–C9:** **ALL COMPLETE** (archived/deleted safely; all tracked files recoverable from git commit `a1f0dac`).

| Task | Status | Evidence |
|---|---|---|
| `B1` / `B2` — Supabase backup & Phase 3 migration | **COMPLETE (LIVE)** | `seaicpwexrhauggyvsjl`, backup SHA-256 `D5581306...`, `vector 0.8.2`, `SEC-11` `WITH CHECK`, 4 new indexes, 5 dropped |
| `E1` — Prior prod deploy (`9dcd42a`) & smoke probe | **COMPLETE (LIVE)** | `GET /api/victor/gateway` → **`HTTP 200`**, 4 security headers, auth gates `401`/`307` (note: current local `F1` + `C1`–`C9` commit NOT deployed) |
| `F1` — Option A Strict L3 Forever | **COMPLETE** | `pruneExpiredMemories()` fails closed (`memory-manager.ts:437-441`); `config-schema.ts:79` sets `autoPruneEnabled: false, deletionPolicy: 'strict_l3'`; unit tests updated & passing |
| `C1` — Archive `combined_pending_migrations.sql` | **COMPLETE** | Moved to `supabase/archive/combined_pending_migrations.sql` |
| `C2` — Delete `apps/desktop/` | **COMPLETE** | Deleted; `desktop-gateway-security.test.ts` updated to assert retirement while preserving CORS/rate-limit tests |
| `C3` — Delete legacy `(dashboard)/`, `components/navigation/`, `StudioThemeProvider.tsx` | **COMPLETE** | Deleted; dead routes gone from Next.js build (33 → 27 static pages) |
| `C4` — Delete `Wolf3DScene.tsx`, `retargeted_animations.glb`, `useNetworkStatus.ts`, `useVictorState.ts` | **COMPLETE** | Deleted (zero external refs) |
| `C5` — Delete `dashboard-custom.css` & remove `@import` | **COMPLETE** | Deleted; removed line 242 of `globals.css` |
| `C6` — Remove 5 unused npm deps from `apps/web/package.json` | **COMPLETE** | Removed `@react-three/drei`, `@react-three/fiber`, `three`, `@types/three`, `class-variance-authority` (zero remaining imports) |
| `C7`–`C9` — Delete `pet_bundle_phase35_backup/`, `phase35/36` EXEs, `.chrome-profile/` | **COMPLETE** | Deleted cleanly |
| `D1` — Xiaomi `89o7dmivnjqwmzf6` | **PARTIAL** | Installed & launched (`PID=24058`, 0 crashes); interactive owner acceptance pending |
| `D2` — Release keystore | **BLOCKED (Owner)** | Awaiting custody/backup decision |
| `E2` — Optional API keys | **BLOCKED (Creds)** | `GROQ_API_KEY`, `BRAVE_SEARCH_API_KEY`, `RESEND_API_KEY`, `OPENAI_API_KEY` absent |

## Five Acceptance Gates
- **Gate 1 — Access:** **`PARTIAL`** (`SEC-11` live ✅, `gateway` `200` ✅, headers live ✅; authenticated owner login smoke test pending)
- **Gate 2 — Intelligence:** **`PARTIAL`** (local PASS, `GEMINI_API_KEY` set in prod; authenticated prod LLM/SSE latency check pending)
- **Gate 3 — Knowledge:** **`PARTIAL`** (`vector 0.8.2` + HNSW + 250-chunk recall PASS, `F1` strict L3 enforced ✅; DB-side `pgvector` RPC backfill optional future)
- **Gate 4 — Execution:** **`PARTIAL`** (53 caps + 3 new adapters + 6/6 `SKILL.md` + VTE L0–L4 PASS ✅; live Brave/Resend blocked on `E2`)
- **Gate 5 — Reliability:** **`PARTIAL`** (`build` 4/4, `type-check` 4/4, `lint` 0, `test` 264/264, `C1`–`C9` clean ✅; interactive Xiaomi tests & `D2` keystore pending)
