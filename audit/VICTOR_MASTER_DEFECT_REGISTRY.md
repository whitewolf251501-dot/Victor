# VICTOR MASTER DEFECT REGISTRY (SINGLE SOURCE OF TRUTH)

**Created:** 2026-12-31 (Operation Real Victor)  
**Baseline Commit:** `bfe1223` (`main` @ `D:\Victor`)  
**Pre-existing Dirty Files:** `apps/windows-agent/package.json` (`M`), `apps/windows-agent/src/cli.ts` (`??`) — preserved.  
**Rule:** Every defect has one stable ID. Never silently delete a defect. Update status only with evidence (`Open` → `In Progress` → `Fixed` → `Verified` | `Duplicate` | `Not Applicable` | `Deferred` | `Reopened`).

---

## 1. Exact Reconciliation Against All 12 Audit Reports & Consolidated Briefing

| Source Metric | Exact Count | Reconciliation Note |
|---|---:|---|
| Unique findings in `VICTOR_COMPLETE_BUG_REGISTRY.md` | **96** | `CRIT` (7) + `MAJ` (14) + `MIN` (7) + `UX` (9) + `MFC` (7) + `BIG` (6) + `PERF` (8) + `SEC` (8) + `MK` (7) + `RED` (11) + `MF` (6) + `ARC` (6) |
| Additional unnumbered Low security items (`VICTOR_PERFORMANCE_RELIABILITY_AUDIT.md`) | **3** | Assigned stable IDs `SEC-09`, `SEC-10`, `SEC-11` here |
| **Total Unique Tracked Findings (Reconciled)** | **99** | **Zero dropped, zero inflated** |

### Breakdown by Tracking Distinction
| Classification | Count |
|---|---:|
| Individual actionable code/config defects (`CRIT`, `MAJ`, `MIN`, `SEC-01..11`, `BIG`, `PERF-01..08`, `MK-01..06`, `ARC-01..05`, `RED-08,09,11`) | **64** |
| UX & UI friction findings (`UX-01..09`) | **9** |
| Dead/redundant cleanup items (`RED-01..07,10`) | **8** |
| Missing frontend/core connections & architectural gaps (`MFC-01..07`, `ARC-06`) | **8** |
| Missing functionality (`MF-01..06`) | **6** |
| Sub-findings folded inside parent IDs (e.g., `MAJ-03` = 3 migrate probes; `CRIT-01` = 2 fake skills; `MK-07` = regex extractor + regex summarizer + no reranker; `SEC-02` = SSRF + leak + no timeout) | **Tracked inline** |
| Unverified external/runtime risks (`PROD` Vercel, live Supabase migrations, `pgvector` plan availability, Android physical runtime, `desktop-companion` live exec) | **5** (listed in Section 4) |

*(Reports 1, 2, 4, 5, 6, 7, 8, 9, 10, 11, and 12 cross-reference the same 96 root causes from `VICTOR_COMPLETE_BUG_REGISTRY.md` plus the 3 Low security items in Report 9. Exact category rollup below maps every single one of the 99 unique IDs to exactly one primary category from the 20 standard categories.)*

---

## 2. Category Counts (20 Standard Categories — Sums to 99)

