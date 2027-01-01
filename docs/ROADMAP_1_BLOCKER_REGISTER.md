# ROADMAP 1 — BLOCKER REGISTER

**Last Updated:** 1 January 2027 (IST)

| ID | Severity | Status | Summary & Exact Unblock Action |
|---|---|---|---|
| ~~**BLK-01..03, BLK-07, BLK-08, BLK-10**~~ | — | **ALL RESOLVED** | `C1`–`C9` cleanup, Vercel prod `5d4e2ca` Ready (`gateway` `200`), `B1`/`B2` live migration & backup restore drill, `BLK-08` (53 caps + adapters), `F1` strict L3 policy all complete & verified. |
| **BLK-05** | **MEDIUM** | Awaiting Owner Physical Test (**`D1`**) | Interactive Xiaomi `89o7dmivnjqwmzf6` checks: OS perms (`SYSTEM_ALERT_WINDOW`, `CALL_PHONE`, `CAMERA`, `READ_CONTACTS`), wake word, barge-in, `hi-IN`/`gu-IN` STT, TTS persistence across restart. |
| **BLK-06** | **MEDIUM** | Awaiting Owner Custody (**`D2`**) | Release keystore guide ready (`docs/ANDROID_RELEASE_SIGNING_GUIDE.md`); awaiting owner decision before generating any signing key. |
| **BLK-11** | **MEDIUM** | Awaiting Owner Session | Interactive owner sign-in at `https://web-kappa-three-yxcipefm7j.vercel.app/login` to verify live Gemini chat, SSE streaming, latency, and cross-device sync. |
| **BLK-04** | **LOW (Optional)** | Optional **`E2`** Keys | `GROQ_API_KEY`, `BRAVE_SEARCH_API_KEY`, `RESEND_API_KEY`, `OPENAI_API_KEY` classified as **optional**; core platform runs on `GEMINI_API_KEY` + Supabase (all SET). |
| **BLK-09** | **LOW (Deferred)** | Formally Dispositioned | `ResponseSelfEvaluator` (0 callers) formally deferred to Roadmap 2 (`R2-P7`). |
