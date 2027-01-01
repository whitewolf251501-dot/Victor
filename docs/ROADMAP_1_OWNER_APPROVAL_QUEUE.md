# ROADMAP 1 — OWNER APPROVAL QUEUE

**Last Updated:** 1 January 2027 (IST)

### Completed (No Further Action Needed)
- **`B1`**, **`B2`**, **`E1`** (prior `9dcd42a` deploy), **`BLK-08`**, **`F1` (Option A — Strict L3 Forever)**, **`C1`–`C9` Cleanup**, **`D1` Install & Launch** (`PID=24058`, 0 crashes).

### Remaining Owner Decisions / Manual Checks
1. **Authenticated Production Smoke Test (`BLK-11`):** Sign in at `https://web-kappa-three-yxcipefm7j.vercel.app/login` to verify live Gemini chat, SSE streaming, and cross-device sync.
2. **Optional Deploy of `F1`/`C1`–`C9` Commit:** Not deployed (per explicit instruction). Approve when ready to push & deploy.
3. **`D1` Interactive Xiaomi Acceptance (`BLK-05`):** Grant `SYSTEM_ALERT_WINDOW`, `CALL_PHONE`, `CAMERA`, `READ_CONTACTS` if desired, and verify wake word, barge-in, `hi-IN`/`gu-IN` STT, and TTS persistence.
4. **`D2` Release Keystore (`BLK-06`):** Confirm keystore location, custody, and backup before creating a production signing key.
5. **`E2` Optional External Keys (`BLK-04`):** Supply `GROQ_API_KEY`, `BRAVE_SEARCH_API_KEY`, `RESEND_API_KEY`, and/or `OPENAI_API_KEY` if live secondary/external verification is wanted.