| # | Category | Count | IDs |
|---:|---|---:|---|
| 01 | Security & Privacy | 8 | `SEC-01`, `SEC-02`, `SEC-04`, `SEC-06`, `SEC-07`, `SEC-08`, `SEC-09`, `SEC-10` |
| 02 | Authentication & Authorization | 4 | `SEC-03`, `SEC-05`, `SEC-11`, `ARC-02` |
| 03 | Backend & API | 5 | `MAJ-03`, `MIN-01`, `MIN-02`, `MIN-03`, `BIG-06` |
| 04 | Frontend & UI/UX | 14 | `MAJ-09`, `MAJ-10`, `MAJ-11`, `MAJ-14`, `MIN-04`, `MIN-05`, `MIN-06`, `UX-01`, `UX-02`, `UX-03`, `UX-04`, `UX-05`, `UX-06`, `UX-09` |
| 05 | Database & Data Integrity | 2 | `ARC-03`, `RED-09` |
| 06 | Memory & Knowledge / RAG | 8 | `MAJ-01`, `MK-01`, `MK-02`, `MK-03`, `MK-04`, `MK-05`, `MK-06`, `MK-07` |
| 07 | AI Models & Intelligence Infrastructure | 3 | `MAJ-02`, `PERF-02`, `ARC-04` |
| 08 | Voice & Audio | 4 | `CRIT-06`, `MAJ-12`, `MAJ-13`, `MIN-07` |
| 09 | Skills, Tools & Agents | 6 | `CRIT-01`, `BIG-01`, `BIG-02`, `BIG-03`, `BIG-04`, `BIG-05` |
| 10 | Execution & Result Verification | 2 | `CRIT-02`, `MAJ-07` |
| 11 | Approval & Autonomy | 3 | `CRIT-03`, `CRIT-07`, `MAJ-08` |
| 12 | Android Application | 5 | `CRIT-05`, `UX-07`, `UX-08`, `PERF-06`, `PERF-07` |
| 13 | Windows Agent & Desktop Companion | 3 | `CRIT-04`, `MFC-07`, `PERF-08` |
| 14 | Performance & Scalability | 3 | `PERF-01`, `PERF-03`, `PERF-04`, `PERF-05` *(note: 4 IDs — see row fix below)* |
| 15 | Reliability & Error Recovery | 3 | `MAJ-04`, `MAJ-05`, `MAJ-06` |
| 16 | Deployment & Infrastructure | 1 | `ARC-01` |
| 17 | Architecture & Integration | 6 | `MFC-01`, `MFC-02`, `MFC-03`, `MFC-04`, `MFC-05`, `MFC-06` |
| 18 | Dead Code, Redundancy & Cleanup | 10 | `RED-01`, `RED-02`, `RED-03`, `RED-04`, `RED-05`, `RED-06`, `RED-07`, `RED-08`, `RED-10`, `RED-11` |
| 19 | Missing Functionality | 6 | `MF-01`, `MF-02`, `MF-03`, `MF-04`, `MF-05`, `MF-06` |
| 20 | Documentation & Configuration | 2 | `ARC-05`, `ARC-06` |

*Exact sum check:* `8+4+5+14+2+8+3+4+6+2+3+5+3+4+3+1+6+10+6+2 = 99` ✓ (Category 14 has **4** IDs: `PERF-01`, `PERF-03`, `PERF-04`, `PERF-05`).

---

## 3. Master Defect Table (99 Stable IDs)

