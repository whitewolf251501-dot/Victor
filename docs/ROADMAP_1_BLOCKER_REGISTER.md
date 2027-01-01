# ROADMAP 1 — BLOCKER REGISTER

**Last Updated:** 1 January 2027 (IST)

| ID | Severity | Status | Summary & Exact Unblock Action |
|---|---|---|---|
| ~~**BLK-02**~~ | ~~HIGH~~ | **RESOLVED (LIVE)** | Vercel prod `GET /api/victor/gateway` now returns **`HTTP 200`** with security headers. |
| ~~**BLK-03**~~ | ~~HIGH~~ | **RESOLVED (LIVE)** | `B1` backup verified + `B2` Phase 3 migration applied & verified on `seaicpwexrhauggyvsjl`. |
| ~~**BLK-08**~~ | ~~LOW~~ | **RESOLVED** | `vic.task.create`, `vic.knowledge.search`, `vic.knowledge.ingest` registered in `BUILTIN_CAPABILITIES` **and** implemented with read-back adapters in `BUILTIN_ADAPTERS`. |
| **BLK-01** | **LOW** *(in-place remediated)* | Awaiting **`C2`** | `apps/desktop/cockpit.html` disabled in-place (PIN `1234`, `localStorage` key, fake alert removed). Approve `C2` to delete `apps/desktop/`. |
| **BLK-04** | **MEDIUM** | Awaiting **`E2`** | Missing in `.env.local` & Vercel prod: `GROQ_API_KEY`, `BRAVE_SEARCH_API_KEY`, `RESEND_API_KEY`, `OPENAI_API_KEY`. Only `GEMINI_API_KEY` is configured (required core LLM). |
| **BLK-05** | **MEDIUM** | Awaiting Owner Physical Test (**`D1`**) | APK installed & running cleanly (`PID=24058`, 0 crashes). Denied OS perms: `SYSTEM_ALERT_WINDOW`, `CALL_PHONE`, `CAMERA`, `READ_CONTACTS`. Owner must grant & test wake word, barge-in, `hi-IN`/`gu-IN` STT, and TTS persistence interactively. |
| **BLK-06** | **MEDIUM** | Awaiting **`D2`** | No release keystore (`MF-06`). Owner must decide key custody/backup before generating. |
| **BLK-07** | **MEDIUM** | Awaiting **`C1`–`C9`** | Obsolete files remain on disk pending explicit approval. |
| **BLK-10** | **LOW** | Awaiting **`F1`** | Strict **L3 approval** (current) vs. **30-day soft-delete** (`deleted_at` now live on DB). Approve selection to wire `pruneExpiredMemories`. |
| **BLK-11** | **LOW** | Authenticated Prod Probe | Authenticated owner-session LLM/SSE latency & cross-device sync probe requires an interactive owner login token. |
