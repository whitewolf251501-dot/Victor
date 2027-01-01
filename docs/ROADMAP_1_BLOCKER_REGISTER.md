# ROADMAP 1 — BLOCKER REGISTER

**Last Updated:** 1 January 2027 (IST)

| ID | Severity | Type | Description & Current Status | Unblock Action |
|---|---|---|---|---|
| ~~**BLK-03**~~ | ~~HIGH~~ | ~~DB Migration~~ | **RESOLVED & LIVE-VERIFIED (`B1`/`B2`).** Backup verified (`807,252` B, 22 tables, 768 rows, SHA-256 `D5581306...`); `20261231000001_phase3_pgvector_and_hardening.sql` applied cleanly (`exit 0`). | None |
| ~~**BLK-08**~~ | ~~LOW~~ | ~~Doc/Registry Drift~~ | **RESOLVED (`P4-BLK08`).** Registered `vic.task.create`, `vic.knowledge.search`, `vic.knowledge.ingest` in `BUILTIN_CAPABILITIES` (`53` total, `6/6` `SKILL.md` match). | None |
| **BLK-01** | **MEDIUM** *(downgraded from CRITICAL)* | Cleanup (`C2`) | Executable PIN `1234`, `"Owner PIN: 1234"` hint, `localStorage` key storage, and fake `ingestDoc()` alert removed in-place from `apps/desktop/cockpit.html`. Directory still exists pending deletion. | Approve **`C2`** to delete `apps/desktop/`. |
| **BLK-02** | **HIGH** | Approval-Gated Deploy | Live Vercel `GET https://web-kappa-three-yxcipefm7j.vercel.app/api/victor/gateway` returns **HTTP 401**. Verified local changes committed for `E1` prep. | Authorize **`E1` Vercel production deploy** + run 10-point smoke test. |
| **BLK-04** | **MEDIUM** | Missing Credentials (`E2`) | `.env.local` lacks `GROQ_API_KEY`, `BRAVE_SEARCH_API_KEY`, `RESEND_API_KEY`, `OPENAI_API_KEY`. Only `GEMINI_API_KEY` and Supabase keys are configured. | Supply optional keys (**`E2`**) or defer. |
| **BLK-05** | **MEDIUM** | Missing Hardware (`D1`) | `adb devices -l` is empty. Physical Xiaomi (`89o7dmivnjqwmzf6`, Android 14 / API 34) required to verify `app-debug.apk` (`71,345,286` B, SHA-256 `7C6ED9D6...`), overlay/call/camera/contacts permissions, wake word, barge-in, `hi-IN`/`gu-IN` STT, and TTS persistence. | Attach Xiaomi & approve **`D1`** (`adb install -r`). |
| **BLK-06** | **MEDIUM** | Owner Decision (`D2`) | Only debug APK exists; no release keystore created (`MF-06`). | Decide release keystore custody (**`D2`**). |
| **BLK-07** | **MEDIUM** | Approval-Gated Cleanup | `C1`–`C9` items remain on disk (none deleted without authorization). | Approve **`C1`, `C3`–`C9`**. |
| **BLK-09** | **LOW** | Dead Core Exports | `ResponseSelfEvaluator` and `pruneExpiredMemories` have 0 active callers. (`deleted_at` now live on DB, so retention pruning is unblocked.) | Wire or remove after `F1` policy decision. |
| **BLK-10** | **LOW** | Policy Decision (`F1`) | `deleted_at` is now **live** on `memories` and `productivity_items`, so 30-day soft-delete is technically ready. Policy remains strict **L3 approval** until owner decides. | Decide **`F1`** (keep L3 vs. 30-day soft-delete). |