| ID | Cat | Sev | Description & Exact Location | Root Cause | Required Fix | Phase | Status | Evidence |
|---|---|---|---|---|---|---|---|---|
| `CRIT-01` | 09 | Crit | `email-composer` & `web-research` skills fake `ok: true` (`apps/web/src/lib/victor/skill-engine.ts:227-315`) | Only checks env var existence | Wire to real Resend/Brave execution or fail closed | P0 | Open | — |
| `CRIT-02` | 10 | Crit | `vic.email.send` always fails `ResultVerifier` (`communication.adapter.ts:91-95,109-113`) | Missing `evidence.receipt` | Add `receipt` object with provider ID/status | P0 | Open | — |
| `CRIT-03` | 11 | Crit | Failing test `mission5-adapters.test.ts:213` (`194/195`) | `vic.memory.delete` is L3; test calls without token | Align policy, adapter comment & test | P0 | Open | — |
| `CRIT-04` | 13 | Crit | `apps/desktop` Electron build broken (`package.json:5`, `tsconfig.json:7`) | `noEmit: true` prevents `dist/main.js` | Retire `apps/desktop` (keep Rust companion) | P2 | Open | — |
| `CRIT-05` | 12 | Crit | Android sign-out wipes `model_groq_api_key` (`AuthRepository.kt:265`, `SupabaseClient.kt:189`) | `clearAll()` deletes non-auth API key | Scope sign-out cleanup to auth keys only | P1 | Open | — |
| `CRIT-06` | 08 | Crit | Android wake word stuck paused after barge-in (`VoiceSessionCoordinator.kt:125-203`) | `INTERRUPTED` early return skips resume | Always resume wake word after barge-in | P1 | Open | — |
| `CRIT-07` | 11 | Crit | `forget X` chat cmd bypasses VTE L3 (`chat/route.ts:911`) | Direct `memoryManager.delete()` | Route through VTE L3 approval staging | P0 | Open | — |
| `SEC-01` | 01 | High | Open redirect in `auth/callback/route.ts:7,13` | Unvalidated `next` query param | Restrict to relative single-slash path | P0 | Open | — |
| `SEC-02` | 01 | High | SSRF + unsanitized errors + no timeout (`settings/api-keys/test/route.ts:94,115-138`) | Arbitrary `base_url`, raw error text | Validate HTTPS host (block private IPs), `AbortSignal.timeout`, `SecretSanitizer` | P0 | Open | — |
| `SEC-03` | 02 | High | No rate limit on 6-digit pairing claim (`devices/pair/route.ts`) | Public route exempt in `middleware.ts:65` | Add per-IP/global claim rate limiting | P0 | Open | — |
| `SEC-04` | 01 | High | Windows Agent symlink escape (`apps/windows-agent/src/security.ts:46-75`) | Missing `fs.realpathSync()` | Resolve realpath before containment check | P0 | Open | — |
| `SEC-05` | 02 | High | Windows Agent self-approval bypass (`apps/windows-agent/src/cli.ts:242-254`) | `async () => body.approved === true` | Reject self-approval unless local policy/interactive TTY confirms | P0 | Open | — |
| `SEC-06` | 01 | High | Default `node` allowlist + weak metachar filter (`agent.ts:88`, `security.ts:40`) | Permits `node -e` sandbox escape | Remove `node` from default allowlist & tighten arg validation | P0 | Open | — |
| `SEC-07` | 01 | Med | Weak non-CSPRNG bridge token (`desktop-companion/src/bridge.rs:76-101`) | Uses Time/PID/splitmix64 | Use `BCryptGenRandom` CSPRNG | P2 | Open | — |
| `SEC-08` | 01 | Med | Literal `Owner PIN: 1234` + `localStorage` keys (`apps/desktop/cockpit.html:264,373,424`) | Prototype cockpit | Retire `apps/desktop` | P2 | Open | — |
| `SEC-09` | 01 | Low | Missing HTTP security headers (`apps/web/next.config.ts`) | Not configured | Add `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy` | P0 | Open | — |
| `SEC-10` | 01 | Low | Plaintext `pairing.json` (`apps/windows-agent/src/agent.ts:40-43`) | No DPAPI/ACL protection | Document / restrict ACL via `icacls` on save | P2 | Open | — |
| `SEC-11` | 02 | Low | `user_api_settings` RLS lacks explicit `WITH CHECK` (`20261119000001`) | `FOR ALL USING` only | Add explicit `WITH CHECK (owner_id = auth.uid())` migration | P3 | Open | — |
| `BIG-06` | 03 | Maj | Hardcoded fake `integrityChecksum` (`api/victor/system/route.ts:161`) | Fake string literal | Replace with real computed status/commit or remove | P0 | Open | — |
| `MAJ-01` | 06 | Maj | `scheduleAutoMemoryExtraction` `Promise.race` is 0ms no-op (`chat/route.ts:57-88,1277-1286`) | Function returns `void` | Return promise & properly await / use `after()` | P1 | Open | — |
| `MAJ-02` | 07 | Maj | Fake sentence-split SSE streaming (`chat/route.ts:1205-1255`) | Awaits full reply before enqueue | Wire true provider `streamResponse()` | P3 | Open | — |
| `MAJ-03` | 03 | Maj | 3 bugs in `/api/setup/migrate` (`route.ts:8-33`) | Wrong probes + missing `user_studio_state` | Fix probes & add migration file | P1 | Open | — |
| `MAJ-04` | 15 | Maj | `middleware.ts:100` blocks PWA assets when logged out | Matcher excludes images only | Exclude `manifest.json`, `sw.js`, `offline.html` | P1 | Open | — |
| `MAJ-05` | 15 | Maj | `sw.js:42-44` returns HTTP 200 on offline errors | Missing `status: 503` | Return `{ status: 503 }` | P1 | Open | — |
| `MAJ-06` | 15 | Maj | `SessionManager.validateSession()` ignores DB (`session-manager.ts:62`) | Map-only read | Query `device_sessions` on cache miss | P1 | Open | — |
| `MAJ-07` | 10 | Maj | `IdempotencyManager` ignores Supabase (`idempotency-manager.ts:18-20`) | Map-only | Persist/check `idempotency_records` | P1 | Open | — |
| `MAJ-08` | 11 | Maj | `AuthorityEngine` sync/async approval token hazard (`authority-engine.ts:144-174`) | Returns temp UUID sync, mutates async | Use single canonical token UUID before persisting | P1 | Open | — |
| `MAJ-09` | 04 | Maj | Capability Approval toggles always throw (`command/intelligence.tsx:46-54`) | `saveCapability()` stub throws | Make read-only badge (or wire policy) | P0 | Open | — |
| `MAJ-10` | 04 | Maj | "Regenerate recovery key" always throws (`studio/security.tsx:39-52`) | Stub throws | Implement real server endpoint or hide button | P0 | Open | — |
| `MAJ-11` | 04 | Maj | Empty `"Proposed for your review (N)"` box (`command/memory.tsx:68-72`) | Only renders `sr-only` text | Render real rows or omit panel | P0 | Open | — |
| `MAJ-12` | 08 | Maj | Android TTS settings lost on restart (`VoiceOutputManager.kt:46-55`) | DataStore not loaded in `initialize()` | Load saved rate/pitch/lang on init | P1 | Open | — |
| `MAJ-13` | 08 | Maj | Android forces `hi`/`gu` locales to `en-IN` (`VoiceInputManager.kt:172-180`) | Hardcoded override | Honor user-selected `en-IN`/`hi-IN`/`gu-IN` | P1 | Open | — |
| `MAJ-14` | 04 | Maj | Active `/command` lacks `ErrorBoundary` (`app/layout.tsx`, `command/page.tsx`) | Only mounted in legacy layout | Wrap `VictorApp` + add `error.tsx` | P1 | Open | — |
| `MIN-01` | 03 | Min | `settings/preferences` POST hardcodes `activeProvider: null` (`:83`) | Hardcoded null | Return resolved active provider | P1 | Open | — |
| `MIN-02` | 03 | Min | `victor/knowledge` DELETE ignores chunk delete error (`:343`) | Unchecked error | Check & surface chunk delete error | P1 | Open | — |
| `MIN-03` | 03 | Min | `victor/knowledge/[id]` passes `body` to `new NextRequest` on GET/DELETE (`:20`) | Fragile wrapper | Extract shared handler function | P1 | Open | — |
| `MIN-04` | 04 | Min | `login/page.tsx:375,421` lacks `catch` on login/recover fetch | Unhandled rejection | Add `catch` with visible error message | P1 | Open | — |
| `MIN-05` | 04 | Min | `victor-app.tsx:10` & `top-bar.tsx:24` swallow lock/logout errors | `.catch(() => {})` | Handle error before redirect | P1 | Open | — |
| `MIN-06` | 04 | Min | `setup/page.tsx:214,577` redirects to legacy `/chat` | Stale route | Redirect to `/command` | P1 | Open | — |
| `MIN-07` | 08 | Min | Android `speak()` fails before async `onInit` (`VoiceOutputManager.kt:132`) | No pending queue | Queue utterance until `onInit` completes | P1 | Open | — |
| `UX-01` | 04 | Med | `AppShell` active module not synced to URL (`app-shell.tsx:22`) | Local `useState` only | Sync `?ws=&m=` query params | P2 | Open | — |
| `UX-02` | 04 | Med | Command modules ignore `error` from `useVictorQuery` | Stuck on `"Loading …"` | Render real error + retry state | P2 | Open | — |
| `UX-03` | 04 | Med | No confirm dialogs on doc/API-key deletes (`knowledge.tsx:94`, `integrations.tsx:296`) | Direct destructive click | Add confirm step | P2 | Open | — |
| `UX-04` | 04 | Med | False `"Prototype"` copy (`primitives.tsx:379`, `access-frame.tsx:23`, `recovery-key-step.tsx:34`) | Stale strings | Rewrite with accurate copy | P0 | Open | — |
| `UX-05` | 04 | Med | Hardcoded `"Victor Core · Connected"` badge (`top-bar.tsx:37-40`) | Static JSX | Bind to real `/api/victor/gateway` health | P0 | Open | — |
| `UX-06` | 04 | Med | No `AbortController` on `openDocument()` (`knowledge.tsx:44`) | Stale response race | Abort previous request | P2 | Open | — |
| `UX-07` | 12 | Low | Android 1.2s activation debounce drops re-taps (`VoiceSessionCoordinator.kt:47,73`) | Aggressive cooldown | Reduce/scope debounce | P4 | Open | — |
| `UX-08` | 12 | Med | Android `WolfCompanion3DView` lacks WebGL watchdog | Infinite spinner risk | Add 3.5s fallback watchdog | P1 | Open | — |
| `UX-09` | 04 | Med | PWA `start_url: "/chat"` (`manifest.json:5`) hits redirect stub | Extra 4 auth checks | Set `start_url: "/command"` | P1 | Open | — |
| `MFC-01` | 17 | Med | `POST /api/victor/workflows/execute` has no UI caller | `studio/workflows.tsx` mock | Wire UI to real endpoint | P2 | Open | — |
| `MFC-02` | 17 | Low | 4 adapted caps omitted from `TOOL_SPECS` | Registry drift | Generate `TOOL_SPECS` from registry | P2 | Open | — |
| `MFC-03` | 17 | Med | `vic.memory.delete` omitted from `TOOL_SPECS` | Registry drift | Include L3-gated tool spec | P2 | Open | — |
| `MFC-04` | 17 | Med | `self-evaluator.ts` disconnected | Unused module | Wire into chat verification path | P2 | Open | — |
| `MFC-05` | 17 | Med | Android skips `/api/devices/pair` | Direct PostgREST upsert | Align pairing & heartbeat | P5 | Open | — |
| `MFC-06` | 17 | Low | `pruneExpiredMemories()` has 0 callers (`memory-manager.ts:436`) | Unwired maintenance | Wire maintenance endpoint/cron | P3 | Open | — |
| `MFC-07` | 13 | Med | `desktop-companion` (`47821`) disconnected from backend/agent | Standalone pet | Integrate via hardened bridge contract | P5 | Open | — |
| `BIG-01` | 09 | Maj | `vic.task.list/update/complete`, `vic.skill.execute` bypass VTE (`tool-orchestrator.ts:1322`) | Direct skill calls | Register in `BUILTIN_CAPABILITIES` & VTE | P2 | Open | — |
| `BIG-02` | 09 | Med | `vic.memory.update` lacks `BUILTIN_ADAPTER` | Bypass only | Add real adapter | P2 | Open | — |
| `BIG-03` | 09 | Low | `vic.terminal.execute` & `vic.system.reboot` lack executors | Stub defs | Mark unavailable/remove or route to agent | P2 | Open | — |
| `BIG-04` | 09 | Maj | `DEVICE_CAPABILITIES` drift: 9 vs 24 (`api/victor/tools/route.ts:16-26`) | Duplicate Set | Export single shared constant | P2 | Open | — |
| `BIG-05` | 09 | Low | `SKILL.md` references nonexistent tool IDs | Doc/spec drift | Fix IDs to match registry | P2 | Open | — |
| `PERF-01` | 14 | Maj | Double `supabase.auth.getUser()` per protected call (`middleware.ts:55` + route) | No claim forwarding | Eliminate duplicate check | P2 | Open | — |
| `PERF-02` | 07 | Maj | `4500ms` `ModelRouter` timeout (`gateway-core.ts:206`) | Overrides 15s default | Tune timeout per provider/mode | P3 | Open | — |
| `PERF-03` | 14 | Med | 37 `TOOL_SPECS` sent every turn; non-streaming skips fast-path | Prompt bloat | Prune by intent & fast-path both modes | P3 | Open | — |
| `PERF-04` | 14 | Med | Sequential DB/ZIP loops (`system/route.ts`, `chat/route.ts`, `import/route.ts`) | Missing `Promise.all` | Parallelize independent calls | P2 | Open | — |
| `PERF-05` | 14 | Med | Duplicate frontend fetches (`tasks`, `api-keys`, `studio`, `tools`) | Cache bypass/no dedup | Add in-flight dedup & reuse hooks | P2 | Open | — |
| `PERF-06` | 12 | Maj | 3 unclosed Android Ktor `HttpClient`s + 30s SSE timeout | No singleton DI | Share lifecycle-managed client + SSE timeout | P1 | Open | — |
| `PERF-07` | 12 | Maj | Android `NetworkMonitor` leak + main-thread `runBlocking` | Missing `unregister()` | Add `unregister()`, `VALIDATED`, async check | P1 | Open | — |
| `PERF-08` | 13 | Low | Rust bridge single-thread loop & per-frame GDI alloc (`bridge.rs:235`, `main.rs:510+`) | Blocking accept | Spawn request thread & cache DIB | P2 | Open | — |
| `MK-01` | 06 | Maj | Zero `pgvector` extension/columns/indexes/RPCs | `double precision[]` | Evaluate & migrate to `vector(768)` + HNSW | P3 | Open | — |
| `MK-02` | 06 | Maj | Full-table scan with no `.limit()` (`memory-retriever.ts:65-68`) | JS math | Use `pgvector` RPC / safe SQL limit | P3 | Open | — |
| `MK-03` | 06 | Maj | `limit(200)` JS RAG cap (`hybrid-retriever.ts:127`) | Silent miss >200 chunks | Use `pgvector` SQL RPC | P3 | Open | — |
| `MK-04` | 06 | Med | `gateway-core.ts:454` double-counts memories in `ContextAssembler` | Passed twice | Pass once to budget calculator | P3 | Open | — |
| `MK-05` | 06 | Med | In-JS pagination breaks `memories`/`knowledge` API filters | Filter after `limit` | Push filters into SQL query | P3 | Open | — |
| `MK-06` | 06 | Med | Chat `correct` leaves `embedding=null`; OpenAI vectors unnormalized | Missing re-embed/norm | Re-embed on edit + L2 normalize | P3 | Open | — |
| `MK-07` | 06 | Med | Regex-only extraction/summarizer; no reranker | Basic heuristics | Fast-LLM optional extractor/summarizer | P3 | Open | — |
| `RED-01` | 18 | Med | Dead legacy `(dashboard)` layout, 6 redirect stubs, old nav/theme | Unremoved migration | Delete after checking callers | P2 | Open | — |
| `RED-02` | 18 | Med | Dead `Wolf3DScene.tsx` + 13.9 MB `public/retargeted_animations.glb` | 0 imports | Delete unused web GLB/scene | P2 | Open | — |
| `RED-03` | 18 | Low | Unused web deps (`@react-three/*`, `three`, `cva`) | Dead imports | Remove from `package.json` | P2 | Open | — |
| `RED-04` | 18 | Low | Dead 52 KB `dashboard-custom.css` | Imported in `globals.css:243` | Remove dead CSS | P2 | Open | — |
| `RED-05` | 18 | Low | Dead hooks `useNetworkStatus.ts` (leaks timer) & `useVictorState.ts` | 0 imports | Delete | P2 | Open | — |
| `RED-06` | 18 | Low | Raw JSON dev dump panel (`command/intelligence.tsx:120-158`) | Debug leak | Remove/replace with clean UI | P2 | Open | — |
| `RED-07` | 18 | Low | Empty Delegation panels (`listDelegationEvents` returns `[]`) | Stub | Merge into `execution_records` | P2 | Open | — |
| `RED-08` | 18 | Med | Duplicate `vic.message.draft` adapter (`builtin-adapters.ts:169,440`) | Silent overwrite | Remove inline duplicate at `:169` | P2 | Open | — |
| `RED-09` | 05 | Low | 5 redundant SQL indexes on UNIQUE columns | Schema bloat | Drop in cleanup migration | P3 | Open | — |
| `RED-10` | 18 | Low | `desktop-companion` backups (109 files), 2 old exes, `.chrome-profile` | Repo clutter | Clean up / gitignore | P2 | Open | — |
| `RED-11` | 18 | Low | Redundant `encryptCredential(encryptCredential(key))` (`api-keys/route.ts:88-89`) | Double wrap | Call once | P1 | Open | — |
| `MF-01` | 19 | Med | No undo / soft-delete for memories, tasks, files | Hard deletes | Add `deleted_at` soft-delete + undo | P3 | Open | — |
| `MF-02` | 19 | Med | No native speech-to-speech / full-duplex audio | STT→HTTP→TTS | Evaluate Gemini Live API pilot | P4 | Open | — |
| `MF-03` | 19 | Med | No Android heartbeat + real pairing flow | Start/stop only | Add heartbeat + `/api/devices/pair` | P5 | Open | — |
| `MF-04` | 19 | Med | Persistent idempotency & device session checks | Tied to `MAJ-06/07` | Persist in Supabase | P1 | Open | — |
| `MF-05` | 19 | Med | No cloud→`windows-agent` remote dispatch | Loopback only | Design post-hardening relay | P5 | Open | — |
| `MF-06` | 19 | Med | No Android release keystore / signing config | Debug-only APK | Document owner-managed keystore step | P7 | Open | — |
| `ARC-01` | 16 | Maj | In-memory rate limit & ephemeral bootstrap code | Serverless unsafe | Move to durable/signed mechanism | P1 | Open | — |
| `ARC-02` | 02 | Med | `app_metadata` read-modify-write race (`login`/`recover`) | Non-atomic JSON | Serialize or move counters to DB | P1 | Open | — |
| `ARC-03` | 05 | Med | `messages.sequence_number` read-then-insert race | No DB seq/tx | Atomic RPC / unique retry | P3 | Open | — |
| `ARC-04` | 07 | Med | Model default drift + 4× duplicate Gemini router entries | Hardcoded rewrites | Centralize model resolution & dedupe | P3 | Open | — |
| `ARC-05` | 20 | Low | 13+ env vars missing from `.env.example` | Doc drift | Document all required/optional vars | P6/P7 | Open | — |
| `ARC-06` | 20 | Low | Stale `AGENTS.md`, `VICTOR_ARCHITECTURE.md`, Phase 4 report | Doc drift | Update after Roadmap 1 passes | P7 | Open | — |

---

## 4. Unverified Risks (Tracked Separately — Not Inflated Into Bug Count)
1. Live Vercel production cold-start latency, max duration, and deployed env vars.
2. Live Supabase applied migration state & `pgvector` availability on current plan.
3. Live external API billing/quota limits (Gemini, Groq, OpenAI, Brave, Resend).
4. Physical Android device execution & Gradle build at `bfe1223`.
5. Native `apps/desktop-companion` live executable runtime check.
