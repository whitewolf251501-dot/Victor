# VICTOR BLOCKERS AND REMAINING WORK

**Audit Date:** 1 January 2027 (IST)

---

## 1. Critical & High-Severity Defects

| ID | Severity | Area | Evidence | Required Fix |
|---|---|---|---|---|
| **DEF-01** | **CRITICAL** | Electron Security | `apps/desktop/cockpit.html:267` contains literal PIN gate `1234` | Delete deprecated `apps/desktop/` (`C2`) |
| **DEF-02** | **HIGH** | Prod Deployment Drift | Live `GET https://web-kappa-three-yxcipefm7j.vercel.app/api/victor/gateway` returns **HTTP 401** (local `middleware.ts:65-67` fix not deployed) | Commit & deploy current local fixes to Vercel (`E1`) |
| **DEF-03** | **HIGH** | Database Hardening / RAG | Live Supabase missing `deleted_at` and `embedding_vec` columns (4/4 REST probes returned **HTTP 400**); `SEC-11` `WITH CHECK` RLS policy unapplied | Back up DB, confirm `pgvector`, apply `20261231000001_phase3_pgvector_and_hardening.sql` (`B1`/`B2`) |
| **DEF-04** | **MEDIUM** | Stale Tracking Docs | `roadmap/ROADMAP_1_PROGRESS_TRACKER.md` shows all 24 tasks `Not Started`; `CHECKPOINT_5_REPORT.md` says `A1`/`A2` are not applied (both ARE applied locally) | Sync trackers and checkpoint status docs |
| **DEF-05** | **MEDIUM** | Dead Core Exports | `ResponseSelfEvaluator` and `pruneExpiredMemories` have **0** callers | Wire intentionally or remove |
| **DEF-06** | **LOW** | Missing Spec Action | `docs/VIC_CONFIGURATION_SCHEMA.md` specifies config dry-run preview endpoint; `/api/victor/config` lacks it | Add dry-run action before Roadmap 2 unlock |

---

## 2. Infrastructure Blockers

1. **External Provider Keys Missing (`.env.local`):** `GROQ_API_KEY`, `BRAVE_SEARCH_API_KEY`, `RESEND_API_KEY`, `OPENAI_API_KEY` are not configured locally. Live Brave Search / Resend email / Groq fallback execution is **BLOCKED** pending owner keys (`E2`).
2. **No Connected Android Hardware:** `adb devices -l` returned empty. Physical Xiaomi runtime verification (overlay permissions, wake word, barge-in, `hi-IN`/`gu-IN` STT, TTS prefs persistence) is **BLOCKED** until device is attached (`D1`).
3. **Android Release Keystore:** Only debug APK exists (`app-debug.apk`). Release signing strategy requires owner decision (`D2`).
4. **Supabase Manual Backup Verification:** No verified backup snapshot confirmed in this session (`B1`).

---

## 3. Outstanding Owner Approvals (From `CHECKPOINT_5_OWNER_APPROVAL_CHECKLIST.md`)
- **`A1` / `A2`:** *Already applied locally* (uncommitted); require commit & Vercel deploy approval (`E1`).
- **`B1` / `B2`:** Confirm `pgvector` availability + DB backup, then apply `20261231000001_phase3_pgvector_and_hardening.sql`.
- **`C1`–`C9`:** Execute deletion/archive manifest (prioritize **`C2` `apps/desktop/`** and **`C3` `(dashboard)/`**).
- **`D1` / `D2`:** Attach Xiaomi device, install `app-debug.apk` (`SHA-256: 7C6ED9D684E5967E7CDF5F4EB2EE04ED0EFA24B8A4E5CE2A810DF1710408F7B6`), decide release keystore.
- **`E1` / `E2`:** Deploy to Vercel production + 10-point smoke test; decide on optional Brave/Resend/Groq keys.
- **`F1`:** Confirm memory deletion policy (strict L3 forever vs. 30-day soft-delete L1/L2 after `B2`).

---

## 4. Exact Recommended Execution Order
1. **Back up Supabase + check `pgvector` (`B1`).**
2. **Commit verified local working tree (incl. `A1`, `A2`, `ConfigurationEditor`) and deploy to Vercel (`E1`).** Verify `GET /api/victor/gateway` returns `200` and run authenticated smoke tests.
3. **Apply Phase 3 Supabase migration (`B2`)** and verify `memories.deleted_at`, `embedding_vec`, and `user_api_settings` RLS `WITH CHECK`.
4. **Execute approved deletions (`C1`–`C9`)** starting with `apps/desktop/` (`DEF-01`).
5. **Attach Xiaomi Android device, install APK (`D1`), and complete physical voice/overlay/STT tests.**
6. **Provide optional keys (`E2`)** if live Brave/Resend/Groq verification is desired for Gate 4.
7. **Sync `ROADMAP_1_PROGRESS_TRACKER.md` and formally evaluate Gates 1–5** before unlocking Roadmap 2.

---

## 5. Smallest Safe Next Engineering Milestone
**Milestone:** *Deploy already-verified local `A1` + `A2` fixes to Vercel production and verify `GET /api/victor/gateway` returns `HTTP 200`.* (Zero schema risk, zero deletions, immediately resolves the live production health-check failure.)
