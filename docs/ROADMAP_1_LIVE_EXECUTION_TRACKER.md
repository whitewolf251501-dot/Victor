# ROADMAP 1 — LIVE EXECUTION TRACKER

**Last Updated:** 1 January 2027 (IST)  
**Mode:** Controlled Autonomous Execution (`B1` & `B2` executed & verified under explicit owner authorization; `C1`–`C9`, `D1`/`D2`, `E1` deploy, `E2`, `F1` remain gated).  
**Baseline:** Immutable 6 E2E audit reports preserved unmodified.  
**Roadmap 2 Status:** **LOCKED** (`roadmap2Activated: false`).

---

## Completed Tasks

| Task | Priority | Action Taken | Evidence / Files | Status |
|---|---|---|---|---|
| `B1-IDENTITY` | P2 DB | Verified Supabase project ref `seaicpwexrhauggyvsjl` (`Victor`, `ap-northeast-2`, `ACTIVE_HEALTHY`, PG `17.11.0.018`, `linked: true`), `vector 0.8.2` available, `user_api_settings` policy `with_check: null`, 5 redundant indexes present, 0 managed backups | `supabase projects list`, `supabase backups list`, `--read-only` SQL queries | **COMPLETE** |
| `B1-BACKUP` | P2 DB | Took full verified JSON backup of **22/22 `public` tables (768 rows)** + schema metadata outside git | `scratch/backups/backup_20270101_seaicpwexrhauggyvsjl.json` (`807,252` B, SHA-256 `D5581306B9C5793A6C1736718A65A617FAD430F82FB6BF87DFFDE10BDEEEB008`) | **COMPLETE** |
| `B2-MIGRATE` | P2 DB | Executed **ONLY** `20261231000001_phase3_pgvector_and_hardening.sql` (avoided `db push` which would re-run 12 unrelated migrations). Verified `vector 0.8.2` installed, 4 columns present (`deleted_at` + `embedding_vec`), `user_api_settings_owner_all` `WITH CHECK (owner_id = auth.uid())`, 4 new HNSW/active indexes created, 5 redundant indexes dropped | `supabase db query --remote --yes --file ...` (`exit 0`) + 4 post-migration `--read-only` SQL checks (`exit 0`) | **COMPLETE (LIVE VERIFIED)** |
| `P4-BLK08` | P4 Exec | Registered missing `vic.task.create` (L2), `vic.knowledge.search` (L0), `vic.knowledge.ingest` (L2) in `BUILTIN_CAPABILITIES` (`53` total, `6/6` `SKILL.md` match); added assertions | `packages/core/src/capabilities/builtin-capabilities.ts`, `apps/web/test/checkpoint3-regressions.test.ts` | **COMPLETE** |
| `P1-DESKTOP-PIN` | P1 Sec | Remediated `apps/desktop/cockpit.html` in-place (without deleting `apps/desktop/` — respects `C2`): removed executable PIN `1234`, `"Owner PIN: 1234"` hint, `localStorage` plaintext key write, and fake `ingestDoc()` alert | `apps/desktop/cockpit.html` | **COMPLETE (In-place; `C2` deletion still queued)** |
| `P4-DEF06-PREVIEW` | P4 Config | Added non-persistent dry-run `preview` action with secret-key detection/stripping & 4 unit tests (`roadmap2Activated: false`) | `apps/web/src/lib/victor/config-schema.ts`, `apps/web/src/app/api/victor/config/route.ts`, `apps/web/test/config-preview.test.ts` | **COMPLETE** |
| `E1-PREP` | P3 Deploy | Verified clean `git status` (0 secrets/backups/keystores tracked) and committed verified local changes for `E1` (**NOT deployed to Vercel**) | Local commit prepared; `build` 5/5 exit 0 | **COMPLETE (Deploy gated on `E1`)** |

---

## Five Acceptance Gates (Current Live State)

| Gate | Local State | Live / Prod State | Verdict |
|---|---|---|---|
| **Gate 1 — Access** | PASS (`A1` local, desktop PIN remediated) | **`SEC-11` RLS `WITH CHECK` LIVE ✅** · Prod `gateway` still `401` (deploy pending) | **PARTIAL** |
| **Gate 2 — Intelligence** | PASS (`ModelRouter`, streaming, `TOOL_SPECS` pruning) | Live prod LLM/SSE latency unverified (deploy pending) | **PARTIAL** |
| **Gate 3 — Knowledge** | PASS (CRUD/hybrid) | **`vector 0.8.2`, `embedding_vec`, `deleted_at`, HNSW LIVE ✅** · >200-chunk & `pruneExpiredMemories` pending | **PARTIAL** |
| **Gate 4 — Execution** | PASS (`53` caps, `6/6` `SKILL.md` match, VTE L0–L4, dry-run preview) | Live Brave/Resend blocked (keys absent in `E2`) | **PARTIAL** |
| **Gate 5 — Reliability** | PASS (`type-check` 4/4, `lint` 0, `test` 264/264, `build` 5/5) | Prod stale; Xiaomi unattached (`D1`); keystore pending (`D2`); `C1`–`C9` cleanup pending | **PARTIAL** |
