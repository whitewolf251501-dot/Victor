# VICTOR PRIORITIZED REMEDIATION ROADMAP

**Status:** Planning document only. Zero code changes were made during this audit.  
**Goal:** Fix broken trust, security, and tests first; then remove dead weight and friction; then unlock `pgvector` scale and voice-first latency.

---

## Phase 0 — Stop Lying, Fix Broken Tests & Close Security Holes (Immediate / 1–2 days)
*Every item here is a confirmed `CRIT`, `SEC`, or broken trust signal.*
1. **`CRIT-01`:** Stop `email-composer` & `web-research` in `skill-engine.ts:227-277` from returning fake `ok: true` — wire to real adapters or fail closed.
2. **`CRIT-02`:** Add `evidence.receipt` to `communication.adapter.ts:91-113` so `vic.email.send` stops failing `ResultVerifier`.
3. **`CRIT-03` & `CRIT-07`:** Resolve `vic.memory.delete` policy mismatch (fix `mission5-adapters.test.ts:213`, adapter comment, and route `forget X` at `chat/route.ts:911` through VTE or soft-delete).
4. **`SEC-01`:** Validate `next` param in `auth/callback/route.ts:7,13` (relative single-slash only).
5. **`SEC-02`:** Add SSRF host check, `AbortSignal` timeout, and `SecretSanitizer` to `settings/api-keys/test/route.ts`.
6. **`SEC-03`:** Add rate limiting to `POST /api/devices/pair` `claim`.
7. **`SEC-04`, `SEC-05`, `SEC-06`:** Harden `apps/windows-agent`: add `fs.realpathSync()` in `validateSafePath`, remove caller-controlled `body.approved === true` bypass in `cli.ts`, remove `node` from default allowlist & tighten `SHELL_METACHAR_RE`.
8. **`BIG-06`:** Replace hardcoded `integrityChecksum: 'sha256-verified-release-v1.0.0'` in `victor/system/route.ts:161` with real computed state or omit.
9. **`UX-04`, `UX-05`, `MAJ-09`, `MAJ-10`, `MAJ-11`:** Fix misleading `"Prototype"` copy, bind TopBar `"Connected"` badge to real health, remove/disable throwing Capability toggles & Recovery Regen button, fix empty `"Proposed for your review"` panel.

## Phase 1 — Android & Serverless Reliability Fixes (2–4 days)
1. **`CRIT-05`:** Stop Android sign-out from wiping `model_groq_api_key` (`AuthRepository.kt:265`).
2. **`CRIT-06`, `MAJ-12`, `MAJ-13`, `MIN-07`:** Fix Android wake-word resume after barge-in, load persisted TTS settings on init, allow user-selectable `en-IN`/`hi-IN`/`gu-IN` STT, queue early `speak()` calls.
3. **`PERF-06`, `PERF-07`, `UX-08`:** Share one lifecycle-managed Ktor `HttpClient` (proper SSE timeout), add `NetworkMonitor.unregister()` + `NET_CAPABILITY_VALIDATED`, remove main-thread `runBlocking`, add WebGL watchdog to `WolfCompanion3DView`.
4. **`MAJ-01`, `MAJ-06`, `MAJ-07`, `MAJ-08`, `ARC-01`:** Await/use `waitUntil` for `scheduleAutoMemoryExtraction`, persist `IdempotencyManager` & `SessionManager.validateSession()` to Supabase, fix `AuthorityEngine` sync/async token hazard, move rate limit & bootstrap code out of module-level memory.
5. **`MAJ-03`, `MAJ-04`, `MAJ-05`, `MAJ-14`, `MIN-06`, `UX-09`:** Fix 3 `/api/setup/migrate` probes, exclude PWA files from `middleware.ts`, return HTTP `503` in `sw.js`, fix `manifest.json` `start_url` & `setup/page.tsx` redirect to `/command`, wrap `/command` in `ErrorBoundary`.

