# VICTOR COMPLETE BUG & DEFECT REGISTRY (DEDUPLICATED)

**HEAD Inspected:** `bfe1223` (`D:\Victor`)  
**Rule:** One unique ID per root cause. Downstream symptoms reference the parent ID and are NOT double-counted.

## Summary Counts
| Category | Prefix | Count |
|---|---|---:|
| Critical Bugs | `CRIT` | 7 |
| Major Bugs | `MAJ` | 14 |
| Minor Bugs | `MIN` | 7 |
| UX Friction Issues | `UX` | 9 |
| Missing Frontend Connections | `MFC` | 7 |
| Backend Integration Gaps | `BIG` | 6 |
| Performance Issues | `PERF` | 8 |
| Security Issues | `SEC` | 8 |
| Memory & Knowledge Failures | `MK` | 7 |
| Redundant / Meaningless Elements | `RED` | 11 |
| Missing Functionality | `MF` | 6 |
| Architectural Inconsistencies | `ARC` | 6 |
| **TOTAL UNIQUE CONFIRMED FINDINGS** | | **96** |

---

## 1. Critical Bugs (`CRIT-01` to `CRIT-07`)

| ID | Finding | Exact Location | Root Cause & Impact | Recommended Fix |
|---|---|---|---|---|
| `CRIT-01` | `email-composer` & `web-research` skills fake `ok: true` completion | `apps/web/src/lib/victor/skill-engine.ts:227-277` | Only checks `RESEND_API_KEY`/`BRAVE_SEARCH_API_KEY` env var existence; returns `status: 'completed'` without calling Resend or Brave. Violates honesty rule. | Wire directly to `executeEmailSend` / `executeWebSearch` or fail closed as `not_implemented`. |
| `CRIT-02` | Real `vic.email.send` always fails `ResultVerifier` | `packages/core/src/capabilities/adapters/communication.adapter.ts:91-95,109-113` vs `vte/result-verifier.ts:38-49` | Adapter omits `evidence.receipt`; `ResultVerifier` rejects any `external_receipt` lacking non-empty `receipt`. Email sends externally, then reports `VERIFICATION_FAILED`. | Populate `evidence.receipt = { providerId, status }`. |
| `CRIT-03` | Failing unit test at HEAD (`194/195`) | `packages/core/test/vte/mission5-adapters.test.ts:213` | `vic.memory.delete` is L3 in `builtin-capabilities.ts:144`, but test invokes without approval token expecting `success === true`. | Align policy (soft-delete L2 vs strict L3) and update test + adapter comment. |
| `CRIT-04` | `apps/desktop` Electron build completely broken | `apps/desktop/package.json:5`, `tsconfig.json:7` | `main` points to `dist/main.js`, but `tsconfig.json` has `"noEmit": true` and no `dist/` exists. App cannot launch. | Remove `noEmit` or point `main` to `main.js` (or retire in favor of `desktop-companion`). |
| `CRIT-05` | Android sign-out wipes Groq API key | `apps/android/.../AuthRepository.kt:265`, `SupabaseClient.kt:189`, `ModelConfigManager.kt:15,34` | `clearAll()` wipes `model_groq_api_key` from `SecureCredentialStore`, while `KEY_GROQ_SYNCED` stays `true` in separate DataStore. | Scope session cleanup to auth keys only; never delete user API keys on sign-out. |
| `CRIT-06` | Android wake word permanently stuck paused after barge-in | `apps/android/.../VoiceSessionCoordinator.kt:125-128,191-203` | `interruptSpeech()` stops TTS & sets `INTERRUPTED`; `onSpeakingFinished()` returns early without resuming wake word. | Always invoke `onResumeWakeWordRequested` on barge-in completion. |
| `CRIT-07` | `forget X` chat command bypasses VTE L3 delete gate | `apps/web/src/app/api/victor/chat/route.ts:911` | Direct `memoryManager.delete()` hard-deletes top match immediately with no L3 approval, contradicting `vic.memory.delete` L3 policy. | Route through `AuthorityEngine` L3 staging or implement reversible soft-delete. |

---

## 2. Major Bugs (`MAJ-01` to `MAJ-14`)

