# ROADMAP 1 — BLOCKER REGISTER

**Last Updated:** 1 January 2027 (IST)

| ID | Severity | Status | Summary & Exact Unblock Action |
|---|---|---|---|
| ~~**BLK-01**~~ | ~~LOW~~ | **RESOLVED (`C2`)** | `apps/desktop/` deleted; retirement asserted in `desktop-gateway-security.test.ts`. |
| ~~**BLK-02**~~ | ~~HIGH~~ | **RESOLVED (LIVE)** | Vercel prod `GET /api/victor/gateway` returns **`HTTP 200`** with security headers. |
| ~~**BLK-03**~~ | ~~HIGH~~ | **RESOLVED (LIVE)** | `B1` backup verified + `B2` Phase 3 migration live on `seaicpwexrhauggyvsjl`. |
| ~~**BLK-07**~~ | ~~MEDIUM~~ | **RESOLVED (`C1`–`C9`)** | All approved archival/cleanup targets removed cleanly; zero regressions. |
| ~~**BLK-08**~~ | ~~LOW~~ | **RESOLVED** | 53 builtin caps, 6/6 `SKILL.md` match, 3 new Postgres-backed adapters. |
| ~~**BLK-10**~~ | ~~LOW~~ | **RESOLVED (`F1`)** | Option A (Strict L3 Approval Forever) implemented; `pruneExpiredMemories()` fails closed. |
| **BLK-04** | **MEDIUM** | Awaiting **`E2`** | Missing optional keys in `.env.local` & Vercel prod: `GROQ_API_KEY`, `BRAVE_SEARCH_API_KEY`, `RESEND_API_KEY`, `OPENAI_API_KEY`. |
| **BLK-05** | **MEDIUM** | Awaiting **`D1`** Interactive Test | `com.velmora.vic` running cleanly (`PID=24058`, 0 crashes). Denied perms: `SYSTEM_ALERT_WINDOW`, `CALL_PHONE`, `CAMERA`, `READ_CONTACTS`. Owner must interactively test wake word, barge-in, `hi-IN`/`gu-IN` STT, and TTS persistence. |
| **BLK-06** | **MEDIUM** | Awaiting **`D2`** | No release keystore (`MF-06`); owner decision required. |
| **BLK-11** | **LOW** | Authenticated Prod Smoke | Sign in at `https://web-kappa-three-yxcipefm7j.vercel.app/login` to verify authenticated Gemini chat, SSE streaming, and cross-device sync. |