## Phase 2 — Declutter, Parity & UX Friction Removal (2–4 days)
1. **`CRIT-04`, `SEC-08`:** Retire `apps/desktop` (Electron) after confirming nothing depends on it.
2. **`RED-01` to `RED-05`, `RED-10`:** Delete dead legacy `(dashboard)/` tree, `Wolf3DScene.tsx` + 13.9 MB `public/retargeted_animations.glb`, unused npm deps, 52 KB `dashboard-custom.css`, dead hooks, and `desktop-companion` backup/profile clutter.
3. **`BIG-01` to `BIG-05`, `RED-08`:** Remove duplicate `vic.message.draft` adapter; register `vic.memory.update` adapter and `vic.task.list/update/complete` + `vic.skill.execute` in `BUILTIN_CAPABILITIES` / `AuthorityEngine`; unify `DEVICE_CAPABILITIES` (9 vs 24).
4. **`UX-01`, `UX-02`, `UX-03`, `UX-06`:** Sync `AppShell` navigation to URL; render real error states in Command modules; add delete confirmation dialogs; add `AbortController` to `knowledge.tsx`.
5. **`PERF-01`, `PERF-04`, `PERF-05`:** Eliminate double `getUser()` auth RTT; parallelize `victor/system` & `chat` DB calls; deduplicate frontend fetches (`tasks`, `api-keys`, `studio`, `tools`).
6. **`MFC-01`:** Connect `studio/workflows.tsx` to real `POST /api/victor/workflows/execute` (and remove raw JSON debug dump from `command/intelligence.tsx`).
7. **`SEC-07`, `PERF-08`:** Switch `desktop-companion` bridge token to `BCryptGenRandom` and stop blocking single-thread accept loop.

## Phase 3 — `pgvector` Scale & True Streaming (3–5 days)
1. **`MK-01`, `MK-02`, `MK-03`, `MK-05`:** Enable `pgvector`, migrate `memories`/`knowledge_chunks` embeddings to `vector(768)` + HNSW index + SQL hybrid search RPCs; move filtering into SQL before `LIMIT`.
2. **`MK-04`, `MK-06`, `MK-07`:** Fix `ContextAssembler` double-counting (`gateway-core.ts:454`); re-embed on chat `correct`; normalize OpenAI embeddings; add optional fast-LLM memory extraction & summary checkpoints.
3. **`MAJ-02`, `PERF-02`, `PERF-03`:** Replace fake sentence-split SSE with true token streaming; raise `ModelRouter` timeout from 4.5s and dedupe Gemini fallback entries; dynamically prune `TOOL_SPECS` per intent; apply greeting fast-path to non-streaming too.
4. **`MF-01`:** Add `deleted_at` 30-day soft-delete + undo for memories and tasks; drop 5 redundant SQL indexes; add atomic sequence for `messages.sequence_number`; update `.env.example` with all 13+ missing vars.

## Phase 4 — Voice-First Upgrade & Release Readiness (5–10 days)
1. **`MF-02`:** Pilot **Gemini Live API** WebSocket session (server-minted ephemeral token, VTE-gated tool bridge) with Groq Whisper v3 Turbo + Kokoro/Piper fallback and text mode preserved.
2. **`MF-03`, `MF-05`:** Add Android heartbeat + real `/api/devices/pair` flow; design secure cloud-to-`windows-agent` task relay.
3. **`MF-06`:** Provision Android release keystore and verify release-signed APK upgrade path.
4. **`ARC-06`:** Update `AGENTS.md`, `VICTOR_ARCHITECTURE.md`, and release reports to match verified reality; remove stale claims.

---

## Exit Gate (Definition of Audit-Complete Remediation)
Remediation is complete only when: `npm run type-check` passes, **100%** of tests pass (`@victor/core`, `@victor/web`, `@victor/windows-agent`, Android Gradle), live Supabase `pgvector` RPCs return verified citations, zero stub/lying UI controls remain, and physical Android + production Vercel smoke tests are verified with evidence.