| ID | Finding | Exact Location | Root Cause & Impact |
|---|---|---|---|
| `MAJ-01` | `scheduleAutoMemoryExtraction` `Promise.race` is a 0ms no-op | `apps/web/src/app/api/victor/chat/route.ts:57-88,1277-1286` | Function returns `void` (unawaited IIFE); `Promise.race([undefined, timer])` resolves immediately, leaving dangling timer & risking serverless kill before DB write. |
| `MAJ-02` | Fake SSE streaming on non-greeting chat | `apps/web/src/app/api/victor/chat/route.ts:1205-1255` | Awaits full `runToolOrchestratedChat()` completion, then splits string by sentence in a synchronous loop. Zero true token streaming. |
| `MAJ-03` | 3 bugs in `/api/setup/migrate` | `apps/web/src/app/api/setup/migrate/route.ts:8-33` | Probes wrong table names (`device_pairing_codes` vs `device_pairing_requests`, `task_plans` vs `plans`), omits `20261225000001_user_studio_state.sql`. |
| `MAJ-04` | `middleware.ts` blocks PWA files when unauthenticated | `apps/web/src/middleware.ts:100` | `matcher` excludes images/`.glb` only; `/manifest.json`, `/sw.js`, `/offline.html` redirect to `/login`. |
| `MAJ-05` | `sw.js` returns HTTP 200 on offline API error responses | `apps/web/public/sw.js:42-44` | `new Response(JSON.stringify({error:...}))` omits `status: 503`, tricking callers into treating offline errors as OK. |
| `MAJ-06` | `SessionManager.validateSession()` ignores Supabase | `packages/core/src/access/session-manager.ts:62` | Writes to `device_sessions` on create, only checks `inMemorySessions` Map on validate. Breaks on restart/revoke. |
| `MAJ-07` | `IdempotencyManager` ignores Supabase | `packages/core/src/vte/idempotency-manager.ts:18-20` | Accepts `supabase` param, never queries/writes DB; Map-only. Duplicate executions possible across serverless instances. |
| `MAJ-08` | `AuthorityEngine.evaluateOperation` sync/async token hazard | `packages/core/src/vte/authority-engine.ts:144-174` | Returns `tempToken = randomUUID()` synchronously while `approvalManager.createApproval()` generates a different UUID and mutates `result.approvalToken` later. |
| `MAJ-09` | Capability Approval toggles unconditionally throw | `apps/web/src/components/victor/command/intelligence.tsx:46-54` → `live-service.ts:539-541` | Interactive UI toggle calls `saveCapability()` which always throws an error. |
| `MAJ-10` | "Regenerate recovery key" button unconditionally throws | `apps/web/src/components/victor/studio/security.tsx:39-52` → `live-service.ts:113-115` | Button calls stub that always throws. |
| `MAJ-11` | Empty `"Proposed for your review (N)"` box | `apps/web/src/components/victor/command/memory.tsx:68-72` | Renders `<Panel>` containing only `<p className="sr-only">`. |
| `MAJ-12` | Android TTS settings lost on restart | `apps/android/.../VoiceOutputManager.kt:46-55` | `initialize()` never loads persisted `TTS_RATE_KEY`, `TTS_PITCH_KEY`, or `TTS_LANG_KEY` from DataStore. |
| `MAJ-13` | Android forces `hi`/`gu` system locales to `en-IN` | `apps/android/.../VoiceInputManager.kt:172-180` | Hardcoded mapping overrides Hindi/Gujarati STT to `en-IN` with no user selector. |
| `MAJ-14` | Active `/command` has zero `ErrorBoundary` | `apps/web/src/app/layout.tsx`, `app/command/page.tsx` | `ErrorBoundary.tsx` is only mounted in legacy `app/(dashboard)/layout.tsx:66`. |

---

## 3. Minor Bugs (`MIN-01` to `MIN-07`)

| ID | Finding | Exact Location |
|---|---|---|
| `MIN-01` | `settings/preferences` POST hardcodes `activeProvider: null` | `apps/web/src/app/api/settings/preferences/route.ts:83` |
| `MIN-02` | `victor/knowledge` DELETE ignores chunk deletion error | `apps/web/src/app/api/victor/knowledge/route.ts:343` |
| `MIN-03` | `victor/knowledge/[id]` passes `body: request.body` to `new NextRequest` on GET/DELETE | `apps/web/src/app/api/victor/knowledge/[id]/route.ts:20` |
| `MIN-04` | `login/page.tsx` lacks `catch` block on network errors in login/recover submit | `apps/web/src/app/(auth)/login/page.tsx:375,421` |
| `MIN-05` | `victor-app.tsx:10` & `top-bar.tsx:24` swallow lock/logout errors and redirect anyway | `apps/web/src/components/victor/victor-app.tsx:10`, `shell/top-bar.tsx:24` |
| `MIN-06` | `setup/page.tsx` redirects to legacy `/chat` instead of `/command` | `apps/web/src/app/setup/page.tsx:214,577` |
| `MIN-07` | Android `speak()` fails immediately if called before async `onInit` finishes | `apps/android/.../VoiceOutputManager.kt:132` |

