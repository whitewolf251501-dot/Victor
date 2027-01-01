# VICTOR PERFORMANCE, RELIABILITY & SECURITY AUDIT

## 1. Performance Bottlenecks (Measured vs. Estimated)

*Note: Local automated unit/type-check durations are **measured**; per-request cloud latencies are **estimated** from verified code structure because live Vercel/Supabase profiling was outside read-only scope.*

### Measured Locally
- `npm run type-check` (4 packages): **61.6s** (1 cached) — PASS
- `@victor/windows-agent` tests (5 tests): **2.2s** — PASS
- `@victor/web` tests (56 tests): **12.6s** — PASS
- `@victor/core` tests (195 tests): **31.1s** — **194 pass, 1 fail** (`mission5-adapters.test.ts:213`)

### Code-Verified Bottlenecks (Root Cause)
1. **Double Auth Round Trips (`middleware.ts:55` + route handlers):** Every protected API call calls `supabase.auth.getUser()` twice sequentially. Legacy `/chat` redirect triggers **4× `getUser()` + 1 `profiles` query**.
2. **Full-Table-Scan JS Memory Retrieval (`memory-retriever.ts:65-68`):** Zero `.limit()`, zero `pgvector`. Scales linearly O(N) in RAM and transfer time.
3. **JS RAG Search capped at 200 chunks (`hybrid-retriever.ts:127`):** Downloads 200 float arrays per query into serverless JS and silently misses chunks >200.
4. **4.5s `ModelRouter` Timeout (`gateway-core.ts:206`):** Prematurely kills valid Gemini tool-calling / vision turns and triggers failover across up to **4 duplicate Gemini entries**.
5. **37 `TOOL_SPECS` Sent Every Turn (`tool-orchestrator.ts`):** Inflates prompt token count and TTFT; non-streaming path skips casual greeting fast-path.
6. **Sequential Backend Loops:** `victor/system/route.ts:23-48` (3 independent queries), `victor/chat/route.ts:1384-1410` (user/assistant/conv writes), `victor/import/route.ts:141` (up to 60 archive files sequentially).
7. **Duplicate Frontend Fetches:** `GET /api/tasks` ×2, `/api/settings/api-keys` ×2, `/api/victor/studio` ×2, un-deduplicated `/api/victor/tools`.
8. **Bundle & Asset Bloat:** Dead `13.9 MB` `apps/web/public/retargeted_animations.glb`, unused `@react-three/drei`, `@react-three/fiber`, `three`, `class-variance-authority`, dead `52 KB` `dashboard-custom.css`, duplicate Google Font `@import` for `Inter`.
9. **Android Resource & Network Issues:** 3 unclosed Ktor `HttpClient(Android)` instances; 30s SSE total request timeout (`ChatRepository.kt:70`); `NetworkMonitor` callback leak (`:34-41`); main-thread `runBlocking` (`SupabaseClient.kt:67-86`); missing WebGL watchdog in `WolfCompanion3DView`.
10. **Desktop Companion:** Single-threaded blocking TCP accept loop (`bridge.rs:235`); per-frame GDI `CreateDIBSection` allocation (`main.rs:510+`); duplicate `pet_bundle_phase35_backup/` (109 files) & 2 old exes & `.chrome-profile`.

---

## 2. Reliability & Serverless Hazards

- **Unawaited Background Writes:** `scheduleAutoMemoryExtraction` `Promise.race` is a 0ms no-op (`chat/route.ts:1277`); `maybeCheckpointConversationSummary` unawaited. Vercel may freeze lambda before writes commit.
- **In-Memory Serverless State:** `gateway-core.ts:275` (rate limit `Map`), `owner-auth.ts:44` (`ephemeralBootstrapCode`), `idempotency-manager.ts:18` (idempotency `Map`), `session-manager.ts:62` (`inMemorySessions`).
- **Race Conditions:** `app_metadata` failed-attempt counters (`login`/`recover`); `messages.sequence_number` read-then-insert (`conversation-manager.ts:140-156`); `authority-engine.ts:144-174` sync/async approval token; `knowledge.tsx:44` uncancelled doc fetch.
- **Error-Handling Gaps:** Command modules ignore `error` from `useVictorQuery` (infinite `"Loading …"`); active `/command` lacks `ErrorBoundary`; `sw.js` returns HTTP **200 OK** on offline errors; `middleware.ts` redirects PWA files to `/login` when unauthenticated.
- **Android Release Signing Blocker:** No release keystore in `apps/android/` — cannot install release-signed APK over debug install without wiping user data.

---

## 3. Security & Privacy Vulnerabilities

| Severity | ID | Vulnerability | Location |
|---|---|---|---|
| **High** | `SEC-01` | Open redirect via unvalidated `next` query param | `apps/web/src/app/api/auth/callback/route.ts:7,13` |
| **High** | `SEC-02` | SSRF via arbitrary `base_url` + unsanitized error leaks (no timeout) | `apps/web/src/app/api/settings/api-keys/test/route.ts:94,115-121,138` |
| **High** | `SEC-03` | No rate limit on 6-digit pairing claim (`POST /api/devices/pair`) | `apps/web/src/app/api/devices/pair/route.ts`, `middleware.ts:65` |
| **High** | `SEC-04` | Symlink escape in `validateSafePath` (missing `fs.realpathSync`) | `apps/windows-agent/src/security.ts:46-75` |
| **High** | `SEC-05` | Self-approval bypass in `serve` mode (`body.approved === true`) | `apps/windows-agent/src/cli.ts:242-254` |
| **High** | `SEC-06` | Default `node` allowlist + weak metachar filter permits `node -e` escape | `apps/windows-agent/src/agent.ts:88`, `security.ts:40` |
| **Medium** | `SEC-07` | Weak non-CSPRNG bridge token (`SystemTime`/PID/splitmix64) | `apps/desktop-companion/src/bridge.rs:76-101` |
| **Medium** | `SEC-08` | Literal `Owner PIN: 1234` + plaintext `localStorage` key storage | `apps/desktop/cockpit.html:264,373,424` |
| **Low** | — | Missing HTTP security headers (`X-Frame-Options`, `CSP`, `X-Content-Type-Options`) | `apps/web/next.config.ts` |
| **Low** | — | Plaintext `pairing.json` (no Windows DPAPI/ACL) | `apps/windows-agent/src/agent.ts:40-43` |
| **Low** | — | `user_api_settings` RLS `FOR ALL USING` lacks explicit `WITH CHECK` | `supabase/migrations/20261119000001` |
