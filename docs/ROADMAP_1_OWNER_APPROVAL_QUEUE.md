# ROADMAP 1 — OWNER APPROVAL QUEUE

**Last Updated:** 1 January 2027 (IST)

---

### Already Executed & Verified (No Further Action Needed)
- **`B1`** — Verified Supabase project `seaicpwexrhauggyvsjl` (`Victor`), `vector 0.8.2`, and verified local backup (`807,252` B, 22 tables, 768 rows, SHA-256 `D5581306B9C5793A6C1736718A65A617FAD430F82FB6BF87DFFDE10BDEEEB008`).
- **`B2`** — Executed `20261231000001_phase3_pgvector_and_hardening.sql` (`exit 0`) and verified `vector 0.8.2`, 4 columns, `SEC-11` `WITH CHECK`, 4 new indexes, and 5 dropped redundant indexes.
- **`BLK-08`** — Registered `vic.task.create`, `vic.knowledge.search`, `vic.knowledge.ingest` (`53` builtin caps, `6/6` `SKILL.md` match).
- **`P1-DESKTOP-PIN`** — Remediated `apps/desktop/cockpit.html` in-place (no deletion yet).

---

### Remaining Owner Decisions / Authorizations Required

| Gate | Proposed Action | Risk | Rollback Strategy | Owner Decision Required |
|---|---|---|---|---|
| **`E1` (Deploy)** | Deploy verified committed local changes to Vercel production + run 10-point smoke test (resolves live `GET /api/victor/gateway` **401**) | Low | Instant Vercel rollback to previous deployment | **PRIORITY:** Approve Vercel production deploy |
| **`C1`** | Archive `supabase/migrations/combined_pending_migrations.sql` → `supabase/archive/` | Low | Move file back | Approve archive |
| **`C2`** | DELETE `apps/desktop/` (already disabled in-place; superseded by `desktop-companion`) | Low | Restore from git history | Approve deletion |
| **`C3`–`C9`** | DELETE legacy `(dashboard)/`, unused `Wolf3DScene.tsx` + 13.9 MB GLB, `dashboard-custom.css`, unused npm deps, `pet_bundle_phase35_backup/`, `phase35/36` EXEs, `.chrome-profile/` | Low | Restore tracked files from git | Approve cleanup items |
| **`D1`** | Connect Xiaomi `89o7dmivnjqwmzf6` & install `app-debug.apk` (`71,345,286` B, SHA-256 `7C6ED9D684E5967E7CDF5F4EB2EE04ED0EFA24B8A4E5CE2A810DF1710408F7B6`) for physical runtime tests | Low | Reinstall prior APK | Connect device & approve install |
| **`D2`** | Create & back up Android release keystore (`MF-06`) | Medium (key custody) | N/A | Decide keystore path & custody |
| **`E2`** | Supply optional `GROQ_API_KEY`, `BRAVE_SEARCH_API_KEY`, `RESEND_API_KEY` (and optional `OPENAI_API_KEY`) in `.env.local` / Vercel | Low | Remove env var | Supply keys or defer |
| **`F1`** | Memory delete policy: keep strict **L3** forever OR switch to 30-day soft-delete using live `deleted_at` column | Low | Policy revert | Confirm choice |