---

## 4. UX Friction Issues (`UX-01` to `UX-09`)

| ID | Finding | Exact Location |
|---|---|---|
| `UX-01` | `AppShell` navigation state not synced to URL (Refresh/Back resets to Overview) | `apps/web/src/components/victor/shell/app-shell.tsx:22` |
| `UX-02` | Command modules ignore `error` from `useVictorQuery` — stuck on `"Loading …"` forever | `command/{overview,my-day,tasks,memory,knowledge,intelligence,devices,agent-operations,chat}.tsx` |
| `UX-03` | Destructive doc/API-key deletes have zero confirmation dialogs | `command/knowledge.tsx:94`, `studio/integrations.tsx:296` |
| `UX-04` | Leftover `"Prototype access only"` / `"Saved on this screen"` strings mislead owner | `primitives.tsx:379`, `access-frame.tsx:23`, `recovery-key-step.tsx:34-38` |
| `UX-05` | Hardcoded `"Victor Core · Connected"` badge lies when offline/down | `apps/web/src/components/victor/shell/top-bar.tsx:37-40` |
| `UX-06` | No `AbortController` on doc switch in `knowledge.tsx:44` (stale doc overwrite race) | `apps/web/src/components/victor/command/knowledge.tsx:44` |
| `UX-07` | Android 1.2s activation debounce drops quick re-taps | `apps/android/.../VoiceSessionCoordinator.kt:47,73` |
| `UX-08` | Android chat 3D view lacks watchdog timeout (spinner hangs if WebGL stalls) | `apps/android/.../WolfCompanion3DView.kt` |
| `UX-09` | PWA `start_url: "/chat"` hits legacy redirect stub (4 auth checks + DB query) | `apps/web/public/manifest.json:5` |

---

## 5. Missing Frontend Connections (`MFC-01` to `MFC-07`)

| ID | Backend / Core Feature | Gap |
|---|---|---|
| `MFC-01` | `POST /api/victor/workflows/execute` | Real DAG workflow executor exists; `studio/workflows.tsx` is a mock builder that never calls it. |
| `MFC-02` | `vic.conversation.read`, `vic.conversation.create`, `vic.device.status`, `vic.search.prepare` | Registered & adapted in `@victor/core`, omitted from LLM `TOOL_SPECS`. |
| `MFC-03` | `vic.memory.delete` | Adapted in `@victor/core` (L3), omitted from `TOOL_SPECS`. |
| `MFC-04` | `packages/core/src/intelligence/self-evaluator.ts` | Anti-hallucination guard never wired into `chat/route.ts` or `tool-orchestrator.ts`. |
| `MFC-05` | `POST /api/devices/pair` | Android bypasses pairing protocol via direct Supabase `devices` upsert. |
| `MFC-06` | `memoryManager.pruneExpiredMemories()` | Implemented at `memory-manager.ts:436`, zero callers. |
| `MFC-07` | `apps/desktop-companion` (`127.0.0.1:47821`) | Zero connection to web, Android, Supabase, or `windows-agent`. |

---

## 6. Backend Integration Gaps (`BIG-01` to `BIG-06`)

| ID | Finding | Exact Location |
|---|---|---|
| `BIG-01` | `vic.task.list`, `vic.task.update`, `vic.task.complete`, `vic.skill.execute` bypass `BUILTIN_CAPABILITIES` & `AuthorityEngine` | `tool-orchestrator.ts:1322` |
| `BIG-02` | `vic.memory.update` lacks adapter in `BUILTIN_ADAPTERS` (`CapabilityInvoker` returns `NOT_IMPLEMENTED`) | `builtin-adapters.ts` |
| `BIG-03` | `vic.terminal.execute` & `vic.system.reboot` registered as L3 with zero executors | `builtin-capabilities.ts` |
| `BIG-04` | `DEVICE_CAPABILITIES` drift: **9** in `/api/victor/tools/route.ts:16-26` vs **24** in `chat/route.ts` | `apps/web/src/app/api/victor/tools/route.ts:16-26` |
| `BIG-05` | `SKILL.md` references nonexistent IDs (`vic.knowledge.ingest`, `vic.knowledge.search`, `vic.task.create`) | `skills/*/SKILL.md` |
| `BIG-06` | Hardcoded fake `integrityChecksum: 'sha256-verified-release-v1.0.0'` | `apps/web/src/app/api/victor/system/route.ts:161` |

---

## 7. Performance Issues (`PERF-01` to `PERF-08`)

| ID | Finding | Exact Location | Measurement / Basis |
|---|---|---|---|
| `PERF-01` | Double `supabase.auth.getUser()` on every protected API call (4× on legacy redirects) | `middleware.ts:55` + route handlers | Code-verified (2× sequential auth RTT) |
| `PERF-02` | `4500ms` ModelRouter timeout kills valid Gemini tool/vision turns | `apps/web/src/lib/victor/gateway-core.ts:206` | Code-verified (overrides 15s default) |
| `PERF-03` | 37 full `TOOL_SPECS` sent on every non-casual turn; non-streaming skips fast-path | `tool-orchestrator.ts`, `gateway-core.ts:363` | Code-verified token/latency bloat |
| `PERF-04` | Sequential DB queries in `victor/system` (3×), `victor/chat` saves, `victor/import` (up to 60 files) | `system/route.ts:23-48`, `chat/route.ts:1384-1410`, `import/route.ts:141` | Code-verified |
| `PERF-05` | Duplicate frontend fetches (`GET /api/tasks`, `/api/settings/api-keys`, `/api/victor/studio`, `/api/victor/tools`) | `live-service.ts:227,282,476-607`, `integrations.tsx:89`, `tools-skills.tsx:46` | Code-verified |
| `PERF-06` | Android 3 separate unclosed Ktor `HttpClient(Android)` + 30s SSE total timeout | `ChatRepository.kt:60,70`, `AuthRepository.kt:54`, `MemoriesViewModel.kt:38` | Code-verified |
| `PERF-07` | Android `NetworkMonitor` callback leak + main-thread `runBlocking` | `NetworkMonitor.kt:34-41`, `SupabaseClient.kt:67-86` | Code-verified |
| `PERF-08` | Desktop-companion single-threaded blocking accept loop & per-frame GDI alloc | `apps/desktop-companion/src/bridge.rs:235`, `main.rs:510+` | Code-verified |

---

## 8. Security Issues (`SEC-01` to `SEC-08`)

| ID | Finding | Exact Location | Severity |
|---|---|---|---|
| `SEC-01` | Open redirect via unvalidated `next` query param | `apps/web/src/app/api/auth/callback/route.ts:7,13` | High |
| `SEC-02` | SSRF + unsanitized error body leak in API key test route (no timeout) | `apps/web/src/app/api/settings/api-keys/test/route.ts:94,115-121,138` | High |
| `SEC-03` | No rate limiting on 6-digit pairing claim (`POST /api/devices/pair`) | `apps/web/src/app/api/devices/pair/route.ts`, `middleware.ts:65` | High |
| `SEC-04` | Symlink escape in Windows Agent `validateSafePath` (no `fs.realpathSync`) | `apps/windows-agent/src/security.ts:46-75` | High |
| `SEC-05` | Self-approval bypass in Windows Agent `serve` (`body.approved === true`) | `apps/windows-agent/src/cli.ts:242-254` | High |
| `SEC-06` | `node` allowed by default + weak `SHELL_METACHAR_RE` allows `node -e` sandbox escape | `apps/windows-agent/src/agent.ts:88`, `security.ts:40` | High |
| `SEC-07` | Weak non-CSPRNG bridge token (`SystemTime`/PID/splitmix64) | `apps/desktop-companion/src/bridge.rs:76-101` | Medium |
| `SEC-08` | Hardcoded literal `Owner PIN: 1234` + plaintext `localStorage` key storage in Electron | `apps/desktop/cockpit.html:264,373,424` | Medium |

---

## 9. Memory & Knowledge Failures (`MK-01` to `MK-07`)

| ID | Finding | Exact Location |
|---|---|---|
| `MK-01` | No `pgvector` extension/columns/indexes/SQL RPCs anywhere in Supabase migrations | `supabase/migrations/20261201000001_embedding_vectors.sql` |
| `MK-02` | Full table scan with NO `.limit()` on `memories` retrieval in JS | `packages/core/src/memory/memory-retriever.ts:65-68` |
| `MK-03` | `HybridRetriever` fetches `limit(200)` chunks only — silent miss past 200 chunks | `packages/core/src/memory/hybrid-retriever.ts:127` |
| `MK-04` | `gateway-core.ts:454` double-counts `combinedContext` inside `ContextAssembler` budget | `apps/web/src/lib/victor/gateway-core.ts:454` |
| `MK-05` | In-JS pagination breaks `GET /api/victor/memories` & `GET /api/victor/knowledge` filters | `memories/route.ts:72-95`, `knowledge/route.ts:86-92` |
| `MK-06` | Chat `correct` clears embedding without re-embedding; OpenAI embeddings unnormalized | `memory-manager.ts:242`, `embedding-service.ts` |
| `MK-07` | Regex-only `MemoryExtractor` & `ConversationSummarizer`; no LLM extraction or reranker | `memory-extractor.ts`, `conversation-summarizer.ts` |

---

## 10. Redundant / Meaningless / Dead Elements (`RED-01` to `RED-11`)

| ID | Element | Location |
|---|---|---|
| `RED-01` | Dead legacy `(dashboard)` layout + 6 redirect stubs + `sidebar`/`mobile-nav`/`RadialCommandMenu`/`StudioThemeProvider` | `apps/web/src/app/(dashboard)/**`, `components/navigation/**` |
| `RED-02` | Dead `Wolf3DScene.tsx` + 13.9 MB `public/retargeted_animations.glb` | `apps/web/src/components/victor/Wolf3DScene.tsx`, `apps/web/public/` |
| `RED-03` | Unused npm deps: `@react-three/drei`, `@react-three/fiber`, `class-variance-authority`, `three` | `apps/web/package.json` |
| `RED-04` | Dead 52 KB legacy CSS `dashboard-custom.css` | `apps/web/src/app/dashboard-custom.css` (`globals.css:243`) |
| `RED-05` | Dead hooks `useNetworkStatus.ts` (leaks timer!) & `useVictorState.ts` | `apps/web/src/hooks/` |
| `RED-06` | Raw JSON dump developer panel in `command/intelligence.tsx:120-158` | `apps/web/src/components/victor/command/intelligence.tsx` |
| `RED-07` | Empty "Delegation activity/log" panels (`listDelegationEvents` returns `[]`) | `command/overview.tsx:218`, `agent-operations.tsx:76` |
| `RED-08` | Duplicate `vic.message.draft` adapter silently overwritten | `packages/core/src/capabilities/builtin-adapters.ts:169,440` |
| `RED-09` | 5 redundant SQL indexes duplicating `UNIQUE` constraints | `supabase/migrations/` |
| `RED-10` | Duplicate `pet_bundle_phase35_backup/` (109 files), 2 old exes, `.chrome-profile` | `apps/desktop-companion/` |
| `RED-11` | Redundant `encryptCredential(encryptCredential(key))` call | `apps/web/src/app/api/settings/api-keys/route.ts:88-89` |

---

## 11. Missing Functionality (`MF-01` to `MF-06`)

| ID | Missing Capability | Impact |
|---|---|---|
| `MF-01` | Undo / soft-delete / rollback for memory, task, and file writes | Permanent irreversible loss on accidental delete/overwrite |
| `MF-02` | True bidirectional audio / native speech-to-speech / full-duplex barge-in | High-latency STT→HTTP→LLM→TTS loop |
| `MF-03` | Persistent Android device heartbeat + pairing flow | Presence goes stale silently if row deleted or offline |
| `MF-04` | Persistent `IdempotencyManager` & `device_sessions` validation | Serverless instances lack replay/revocation consistency |
| `MF-05` | Real remote dispatch/polling between cloud Victor & `windows-agent` | Windows agent can only run manually via local CLI/loopback |
| `MF-06` | Android release keystore & release signing config | Cannot ship release-signed APK over debug install without wiping data |

---

## 12. Architectural Inconsistencies (`ARC-01` to `ARC-06`)

| ID | Inconsistency | Exact Location |
|---|---|---|
| `ARC-01` | In-memory rate limit & ephemeral bootstrap code in serverless routes | `gateway-core.ts:275`, `owner-auth.ts:44` |
| `ARC-02` | `app_metadata` read-modify-write race on failed login/recovery counters | `auth/owner/login/route.ts`, `recover/route.ts` |
| `ARC-03` | `messages.sequence_number` read-then-insert race (no DB sequence/transaction) | `conversation-manager.ts:140-156` |
| `ARC-04` | Model default drift (`gemini-3.5-flash` vs `gemini-3.5-flash-lite`) + 4× duplicate Gemini entries in router | `active-provider/route.ts:21,41`, `gateway-core.ts:88,174-205` |
| `ARC-05` | 13+ env vars used in code missing from root `.env.example` | `.env.example` vs `process.env.*` |
| `ARC-06` | Stale `AGENTS.md`, `VICTOR_ARCHITECTURE.md`, and `PHASE_4_FINAL_RELEASE_REPORT.md` vs HEAD reality | Root markdown docs |
