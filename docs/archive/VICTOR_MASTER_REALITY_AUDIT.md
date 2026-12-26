# VICTOR NOCTIS — MASTER PROJECT REALITY AUDIT

**Audit Date:** 2026-12-07  
**Repository:** `D:\Victor` (`main` @ commit `8a91658`)  
**Audit Method:** Direct static inspection of source code, SQL migrations, build/package configs, binary GLB inspection, live HTTP endpoint probes, ADB probe, and uncached test/type-check/lint/build/Gradle execution. Zero existing files were modified during this audit.

---

## Status Taxonomy

Every feature in this audit is classified strictly using the following definitions:

| Status | Definition |
|---|---|
| **OPERATIONAL AND TESTED** | Verified running end-to-end against real dependencies / runtime with passing automated or live verification at `HEAD`. |
| **BUILDABLE BUT UNVERIFIED** | Code compiles/builds cleanly in the workspace, backed by unit tests (often with mocks) or static checks, but live runtime / physical hardware / E2E integration is unverified at `HEAD`. |
| **IMPLEMENTED** | Source code exists and looks structurally complete, but is either not wired end-to-end, bypassed, or blocked from building/running by another component. |
| **PARTIALLY IMPLEMENTED** | Core pieces exist, but significant gaps, contract mismatches, missing modes/endpoints, or half-wired flows remain. |
| **NOT IMPLEMENTED** | Absent from the actual codebase (despite documentation, UI labels, or plans). |
| **BLOCKED** | Cannot build, test, or verify at `HEAD` due to a hard blocker (compilation failure, missing hardware/ADB, unconfigured deployment). |

---

## 1. Executive Summary

Victor Noctis has a substantial, well-structured TypeScript monorepo (`@victor/shared`, `@victor/core`, `@victor/web`), a rich Kotlin/Jetpack Compose Android codebase (`apps/android`), 10 Supabase Postgres SQL migrations, and an experimental Electron desktop companion (`apps/desktop`). However, **earlier November/December 2026 ledger claims (`COMPLETION_LEDGER.md`, `AGENTS.md`) of "100% verified implementation across all 8 systems" and "Android 29/29 + APK PASS" do not match the reality of `HEAD` (`8a91658`)**:

1. **Android Build Is Currently Broken (`BLOCKED`)**: `apps/android/app/src/main/java/com/velmora/vic/overlay/WolfOverlay3DView.kt` contains two unresolved Git merge conflict blocks (`<<<<<<< Updated upstream` / `=======` / `>>>>>>> Stashed changes`, lines 158–197 and 218–329). Running `.\gradlew.bat testDebugUnitTest --no-daemon` fails during `:app:compileDebugKotlin` with 27 compiler errors. No APK or Android unit test suite can compile at `HEAD`.
2. **No Physical Device Connected (`BLOCKED`)**: `adb devices -l` returned 0 attached devices, so no Android runtime behavior (VoiceInteractionService, overlay gestures, Vosk wake word, MediaProjection, Accessibility, or `DeviceActionExecutor`) could be verified on hardware.
3. **Web/Core Monorepo Builds & Unit Tests Pass, With Zero Live/E2E Integration Coverage**:
   - `npm run type-check`: PASS (3/3 TS packages).
   - `npm run lint`: PASS (0 errors, 2 `react-hooks/exhaustive-deps` warnings).
   - `npm run build`: PASS (4/4 workspace packages, 25/25 Next.js App Router routes).
   - `@victor/core` uncached `npx --yes tsx --test test/**/*.test.ts`: **158/158 passing across 23 suites** — **100% using in-memory/mocked Supabase clients and mock providers** (`apps/web` has 0 automated tests).
4. **Live Hosted Deployment Split-Brain**:
   - `https://web-kappa-three-yxcipefm7j.vercel.app/api/victor/gateway` (configured in `apps/android/local.properties` `VIC_WEB_API_URL`) is **live** and enforces authentication (`HTTP 401 Unauthorized` unauthenticated).
   - `https://victor-noctis.vercel.app/api/victor/gateway` (the hardcoded fallback in `VicConfig.kt` line 40) is **misconfigured/uninitialized** — `middleware.ts` redirects it (`HTTP 200`) to `/setup` HTML because `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` are missing on that deployment.
5. **Broken UI-to-API Contracts & Unwired Features**:
   - `/dashboard` Integrations tab uses mismatched JSON keys (`d.keys`, `apiKey`, `modelName`, `data.ok`, `DELETE ?provider=...`) vs `/api/settings/api-keys` (`providers`, `api_key`, `model_override`, `DELETE` JSON body, `data.success`), rendering saved keys invisible and breaking save/test/delete on `/dashboard` (while `/settings` matches the API contract).
   - Default Gemini model across backend and UI was changed to `'gemini-3.5-flash'` (`gemini.provider.ts`, `gateway-core.ts`, `settings/page.tsx`, `dashboard/page.tsx`, `api-keys/test/route.ts`), which is inconsistent with `OrbitNavigation.tsx` (`Gemini 2.0 Flash`) and `BLOCKER_LEDGER.md`.
   - `/chat` (`apps/web/src/app/(dashboard)/chat/page.tsx`) does **not** use SSE streaming, does **not** render Approve/Deny UI for `pendingAction`, and its `History ☰` button toggles `showConvDrawer` which is never rendered in JSX.
   - **Victor Control Studio**, **radial navigation** on web, **Simple vs Advanced modes**, and **Prompts / Skills / Agents / Workflows UI configuration** are **NOT IMPLEMENTED** in the live app. Several unused `Frontend preview` demo files (`workspace-shell.tsx`, `dashboard-home.tsx`, etc.) exist in `apps/web/src/components/dashboard/` but are orphaned and unrouted.
6. **3D Asset Reality**: `retargeted_animations.glb` (13.9 MB, duplicated 5× across the repo) is a **low-poly (1,457 vertices) full-body humanoid/biped rig (66 joints, 178 animations)** — NOT a quadruped wolf mesh (`wolf.glb` is byte-identical to `retargeted_animations.glb`). All 20 mapped animation clip names exist in the GLB.

---

## 2. Domain-by-Domain Audit & Feature Classification

### 2.1 Architecture

| Component | Status | Reality & Evidence |
|---|---|---|
| `@victor/shared` contracts & domain types | **OPERATIONAL AND TESTED** (build/types) | `packages/shared/src/index.ts`, `contracts/*.ts`, `types/*.ts` compile cleanly and are imported by `@victor/core` and `@victor/web`. |
| `@victor/core` unified core modules | **BUILDABLE BUT UNVERIFIED** (158 mocked unit tests) | Exports `VictorCore`, `ModelRouter`, `MemoryManager`, `HybridRetriever`, `KnowledgeIngestor`, `ContextAssembler`, `ConversationManager`, `CapabilityRegistry`, `CapabilityInvoker`, `AuthorityEngine`, `WorkflowOrchestrator`, etc. (`packages/core/src/index.ts`). |
| Core-to-Web API (`@victor/web`) wiring | **PARTIALLY IMPLEMENTED** | `/api/victor/chat/route.ts` uses `gateway-core.ts` (`resolveModelRouter`, `assembleIntelligenceContext`, `persistMessageSafe`) + `AuthorityEngine` + `CapabilityInvoker`, **bypassing `VictorCore` class** (`victor-core.ts`), `TaskPlanner`, `WorkflowOrchestrator`, `ConversationSummarizer`, `AccessGuard`, and `LocalAgentAuthenticator`. |
| Living Companion (Web) | **BUILDABLE BUT UNVERIFIED** | `Wolf3DCompanion` / `Wolf3DScene` (`/chat`) and `VictorWolf` (`/dashboard`) render Three.js GLB + WebGL with `WolfAvatar` 2D SVG fallback. |
| Living Companion (Android) | **BLOCKED** | `VictorOverlayService.kt` + `WolfOverlay3DView.kt` + `WolfCompanion3DView.kt`. **Blocked by merge conflicts in `WolfOverlay3DView.kt`** and 0 ADB devices. |
| Command Centre (`/dashboard` & Android `ControlDeckScreen`) | **PARTIALLY IMPLEMENTED** | `/dashboard` (`apps/web/src/app/(dashboard)/dashboard/page.tsx`) implements 12 tabs backed by live API routes, but Integrations CRUD/test and `created_at` memory timestamps have schema mismatches; `ControlDeckScreen.kt` embeds `/dashboard` via WebView. |
| Victor Control Studio | **NOT IMPLEMENTED** | No Control Studio route, layout, or studio mode exists anywhere in `apps/web` or `apps/android`. |
| Unused Preview Scaffold (`components/dashboard/*-page.tsx`) | **IMPLEMENTED (ORPHANED)** | `workspace-shell.tsx`, `dashboard-home.tsx`, `tasks-page.tsx`, `tools-page.tsx`, `memory-page.tsx`, `files-page.tsx`, `research-page.tsx`, `settings-page.tsx`, `chat-page.tsx` are unimported demo scaffolds (`"This is a frontend preview"`). |
| Electron Desktop Companion (`apps/desktop`) | **IMPLEMENTED (STANDALONE)** | `apps/desktop/main.js`, `index.html`, `cockpit.html`, `package.json`, `tsconfig.json`. Not in `package-lock.json` (triggers Turbo transitive closure warning). Connects only as standalone Electron shell, not integrated with `@victor/core` or auth. |

### 2.2 Backend and AI

| Feature | Status | Reality & Evidence |
|---|---|---|
| Supabase connectivity & env config | **PARTIALLY IMPLEMENTED** | Local `.env.local` has `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`. Live host `seaicpwexrhauggyvsjl.supabase.co` responds (`HTTP 401` without `apikey` on `/auth/v1/health`). Live Vercel `web-kappa-three-yxcipefm7j.vercel.app` is configured (`401` from auth middleware); fallback `victor-noctis.vercel.app` is unconfigured (`200` redirect to `/setup`). |
| Authentication (Cookie + Bearer JWT) | **BUILDABLE BUT UNVERIFIED** | `middleware.ts` and `gateway-core.ts` `authenticateRequest()` support both Supabase session cookies and `Authorization: Bearer <jwt>`. Login UI (`/login`) supports password + magic link without dev backdoors. **Gap:** `/api/devices`, `/api/devices/[id]`, `/api/plans`, `/api/tasks`, `/api/victor/profile`, `/api/settings/active-provider` still call `supabase.auth.getUser()` directly instead of `authenticateRequest()`, breaking Bearer-only clients on those routes. |
| Database schema & migrations | **IMPLEMENTED** | 10 migration SQL files (`00000000000000_init.sql` through `20261201000001_embedding_vectors.sql`) define `profiles`, `devices`, `conversations`, `messages`, `memories`, `tasks`, `operations`, `pending_approvals`, `audit_log`, `idempotency_records`, `execution_records`, `device_pairing_requests`, `device_sessions`, `knowledge_documents`, `knowledge_chunks`, `conversation_summaries`, `plans`, `plan_steps`, `user_api_settings` with RLS. Embeddings use `double precision[]` rather than `pgvector`. Live DB schema state against remote Supabase was not directly queried (no `DATABASE_URL` / CLI link run). |
| `/api/setup/migrate` | **PARTIALLY IMPLEMENTED** | Requires `authenticateRequest()` (good), and executes SQL via `postgres` or `/pg/query` when credentials are supplied (`POST`). However, `GET /api/setup/migrate` reports `applied: exists` solely by checking if the `.sql` files exist on disk (`fs.existsSync`), **not** by querying Postgres `schema_migrations`! |
| Memory CRUD & retrieval | **BUILDABLE BUT UNVERIFIED** | `MemoryManager` + `retrieveRelevantMemories` + `/api/victor/memories` + `/api/victor/memories/[id]` implement real Supabase queries, secret scrubbing (`SecretSanitizer`), optional vector embeddings, and hybrid keyword + cosine + importance + recency scoring. Auto-extraction runs fire-and-forget in `/api/victor/chat` (lines 946–972). Tested only with mocked Supabase. |
| RAG ingestion & retrieval | **BUILDABLE BUT UNVERIFIED** | `KnowledgeIngestor` (`chunkText` 500 chars / 100 overlap, SHA-256 deduplication, `MultiProviderEmbeddingService` with `gemini-embedding-001` or OpenAI `/embeddings`) + `HybridRetriever` (0.4 keyword + 0.6 cosine) + `/api/victor/knowledge` + RAG injection via `assembleIntelligenceContext()` in `/api/victor/chat`. Tested only with mocks. |
| AI Gateway & Model Routing | **PARTIALLY IMPLEMENTED** | `resolveModelRouter()` loads `user_api_settings` (active + secondary providers) with env fallback (`GROQ_API_KEY`, `GEMINI_API_KEY`, `OPENAI_API_KEY`), using `GeminiProvider` and `OpenAICompatibleProvider`. **Risk:** Default Gemini model is hardcoded to `'gemini-3.5-flash'` in `gemini.provider.ts:41`, `gateway-core.ts:88,152`, `system/route.ts:87`, `api-keys/test/route.ts:52`, `active-provider/route.ts:24,34`. |
| Streaming (SSE) | **PARTIALLY IMPLEMENTED** | Backend `/api/victor/chat` supports SSE (`stream: true` or `Accept: text/event-stream`, lines 781–850). **Gaps:** (1) `GeminiProvider.streamResponse` (`gemini.provider.ts:145-156`) ignores `imageAttachment`; (2) `ModelRouter.streamResponse` cannot handle `imageAttachment`; (3) Neither web `/chat` (`chat/page.tsx`), web `/dashboard`, nor Android (`ChatRepository.kt`) actually sends `stream: true` or parses SSE chunks! |
| Conversation history & continuity | **BUILDABLE BUT UNVERIFIED** | `/api/victor/conversations`, `/api/victor/conversations/[id]`, `ConversationManager` (monotonic `sequence_number` with fallback in `persistMessageSafe`). Android `ChatRepository` & `ChatViewModel` load/resume conversations. Web `/chat` `History ☰` drawer state is broken (never rendered). |
| HTTPS, CORS & Laptop/ADB Independence | **PARTIALLY IMPLEMENTED** | `web-kappa-three-yxcipefm7j.vercel.app` serves HTTPS. CORS headers (`Access-Control-Allow-Origin: *`) are present **only** on `/api/victor/gateway/route.ts`, **not** on `/api/victor/chat`, `/api/victor/memories`, or other `/api/*` routes. Android `local.properties` sets `VIC_WEB_API_URL=https://web-kappa-three-yxcipefm7j.vercel.app` (no ADB required), **but** `VicConfig.kt:40` hardcodes broken fallback `https://victor-noctis.vercel.app`, and `ControlDeckScreen.kt:189` error copy still instructs `adb reverse tcp:3000 tcp:3000`. |

### 2.3 Android (`apps/android`)

> **Global Blocker:** All Android source features below are **`BLOCKED`** from compiling or producing an APK at `HEAD` (`8a91658`) due to unresolved merge conflicts in `WolfOverlay3DView.kt`, and **`BLOCKED`** from runtime verification due to 0 attached ADB devices.

| Feature | Status | Reality & Evidence |
|---|---|---|
| Build & App Config | **BLOCKED** | `app/build.gradle.kts` (`com.velmora.vic`, `minSdk 26`, `targetSdk 34`, Vosk `0.3.47`, Supabase-kt `2.4.0`, Ktor `2.3.10`). Fails `:app:compileDebugKotlin` at `WolfOverlay3DView.kt:158`. |
| `VoiceInteractionService` & Default Assistant | **BLOCKED** (Implemented in source) | `VictorVoiceInteractionService.kt`, `VictorVoiceInteractionSessionService.kt` (`VictorVoiceSession`), `VictorRecognitionService.kt`, `VictorAssistantActivity.kt`, `AssistantRoleHelper.kt`, `AssistantInvocationRouter.kt`, and `AndroidManifest.xml` (`BIND_VOICE_INTERACTION`, `ASSIST`, `VOICE_COMMAND`, `assistant_service_config.xml`) are implemented in Kotlin, uncompiled at `HEAD` and unverified on hardware. |
| Companion Floating Overlay (`VictorOverlayService`) | **BLOCKED** (Broken at `HEAD`) | `VictorOverlayService.kt` implements `TYPE_APPLICATION_OVERLAY` FGS (`specialUse`), drag persistence, 5-button radial arc menu (`MIC`, `VISION`, `CHAT`, `DECK`, `HIDE`), approval banner (`APPROVE`/`DENY`), sleep timer, screen-off pause. **Broken** because its child view `WolfOverlay3DView.kt` has git conflict markers. |
| Single / Double Tap & Long Press Interactions | **BLOCKED** (Implemented in source) | `VictorOverlayService.kt:540-558`: `onSingleTapConfirmed` wakes sleeping wolf or toggles quick actions + radial arc menu; `onDoubleTap` opens `MainActivity` route `"deck"`; `onLongPress` scales wolf `1.12x`. Unverified on device. |
| Background Operation & Boot/HyperOS Reliability | **BLOCKED** (Implemented in source) | `VictorBootReceiver.kt`, `HyperOsHelper.kt`, `VictorProactiveReceiver.kt`, `ScreenProjectionForegroundService.kt` (`mediaProjection`), `WakeWordForegroundService.kt` (`microphone`). Declared in `AndroidManifest.xml`. Unverified on physical MIUI/HyperOS hardware. |
| Offline Wake-Word Detection ("Hey Victor") | **BLOCKED** (Implemented in source) | `WakeWordEngine.kt` uses Vosk `Model` + `Recognizer` + `AudioRecord` (16kHz PCM) with RMS energy pre-gate (`WakeWordDetectorParser.kt`) and `WakeWordForegroundService.kt`. Requires runtime download of 40–50MB `vosk-model-small-en-in-0.4.zip` from `alphacephei.com` via `WakeWordModelManager.kt` (no model bundled in APK). |
| Microphone Permissions & Voice Input/Output | **BLOCKED** (Implemented in source) | `VoiceInputManager.kt` checks `RECORD_AUDIO`, wraps `SpeechRecognizer` with 1.5s silence auto-submit and `VoiceSessionCoordinator` debounce/barge-in; `VoiceOutputManager.kt` wraps `TextToSpeech` with audio focus and persisted rate/pitch/lang. |
| Backend Connectivity without ADB | **PARTIALLY IMPLEMENTED / BLOCKED** | `local.properties` sets `VIC_WEB_API_URL=https://web-kappa-three-yxcipefm7j.vercel.app` and `network_security_config.xml` restricts cleartext to `localhost`/`127.0.0.1`/`10.0.2.2`. `ChatRepository` and `MemoriesViewModel` use Bearer JWT + refresh retry. Blocked from building/running by `WolfOverlay3DView.kt`. |
| Device Action Execution (`DeviceActionExecutor`) | **BLOCKED** (Implemented with policy drift) | Implements real Android handlers for `vic.device.info`, `vic.app.launch`, `vic.call.make`, `vic.message.send`, `vic.message.draft`, `vic.reminder.set`, `vic.file.write`, `vic.notification.send`, `vic.screen.interact`. **Policy Drift:** `DeviceExecutionPolicy.L3_CAPABILITIES` omits `vic.app.launch` (which is L3 in `builtin-capabilities.ts`) and `OfflineDirectiveFallback.kt` auto-executes `vic.app.launch` offline without approval! |

### 2.4 VTE and Tools

| Feature | Status | Reality & Evidence |
|---|---|---|
| Authority Engine (L0–L4) & Capability Registry | **BUILDABLE BUT UNVERIFIED** | 25 capabilities defined in `packages/core/src/capabilities/builtin-capabilities.ts` (note: docs say 19, actual array has **25** capabilities: 5 L0, 3 L1, 6 L2, 7 L3, 4 L4). `AuthorityEngine` enforces L0–L4, scope checks, payload SHA-256 hashing, and `ExecutionStateMachine`. |
| Approval Mechanism & Replay Protection | **PARTIALLY IMPLEMENTED** | `ApprovalManager` binds `payloadHash`, enforces 300s TTL, owner check, tamper detection, and single-use `consumed_at`. **Vulnerability:** In `ApprovalManager.consumeInSupabase` (`approval-manager.ts:360-364`) and `chat/route.ts:518-522`, `consumed_at` is checked via `SELECT` then set via `UPDATE` without `.is('consumed_at', null)` in the `UPDATE` predicate — leaving a TOCTOU race condition under concurrent requests in Supabase mode. |
| `vic.device.info` | **BLOCKED** (Implemented in Android) | Server `chat/route.ts` dispatches `device_info` envelope (`DEVICE_EXECUTION_CAPABILITIES`); Android `DeviceActionExecutor.executeDeviceInfo` reads `BatteryManager`, `StatFs`, `ConnectivityManager` and reports receipt to `/api/victor/tools/receipt`. Blocked at compile/device level. |
| `vic.reminder.set` | **BLOCKED** (Implemented in Android) | Dispatched as `set_reminder` envelope; Android `DeviceActionExecutor.executeSetReminder` launches `AlarmClock.ACTION_SET_ALARM` (when time parsed) or `CalendarContract.Events.CONTENT_URI` insert intent. Blocked at compile/device level. |
| `vic.screen.interact` | **BLOCKED** (Implemented in Android) | L3 approval-gated; dispatched as `screen_interact`; Android `DeviceActionExecutor.executeScreenInteract` delegates `tap`/`type`/`home`/`back`/`recents` to `VictorAccessibilityService.instance`. Blocked at compile/device level. |
| Server Builtin Adapters (`BUILTIN_ADAPTERS`) | **BUILDABLE BUT UNVERIFIED** | 11 server adapters (`vic.memory.read`, `vic.conversation.read`, `vic.device.status`, `vic.capability.list`, `vic.message.draft`, `vic.search.prepare`, `vic.task.plan`, `vic.memory.write`, `vic.memory.delete`, `vic.conversation.create`, `vic.web.search`) in `builtin-adapters.ts`. |
| Missing Server/Local Adapters (`vic.terminal.execute`, `vic.system.reboot`) | **NOT IMPLEMENTED** (Registered only) | Registered as L3 in `builtin-capabilities.ts` (lines 207–227), but have **no** adapter in `BUILTIN_ADAPTERS`, **no** intent detector in `chat/route.ts`, and **no** handler in `DeviceActionExecutor.kt`. |
| Tool Execution Receipt & Audit Logging | **PARTIALLY IMPLEMENTED** | `/api/victor/tools/receipt` enforces `verified === true` before marking `succeeded`. **Gaps:** (1) `AuthorityEngine.logAudit` (`authority-engine.ts:577-586`) sanitizes `params` into an unused variable `sanitizedParams` and never persists params; (2) `audit_log` RLS denies authenticated inserts, so audit writes silently fail unless `SUPABASE_SERVICE_ROLE_KEY` is present; (3) `chat/route.ts:860-893` (when LLM output triggers `modelActionIntent`) does not set `pendingAction` or `actionPayload`. |

### 2.5 Frontend

| Feature | Status | Reality & Evidence |
|---|---|---|
| Living Companion (Web) | **BUILDABLE BUT UNVERIFIED** | Rendered in `/chat` (`Wolf3DCompanion` + `Wolf3DScene`) and `/dashboard` (`VictorWolf`). |
| Command Centre (`/dashboard`) | **PARTIALLY IMPLEMENTED** | 12-section HUD (`command`, `intelligence`, `conversations`, `memory`, `knowledge`, `database`, `tools`, `security`, `integrations`, `settings`, `health`, `maintenance`). **Bugs:** Integrations tab mismatches `/api/settings/api-keys` request/response schemas; Memory tab reads `m.created_at` instead of `m.createdAt`; Desktop `Sidebar` hash links (`/dashboard#tasks`, `#files`, `#research`, `#tools`) do not switch tabs and 3 of those sections do not exist. |
| Victor Control Studio | **NOT IMPLEMENTED** | No Control Studio route or page exists. |
| Shared Design System | **PARTIALLY IMPLEMENTED** | Dark military HUD theme (`#070b12` / `#0a0a0f` / `#20caff` cyan) is applied consistently in live pages, but CSS/component library is duplicated between `workspace-ui.tsx`, `dashboard/workspace-ui.tsx`, `globals.css`, and `dashboard-custom.css`. |
| Landscape Android / Laptop Adaptability | **PARTIALLY IMPLEMENTED** | `dashboard/layout.tsx` and `sidebar.tsx` hide mobile bottom nav / desktop sidebar on `max-h-[500px]`, and `ControlDeckScreen.kt` locks `SCREEN_ORIENTATION_SENSOR_LANDSCAPE`. Live responsive verification on physical phone not performed. |
| Radial Navigation | **PARTIALLY IMPLEMENTED** | **Android Overlay:** Real 5-button radial arc menu (`MIC`, `VISION`, `CHAT`, `DECK`, `HIDE` at `-160°` to `-20°`) exists in `VictorOverlayService.kt:360-454`. **Web:** `OrbitNavigation.tsx` is a horizontal scrollable card strip ("Holographic Orbit Carousel"), **not** a radial navigation menu. |
| Simple and Advanced Modes | **NOT IMPLEMENTED** | No Simple/Advanced mode state, toggle, or view separation exists in web or Android. |
| Prompts / Memory / RAG / Skills / Agents / Workflows Config | **PARTIALLY IMPLEMENTED** | **Memory & RAG:** Implemented in `/memories` and `/dashboard` Memory/Knowledge tabs. **Prompts:** Only a free-text custom prompt box in Android `SettingsScreen.kt` (`PersonalityConfigManager`); no web prompt/version editor UI. **Skills, Agents, Workflows UI config:** **NOT IMPLEMENTED** (only backend `WorkflowOrchestrator`/`PlanGraph` library classes exist in `@victor/core`, unused by any API or UI). |

### 2.6 3D Character

| Aspect | Status | Reality & Evidence |
|---|---|---|
| Existing GLB Assets | **IMPLEMENTED (NON-WOLF RIG)** | Identical `13,902,920`-byte GLB file exists in 5 places: `retargeted_animations.glb`, `apps/web/public/retargeted_animations.glb`, `apps/web/public/models/wolf.glb`, `apps/desktop/retargeted_animations.glb`, `apps/android/app/src/main/assets/models/retargeted_animations.glb`. Note `wolf.glb` is a byte-identical copy, not a separate wolf model. |
| Full-Body Completeness & Rigging | **IMPLEMENTED** | Binary inspection of `retargeted_animations.glb`: 1 mesh, 1 primitive, **1,457 vertices**, 1 material, 70 nodes, 1 skin with **66 joints** (`root`, `pelvis`, `spine_01..03`, `neck_01`, `head`, arms/hands/fingers, `thigh_l/r`, `foot_l/r`). Full-body biped humanoid skeleton (`bbox [-0.26,-0.48,-0.26]` to `[0.27,0.47,0.26]`); **no tail/quadruped wolf bones**. |
| Animation Clips | **IMPLEMENTED** | **178 animation clips** embedded. All 20 mapped state clips (`Idle_A`, `Idle_Subtle`, `Idle_FoldArms`, `Sleeping`, `Rest_Pose`, `LayToIdle`, `Idle_Listening`, `Idle_Talking`, `Meditate`, `Greeting`, `Head_Nod`, `Walk`, `Dance_Simple`, `Consume`, `Victory`, `Victory_Fist_Pump`, `Cheer_One_arm`, `Dizzy`, `Angry`, `Confused`) verified present in the GLB. |
| Runtime Rendering (Web) | **BUILDABLE BUT UNVERIFIED** | `VictorWolf.tsx` & `Wolf3DScene.tsx` use vanilla `THREE.WebGLRenderer` + `GLTFLoader`. (`@react-three/fiber` and `@react-three/drei` are in `apps/web/package.json` but unused.) |
| Android Integration | **BLOCKED** | Local `three.module.js`, `three.core.js`, `GLTFLoader.js`, `wolf_scene.html`, and `retargeted_animations.glb` are bundled in `apps/android/app/src/main/assets/` and served via `VictorLocalAssetClient`. `WolfCompanion3DView.kt` (Chat) is clean, **but `WolfOverlay3DView.kt` (Overlay) has unresolved merge conflicts breaking compilation**. |
| Performance & Asset Limitations | **PARTIALLY IMPLEMENTED** | 13.9 MB uncompressed GLB (`extensionsUsed: []`, 7.18 MB bin + ~6.7 MB JSON for 178 clips) duplicated 5× (~69.5 MB in workspace, +13.9 MB in APK assets). `wolf_scene.html` throttles FPS (`45` active / `24` idle / `12` sleeping / `paused` on screen-off) to protect mobile battery, unverified on device. |

---

## 3. Verified Completed Features

> **Strict Classification:** Features passing build/type-check/unit tests with mocks are classified **BUILDABLE BUT UNVERIFIED**. Only checks verified directly against live endpoints or static/binary invariants are marked **OPERATIONAL AND TESTED**.

- **OPERATIONAL AND TESTED**
  - Monorepo TypeScript compilation (`@victor/shared`, `@victor/core`, `@victor/web`) — `npm run type-check` exit 0.
  - Monorepo ESLint (`@victor/web`) — `npm run lint` exit 0 (0 errors, 2 hook warnings).
  - Monorepo production build (`@victor/shared`, `@victor/core`, `@victor/desktop`, `@victor/web`) — `npm run build` exit 0, 25/25 Next.js routes built.
  - Live hosted API gateway at `https://web-kappa-three-yxcipefm7j.vercel.app/api/victor/gateway` — verified online and enforcing auth (`HTTP 401` on unauthenticated `GET`).
  - Live Supabase host `https://seaicpwexrhauggyvsjl.supabase.co` — verified online and reachable (`HTTP 401` on unauthenticated `/auth/v1/health`).
  - Bundled 3D GLB integrity (`retargeted_animations.glb`) — verified 1,457 vertices, 66-joint full-body rig, 178 animations including all 20 mapped companion states.

- **BUILDABLE BUT UNVERIFIED**
  - `@victor/core` business logic & unit test suites (`158/158` passing in `23` suites using in-memory/mocked Supabase & model providers):
    - `VictorCore`, `IntentClassifier`, `ModelRouter`, `GeminiProvider`, `OpenAICompatibleProvider`, `personality.ts`
    - `MemoryManager`, `MemoryExtractor`, `HybridRetriever`, `KnowledgeIngestor`, `MultiProviderEmbeddingService`
    - `ConversationManager`, `ContextAssembler`, `ConversationSummarizer`
    - `CapabilityRegistry`, `CapabilityInvoker`, `SchemaValidator`, `BUILTIN_CAPABILITIES`, `BUILTIN_ADAPTERS`, `web-search.adapter.ts`
    - `AuthorityEngine`, `ApprovalManager`, `IdempotencyManager`, `ExecutionStateMachine`, `ResultVerifier`, `SecretSanitizer`, `LocalAgentAuthenticator`
    - `PlanGraph`, `RetryClassifier`, `TaskPlanner`, `WorkflowOrchestrator`
    - `DeviceRegistry`, `PairingProtocol`, `SessionManager`, `AccessGuard`, `RealtimeAuthorizer`
    - `CompanionStateController`
  - Next.js Web Routes & Auth-Protected APIs (compile cleanly in `next build`; live authenticated E2E execution not run):
    - `/login` (`apps/web/src/app/(auth)/login/page.tsx`) & `/setup` (`apps/web/src/app/setup/page.tsx`)
    - `/memories` (`apps/web/src/app/(dashboard)/memories/page.tsx`) & `/api/victor/memories`, `/api/victor/memories/[id]`
    - `/settings` (`apps/web/src/app/(dashboard)/settings/page.tsx`) & `/api/settings/api-keys`, `/api/settings/api-keys/test`, `/api/settings/preferences`
    - `/api/victor/chat`, `/api/victor/gateway`, `/api/victor/knowledge`, `/api/victor/conversations`, `/api/victor/conversations/[id]`, `/api/victor/tools`, `/api/victor/tools/receipt`, `/api/victor/system`
    - PWA manifest (`apps/web/public/manifest.json`) & offline service worker (`apps/web/public/sw.js`).

---

## 4. Partially Implemented Features

1. **Command Centre (`/dashboard` — `apps/web/src/app/(dashboard)/dashboard/page.tsx`)**:
   - Integrations tab reads `d.keys`, sends `{ provider, apiKey, modelName, isActive }`, checks `data.ok`, and sends `DELETE ?provider=...`, whereas `/api/settings/api-keys` & `/api/settings/api-keys/test` use `{ providers }`, `{ provider, api_key, model_override, is_active }`, `{ success }`, and `DELETE` JSON body `{ provider }`.
   - Memory Bank list renders `m.created_at` instead of `m.createdAt` (camelCase from `MemoryManager`), falling back to `'Stored'`.
   - Voice language (`en-IN` / `en-US` / `gu-IN`) and `companionScale` settings save to `user_metadata`, but `/dashboard` does not pass `lang` to `useVoiceInput`/`useVoiceOutput` or `companionScale` to `VictorWolf`.
   - `Sidebar.tsx` links to `/dashboard#tasks`, `#files`, `#research`, `#tools`, but `dashboard/page.tsx` ignores URL hashes and has no `tasks`, `files`, or `research` sections.
2. **Web Chat (`/chat` — `apps/web/src/app/(dashboard)/chat/page.tsx`)**:
   - Real chat works non-streamed, but does **not** use SSE streaming (`stream: true`), does **not** render Approve/Deny UI for `pendingAction`, and `History ☰` toggles `showConvDrawer` with no drawer UI rendered.
3. **SSE Streaming & Multimodal Vision (`gemini.provider.ts`, `model-router.ts`, `chat/route.ts`)**:
   - Backend SSE exists, but `GeminiProvider.streamResponse` drops `imageAttachment`, and neither web nor Android clients consume SSE.
4. **VTE Approval Replay & Audit Persistence (`approval-manager.ts`, `authority-engine.ts`, `chat/route.ts`)**:
   - `consumeInSupabase` performs non-atomic `SELECT` then `UPDATE` without `.is('consumed_at', null)` in the `UPDATE`.
   - `AuthorityEngine.logAudit` discards `sanitizedParams` and silently fails without `SUPABASE_SERVICE_ROLE_KEY`.
   - LLM-inferred `modelActionIntent` in `chat/route.ts:860-893` omits `pendingAction` and `actionPayload`.
5. **Bearer Token Support Across Auxiliary Routes**:
   - `/api/victor/*` and `/api/settings/api-keys*` + `/api/settings/preferences` use `authenticateRequest()` (cookies + Bearer), whereas `/api/devices`, `/api/devices/[id]`, `/api/devices/pair`, `/api/plans`, `/api/tasks`, `/api/victor/profile`, `/api/settings/active-provider` only check cookies via `supabase.auth.getUser()`.
6. **CORS Policy**:
   - Only `/api/victor/gateway` sets CORS headers (`Access-Control-Allow-Origin: *`); `/api/victor/chat` and all other `/api/*` routes do not.
7. **Database Migration Status Check (`GET /api/setup/migrate`)**:
   - Reports `"applied"` based on local `.sql` file existence rather than inspecting live Postgres state.
8. **Offline vs Online Capability Authority Consistency**:
   - `OfflineDirectiveFallback.kt` and `DeviceExecutionPolicy` classify `vic.app.launch` as L2 (no approval needed), contradicting `builtin-capabilities.ts` (`authorityLevel: 3`).
9. **Android Settings Provider UI (`SettingsScreen.kt`)**:
   - Native Android settings only expose Groq (`openai/gpt-oss-120b`); Gemini/OpenAI/Brave must be configured via Web or embedded `ControlDeckScreen` WebView.
10. **Deployment URL Fallback (`VicConfig.kt`)**:
    - `local.properties` sets `https://web-kappa-three-yxcipefm7j.vercel.app`, while `VicConfig.kt:40` hardcodes broken `https://victor-noctis.vercel.app`.

---

## 5. Unimplemented Features

1. **Victor Control Studio** (`NOT IMPLEMENTED`): No route, shell, or studio workspace exists.
2. **Simple and Advanced Modes** (`NOT IMPLEMENTED`): No mode toggle or simplified/advanced UI views exist in web or Android.
3. **Web Radial Navigation** (`NOT IMPLEMENTED`): `OrbitNavigation.tsx` is a horizontal card carousel; radial arc navigation exists only in Android's `VictorOverlayService.kt`.
4. **Skills, Agents, and Workflows UI & Live Execution** (`NOT IMPLEMENTED`): `WorkflowOrchestrator`, `TaskPlanner`, and `PlanGraph` exist as tested library classes in `@victor/core`, and `/api/plans` inserts a bare `draft` row, but no API executes multi-step plans and no UI configures skills, agents, prompts/versions, or workflows.
5. **`vic.terminal.execute` & `vic.system.reboot` Executors** (`NOT IMPLEMENTED`): Declared in `BUILTIN_CAPABILITIES`, but have no server adapter, no desktop/local agent daemon wired, and no Android handler.
6. **Automated Web & E2E Integration Tests** (`NOT IMPLEMENTED`): `@victor/web` has no `test` script or test suite; no live Supabase/Gemini/browser E2E test suite exists in the repo.
7. **Quadruped / Dedicated Wolf 3D Model** (`NOT IMPLEMENTED`): `wolf.glb` is identical to `retargeted_animations.glb` (a 66-joint humanoid rig).

---

## 6. Broken Features and Blockers

| ID | Severity | Status | Component & Location | Exact Observed Failure |
|---|---|---|---|---|
| **BLK-A1** | **P0** | **BLOCKED** | `apps/android/.../overlay/WolfOverlay3DView.kt:158-197, 218-329` | Unresolved git conflict markers (`<<<<<<< Updated upstream`, `=======`, `>>>>>>> Stashed changes`) committed in `8a91658`. Fails `:app:compileDebugKotlin` with 27 errors (`GRADLE_TEST_EXIT=1`). Blocks APK builds and all 29 Android unit tests. |
| **BLK-A2** | **P0** | **BLOCKED** | ADB / Physical Hardware | `adb devices -l` returned 0 attached devices. All Android runtime services (`VoiceInteractionService`, overlay, Vosk wake word, MediaProjection, Accessibility, `DeviceActionExecutor`) are unverified on hardware. |
| **BLK-W1** | **P1** | **BROKEN** | `apps/web/src/app/(dashboard)/dashboard/page.tsx:264-406` | `/dashboard` Integrations panel uses wrong JSON keys (`d.keys`, `apiKey`, `modelName`, `data.ok`, `DELETE ?provider=...`) against `/api/settings/api-keys` (`providers`, `api_key`, `model_override`, `DELETE` JSON body, `data.success`). Saved keys never display; save/test/delete fail from `/dashboard`. |
| **BLK-W2** | **P1** | **BROKEN** | `apps/web/src/app/(dashboard)/chat/page.tsx:296-301` | `History ☰` button toggles `showConvDrawer`, which is never rendered in JSX; `/chat` also lacks Approve/Deny buttons for `pendingAction`. |
| **BLK-D1** | **P1** | **BROKEN** | `https://victor-noctis.vercel.app` (referenced in `VicConfig.kt:40`) | Missing Supabase env vars in Vercel causes `middleware.ts` to redirect `/api/victor/gateway` (`HTTP 200`) to `/setup` HTML. |
| **BLK-M1** | **P1** | **UNVERIFIED / RISK** | `gemini.provider.ts:41`, `gateway-core.ts:88,152`, `settings/page.tsx:19`, `dashboard/page.tsx:106` | Default Gemini model ID changed from `gemini-2.0-flash` to `'gemini-3.5-flash'` in `8a91658`; unverified against live Gemini API and likely to return 404 if invalid. |
| **BLK-L1** | **P2** | **BROKEN LINK** | `apps/web/src/components/navigation/sidebar.tsx:28-72` & `components/dashboard/workspace-shell.tsx` | Desktop sidebar links `/dashboard#tasks`, `#files`, `#research`, `#tools` do not select tabs on `/dashboard`; orphaned preview `WorkspaceShell` links to non-existent `/tasks`, `/memory`, `/files`, `/research`, `/tools` routes. |

---

## 7. Actual Test, Type-Check, Lint, and Build Results

Executed directly at `HEAD` (`8a91658`) on 2026-12-07 without modifying any files:

| Check | Command | Exit Code | Actual Result | Scope & Caveats |
|---|---|---|---|---|
| **Type-Check** | `npm run type-check` (`turbo type-check`) | `0` | **PASS** (3/3 packages: `@victor/shared`, `@victor/core`, `@victor/web`) | `@victor/desktop` has no `type-check` script. Turbo warned `Workspace 'apps/desktop' not found in lockfile.` |
| **Lint** | `npm run lint` (`turbo lint`) | `0` | **PASS** (`@victor/web`: 0 errors, 2 warnings) | Warnings: `react-hooks/exhaustive-deps` in `victor-wolf.tsx:365` and `Wolf3DScene.tsx:192`. |
| **Monorepo Build** | `npm run build` (`turbo build`) | `0` | **PASS** (4/4 packages, 25/25 Next.js routes, Middleware `94.7 kB`) | Cache hit replayed clean build logs from `@victor/shared`, `@victor/core`, `@victor/desktop`, `@victor/web`. |
| **Core Unit Tests (Uncached)** | `npx --yes tsx --test test/**/*.test.ts` (in `packages/core`) | `0` | **PASS** (`158/158` tests, `23` suites, `0` fail, `0` skipped, `29.3s`) | **All 158 tests use in-memory/mocked Supabase clients and mock LLM/embedding providers.** Zero live DB/API tests. |
| **Web Tests** | — | — | **NONE** | `@victor/web` has no test script and 0 test files. |
| **Android Unit Tests & Debug Compile** | `.\gradlew.bat testDebugUnitTest --no-daemon` (in `apps/android`) | `1` | **FAIL** at `:app:compileDebugKotlin` | Failed on `WolfOverlay3DView.kt` unresolved git conflict markers (27 Kotlin compiler errors). The 6 test files (29 tests reported in prior docs) could not compile or run. |
| **ADB Hardware Probe** | `adb devices -l` | `0` | **0 devices attached** | No physical Android device or emulator connected. |

---

## 8. Deployment and Infrastructure Status

| Target | Location / Identifier | Verified State | Notes |
|---|---|---|---|
| **Primary Vercel Web Deployment** | `https://web-kappa-three-yxcipefm7j.vercel.app` (`apps/web/.vercel/project.json` -> `prj_ku1SQcGcZF0exQwM37XAsdcZ83mo`) | **ONLINE** (`HTTP 401` on `GET /api/victor/gateway`) | Middleware runs with Supabase env vars configured; protected routes reject unauthenticated requests cleanly. |
| **Secondary / Legacy Vercel URL** | `https://victor-noctis.vercel.app` (`VicConfig.kt:40`) | **MISCONFIGURED** (`HTTP 200` `/setup` HTML on `GET /api/victor/gateway`) | Missing Supabase env vars in that deployment cause `middleware.ts` to redirect all routes to `/setup`. |
| **Supabase Project** | `https://seaicpwexrhauggyvsjl.supabase.co` (`local.properties`, `.env.local`) | **ONLINE** (`HTTP 401` without `apikey` on `/auth/v1/health`) | Host reachable; local `.env.local` has URL, Anon key, Service Role key, and `GEMINI_API_KEY`. Remote migration/table parity not directly queried. |
| **Android Local Build Config** | `apps/android/local.properties` | **CONFIGURED** | `sdk.dir`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `VIC_WEB_API_URL=https://web-kappa-three-yxcipefm7j.vercel.app`. Build currently blocked by `WolfOverlay3DView.kt`. |
| **Workspace Lockfile Hygiene** | `package.json` vs `package-lock.json` | **DRIFT** | `apps/desktop` workspace is missing from `package-lock.json`, triggering Turborepo warnings on every `turbo` command. |

---

## 9. Security and Reliability Issues

1. **Non-Atomic L3 Replay Protection in Supabase Mode (`approval-manager.ts:360-364`, `chat/route.ts:518-522`)**: `consumeInSupabase` checks `consumed_at` in a `SELECT` and later runs `UPDATE ... eq('token', token).eq('owner_id', ownerId)` without `.is('consumed_at', null)` in the `UPDATE`. Concurrent requests with the same confirmed token could pass before `consumed_at` is written.
2. **Audit Log Silent Drop & Discarded Params (`authority-engine.ts:577-586`, `20261101000002_vte_pending_approvals.sql:53-56`)**: `audit_log` has no authenticated `INSERT` RLS policy, so audit logging depends entirely on `SUPABASE_SERVICE_ROLE_KEY`. Additionally, `logAudit` computes `sanitizedParams` and never writes it to the table.
3. **Authority Tier Mismatch (`vic.app.launch`)**: `builtin-capabilities.ts` sets `vic.app.launch` to **L3** (approval required), while Android's `DeviceExecutionPolicy` and `OfflineDirectiveFallback.kt` treat `vic.app.launch` as **L2** (auto-execute without approval offline).
4. **Inconsistent Route Auth (`getUser()` vs `authenticateRequest()`)**: 7 API routes (`/api/devices`, `/api/devices/[id]`, `/api/devices/pair`, `/api/plans`, `/api/tasks`, `/api/victor/profile`, `/api/settings/active-provider`) do not call `authenticateRequest()`, making them cookie-only and incompatible with Android Bearer tokens.
5. **Notification Verification Race (`DeviceActionExecutor.kt:653-655`)**: `executeSendNotification` checks `manager.activeNotifications.any { it.id == notifId }` immediately after `manager.notify()`, which can falsely report `NOTIFICATION_NOT_ACTIVE` on Android due to async binder delivery.
6. **Hardcoded Cleartext Fallback Risk & Missing API CORS**: `network_security_config.xml` properly blocks cleartext globally except `localhost`/`127.0.0.1`/`10.0.2.2`, and `allowBackup="false"` is set. However, `ControlDeckScreen.kt:102` sets `MIXED_CONTENT_ALWAYS_ALLOW` on its WebView, and `/api/victor/chat` lacks CORS headers for cross-origin web/Electron callers.
7. **Repository Hygiene**: Large binaries (`retargeted_animations.glb` 13.9 MB ×5, `dextercopiot_demo.mp4` 2.0 MB), `.chrome_*_profile` dirs, and >50 conflicting historical status markdown files clutter the root and obscure real project state.

---

## 10. Dependency Map

```text
@victor/shared (types + contracts)
   ├──▶ @victor/core (158 mocked tests; 0 live DB/AI tests)
   │       ├── Intelligence: VictorCore*, IntentClassifier*, ModelRouter, GeminiProvider, OpenAICompatibleProvider
   │       ├── Memory/RAG: MemoryManager, MemoryRetriever, MemoryExtractor, HybridRetriever, KnowledgeIngestor, MultiProviderEmbeddingService
   │       ├── Continuity: ConversationManager, ContextAssembler, ConversationSummarizer*
   │       ├── Capabilities/VTE: CapabilityRegistry, BUILTIN_CAPABILITIES (25), BUILTIN_ADAPTERS (11), CapabilityInvoker, AuthorityEngine, ApprovalManager
   │       ├── Planning*: PlanGraph*, TaskPlanner*, WorkflowOrchestrator*, RetryClassifier*
   │       └── Access*: DeviceRegistry, PairingProtocol, SessionManager, AccessGuard*, RealtimeAuthorizer*, LocalAgentAuthenticator*
   │               (* = tested in @victor/core, NOT wired into @victor/web API routes)
   │
   └──▶ @victor/web (Next.js 15 App Router — 25 routes, 0 tests)
           ├── Middleware (cookie + Bearer auth; redirects to /setup if Supabase env missing)
           ├── Gateway Core (lib/victor/gateway-core.ts) ──▶ ModelRouter + HybridRetriever + ContextAssembler + ConversationManager
           ├── /api/victor/chat ──▶ gateway-core + AuthorityEngine + CapabilityInvoker (11 server) OR Device Envelope (9 device)
           ├── /api/victor/gateway ──▶ delegates to /api/victor/chat + CORS
           ├── /api/victor/{memories,knowledge,conversations,tools,tools/receipt,system,profile}
           ├── /api/settings/{api-keys,api-keys/test,preferences,active-provider}
           └── UI Pages: /login, /setup, /chat, /dashboard (12 tabs), /memories, /settings
                   (Orphaned preview components in components/dashboard/*-page.tsx are unused)

apps/android (Kotlin + Compose — CURRENTLY UNBUILDABLE at 8a91658)
   ├── Core/Auth: VicConfig, VicSupabase, VicSessionManager, SecureCredentialStore (Keystore AES-GCM)
   ├── Companion/Overlay: VictorOverlayService ──▶ WolfOverlay3DView [MERGE CONFLICT] ──▶ assets/models/retargeted_animations.glb
   ├── Assistant/Voice: VictorVoiceInteractionService, VictorVoiceInteractionSessionService, WakeWordEngine (Vosk), VoiceInputManager, VoiceOutputManager
   ├── Execution: DeviceActionExecutor (9 capabilities) ──▶ VictorAccessibilityService / Android Intents ──▶ POST /api/victor/tools/receipt
   └── Screens: LoginScreen, OnboardingScreen, ChatScreen, MemoriesScreen, ControlDeckScreen (WebView -> /dashboard), SettingsScreen

apps/desktop (Electron 33 — standalone, not in package-lock.json)
   └── main.js + index.html + cockpit.html + retargeted_animations.glb (no backend auth/API integration)
```

---

## 11. Prioritized Remaining Roadmap

1. **P0 — Resolve Android Merge Conflict & Restore Build (`WolfOverlay3DView.kt`)**: Remove the two conflict blocks (`158–197`, `218–329`), verify `.\gradlew.bat testDebugUnitTest assembleDebug`, and align `VicConfig.kt` fallback URL (`web-kappa-three-yxcipefm7j.vercel.app`) or re-configure `victor-noctis.vercel.app`.
2. **P0 — Physical Android Hardware Verification via ADB**: Install `app-debug.apk` on target Android 14 device (`adb install -r`) and verify `VictorVoiceInteractionService` (default assistant role), floating overlay 3D WebGL + tap/double-tap/arc menu, Vosk wake-word model download & mic FGS, MediaProjection, Accessibility `vic.screen.interact`, and `DeviceActionExecutor` receipts over cellular/Wi-Fi without ADB.
3. **P1 — Fix `/dashboard` Integrations & Data Key Bugs**: Align `dashboard/page.tsx` (`providers`, `api_key`, `model_override`, `data.success`, `DELETE` JSON body, `m.createdAt`), wire `Sidebar.tsx` hash/tab navigation, and verify the active Gemini model ID (`gemini-2.0-flash` vs `gemini-3.5-flash`) against the live Gemini API.
4. **P1 — Harden VTE Replay Protection & Policy Consistency**: Make `ApprovalManager.consumeInSupabase` atomic (`.is('consumed_at', null)` on `UPDATE`), align `vic.app.launch` authority tier between `builtin-capabilities.ts` and Android `DeviceExecutionPolicy`, and unify `authenticateRequest()` across `/api/devices*`, `/api/plans`, `/api/tasks`, `/api/victor/profile`, and `/api/settings/active-provider`.
5. **P1 — Complete Web Chat UX & Streaming**: Render the `History ☰` conversation drawer and inline `pendingAction` Approve/Deny buttons in `apps/web/src/app/(dashboard)/chat/page.tsx`, pass `imageAttachment` through `streamResponse`, and consume SSE in web & Android clients.
6. **P2 — Implement Missing Product Surface or Re-scope**: Decide and build (or formally descope) **Victor Control Studio**, **Simple/Advanced modes**, true web **radial navigation**, **Prompts / Skills / Agents / Workflows** configuration UI wired to `WorkflowOrchestrator`, and remove orphaned `Frontend preview` demo files + duplicate GLB copies (`package-lock.json` sync for `apps/desktop`).
7. **P2 — Add Live Integration & E2E Tests**: Add Playwright/API integration tests for `/api/victor/*`, `/api/settings/*`, Supabase RLS, and real LLM round-trips.

---

## 12. Source References Index

- **Monorepo & Build:** [package.json](file:///D:/Victor/package.json), [turbo.json](file:///D:/Victor/turbo.json), [apps/web/package.json](file:///D:/Victor/apps/web/package.json), [packages/core/package.json](file:///D:/Victor/packages/core/package.json), [apps/desktop/package.json](file:///D:/Victor/apps/desktop/package.json), [apps/web/.vercel/project.json](file:///D:/Victor/apps/web/.vercel/project.json)
- **Core & AI:** [packages/core/src/index.ts](file:///D:/Victor/packages/core/src/index.ts), [victor-core.ts](file:///D:/Victor/packages/core/src/intelligence/victor-core.ts), [gemini.provider.ts](file:///D:/Victor/packages/core/src/model/gemini.provider.ts), [model-router.ts](file:///D:/Victor/packages/core/src/model/model-router.ts), [openai-compatible.provider.ts](file:///D:/Victor/packages/core/src/model/openai-compatible.provider.ts)
- **Memory & RAG:** [memory-manager.ts](file:///D:/Victor/packages/core/src/memory/memory-manager.ts), [memory-retriever.ts](file:///D:/Victor/packages/core/src/memory/memory-retriever.ts), [hybrid-retriever.ts](file:///D:/Victor/packages/core/src/memory/hybrid-retriever.ts), [knowledge-ingestor.ts](file:///D:/Victor/packages/core/src/memory/knowledge-ingestor.ts), [embedding-service.ts](file:///D:/Victor/packages/core/src/memory/embedding-service.ts)
- **VTE & Capabilities:** [authority-engine.ts](file:///D:/Victor/packages/core/src/vte/authority-engine.ts), [approval-manager.ts](file:///D:/Victor/packages/core/src/vte/approval-manager.ts), [builtin-capabilities.ts](file:///D:/Victor/packages/core/src/capabilities/builtin-capabilities.ts), [builtin-adapters.ts](file:///D:/Victor/packages/core/src/capabilities/builtin-adapters.ts), [capability-invoker.ts](file:///D:/Victor/packages/core/src/capabilities/capability-invoker.ts)
- **Web Gateway & API:** [middleware.ts](file:///D:/Victor/apps/web/src/middleware.ts), [gateway-core.ts](file:///D:/Victor/apps/web/src/lib/victor/gateway-core.ts), [chat/route.ts](file:///D:/Victor/apps/web/src/app/api/victor/chat/route.ts), [gateway/route.ts](file:///D:/Victor/apps/web/src/app/api/victor/gateway/route.ts), [memories/route.ts](file:///D:/Victor/apps/web/src/app/api/victor/memories/route.ts), [knowledge/route.ts](file:///D:/Victor/apps/web/src/app/api/victor/knowledge/route.ts), [tools/route.ts](file:///D:/Victor/apps/web/src/app/api/victor/tools/route.ts), [tools/receipt/route.ts](file:///D:/Victor/apps/web/src/app/api/victor/tools/receipt/route.ts), [system/route.ts](file:///D:/Victor/apps/web/src/app/api/victor/system/route.ts), [api-keys/route.ts](file:///D:/Victor/apps/web/src/app/api/settings/api-keys/route.ts), [api-keys/test/route.ts](file:///D:/Victor/apps/web/src/app/api/settings/api-keys/test/route.ts), [preferences/route.ts](file:///D:/Victor/apps/web/src/app/api/settings/preferences/route.ts), [migrate/route.ts](file:///D:/Victor/apps/web/src/app/api/setup/migrate/route.ts), [plans/route.ts](file:///D:/Victor/apps/web/src/app/api/plans/route.ts), [tasks/route.ts](file:///D:/Victor/apps/web/src/app/api/tasks/route.ts), [devices/route.ts](file:///D:/Victor/apps/web/src/app/api/devices/route.ts)
- **Web Frontend & 3D:** [dashboard/page.tsx](file:///D:/Victor/apps/web/src/app/(dashboard)/dashboard/page.tsx), [chat/page.tsx](file:///D:/Victor/apps/web/src/app/(dashboard)/chat/page.tsx), [memories/page.tsx](file:///D:/Victor/apps/web/src/app/(dashboard)/memories/page.tsx), [settings/page.tsx](file:///D:/Victor/apps/web/src/app/(dashboard)/settings/page.tsx), [sidebar.tsx](file:///D:/Victor/apps/web/src/components/navigation/sidebar.tsx), [orbit-navigation.tsx](file:///D:/Victor/apps/web/src/components/dashboard/orbit-navigation.tsx), [victor-wolf.tsx](file:///D:/Victor/apps/web/src/components/dashboard/victor-wolf.tsx), [Wolf3DScene.tsx](file:///D:/Victor/apps/web/src/components/victor/Wolf3DScene.tsx), [workspace-shell.tsx](file:///D:/Victor/apps/web/src/components/dashboard/workspace-shell.tsx), [dashboard-home.tsx](file:///D:/Victor/apps/web/src/components/dashboard/dashboard-home.tsx)
- **Android:** [app/build.gradle.kts](file:///D:/Victor/apps/android/app/build.gradle.kts), [AndroidManifest.xml](file:///D:/Victor/apps/android/app/src/main/AndroidManifest.xml), [VicConfig.kt](file:///D:/Victor/apps/android/app/src/main/java/com/velmora/vic/core/VicConfig.kt), [SupabaseClient.kt](file:///D:/Victor/apps/android/app/src/main/java/com/velmora/vic/core/SupabaseClient.kt), [WolfOverlay3DView.kt](file:///D:/Victor/apps/android/app/src/main/java/com/velmora/vic/overlay/WolfOverlay3DView.kt), [VictorOverlayService.kt](file:///D:/Victor/apps/android/app/src/main/java/com/velmora/vic/overlay/VictorOverlayService.kt), [VictorVoiceInteractionService.kt](file:///D:/Victor/apps/android/app/src/main/java/com/velmora/vic/assistant/VictorVoiceInteractionService.kt), [VictorVoiceInteractionSessionService.kt](file:///D:/Victor/apps/android/app/src/main/java/com/velmora/vic/assistant/VictorVoiceInteractionSessionService.kt), [WakeWordEngine.kt](file:///D:/Victor/apps/android/app/src/main/java/com/velmora/vic/voice/WakeWordEngine.kt), [WakeWordForegroundService.kt](file:///D:/Victor/apps/android/app/src/main/java/com/velmora/vic/voice/WakeWordForegroundService.kt), [WakeWordModelManager.kt](file:///D:/Victor/apps/android/app/src/main/java/com/velmora/vic/voice/WakeWordModelManager.kt), [DeviceActionExecutor.kt](file:///D:/Victor/apps/android/app/src/main/java/com/velmora/vic/execution/DeviceActionExecutor.kt), [OfflineDirectiveFallback.kt](file:///D:/Victor/apps/android/app/src/main/java/com/velmora/vic/reliability/OfflineDirectiveFallback.kt), [ControlDeckScreen.kt](file:///D:/Victor/apps/android/app/src/main/java/com/velmora/vic/deck/ControlDeckScreen.kt), [SettingsScreen.kt](file:///D:/Victor/apps/android/app/src/main/java/com/velmora/vic/settings/SettingsScreen.kt), [wolf_scene.html](file:///D:/Victor/apps/android/app/src/main/assets/companion/wolf_scene.html)
- **Supabase Migrations:** [20261101000001_victor_foundation.sql](file:///D:/Victor/supabase/migrations/20261101000001_victor_foundation.sql), [20261101000002_vte_pending_approvals.sql](file:///D:/Victor/supabase/migrations/20261101000002_vte_pending_approvals.sql), [20261101000003_vte_hardening.sql](file:///D:/Victor/supabase/migrations/20261101000003_vte_hardening.sql), [20261101000004_device_pairing_and_revocation.sql](file:///D:/Victor/supabase/migrations/20261101000004_device_pairing_and_revocation.sql), [20261119000001_user_api_settings.sql](file:///D:/Victor/supabase/migrations/20261119000001_user_api_settings.sql), [20261201000001_embedding_vectors.sql](file:///D:/Victor/supabase/migrations/20261201000001_embedding_vectors.sql)


---

## Addendum — 2026-12-07 (Phase 0 Stabilization Completed)

Following the initial reality audit at `8a91658`, Phase 0 missions `M0.1`–`M0.8` were executed:

- **`M0.1` Resolved:** Removed the two unresolved git merge conflict blocks from [WolfOverlay3DView.kt](file:///D:/Victor/apps/android/app/src/main/java/com/velmora/vic/overlay/WolfOverlay3DView.kt). Android Kotlin compilation and all `29/29` unit tests across 6 suites now pass.
- **`M0.2` APK Built / Hardware Still Blocked:** `.\gradlew.bat assembleDebug` succeeded, generating [app-debug.apk](file:///D:/Victor/apps/android/app/build/outputs/apk/debug/app-debug.apk) (`68,951,673` bytes). `adb devices -l` still reports `0` attached devices.
- **`M0.3` / `M0.4` / `M0.5` Verified & Fixed:**
  - Live probe against `generativelanguage.googleapis.com/v1beta/models` confirmed `gemini-3.5-flash` is active (`gemini-2.0-flash` absent); updated stale `OrbitNavigation.tsx` subtitle.
  - Updated `VicConfig.defaultWebApiUrl` fallback from unconfigured `victor-noctis.vercel.app` to live `web-kappa-three-yxcipefm7j.vercel.app` and updated `ControlDeckScreen.kt` error text.
  - Fixed `/dashboard` Integrations API contract (`providers`, `api_key`, `model_override`, `data.success`, `DELETE` JSON body), `m.createdAt` timestamp formatting, and URL hash tab sync (`#tools`, `#memory`, `#knowledge`, etc.).
  - Live probe confirmed `seaicpwexrhauggyvsjl.supabase.co/auth/v1/settings` (`HTTP 200`), `web-kappa-three-yxcipefm7j.vercel.app/login` (`HTTP 200`), and `/api/victor/system` (`HTTP 401` unauthenticated).
- **`M0.6` Hardened:** Enforced atomic conditional `UPDATE` (`consumed_at IS NULL AND denied_at IS NULL`) in `ApprovalManager`, `/api/victor/chat`, and `/api/victor/tools`; aligned `vic.app.launch` as L3 across `DeviceActionExecutor.kt` and `OfflineDirectiveFallback.kt`; added concurrent replay test (`159/159` core tests passing).
- **`M0.7` Standardized:** Switched `/api/devices`, `/api/devices/[id]`, `/api/devices/pair`, `/api/plans`, `/api/tasks`, `/api/victor/profile`, and `/api/settings/active-provider` to `authenticateRequest()`.
- **`M0.8` Verified:** `type-check` (`3/3`), `lint` (`0` errors), `@victor/core` tests (`159/159`), `npm run build` (`4/4`, `25/25` routes), and Android `testDebugUnitTest assembleDebug` (`29/29`) all pass with exit code `0`.


---

## Post-Phase 6 Final Evidence-Based Reality Audit (2026-12-08)

*Preserves baseline audit (`8a91658`) and Phase 0 addendum verbatim above; classifies final repository state strictly by observed evidence.*

### 1. VERIFIED (Implemented, Tested, & Built Cleanly)
- **Shared Contracts (`@victor/shared`):** Identity, Memory (`WorkingMemoryState`, `KnowledgeCitation`, `MemoryConsolidationReport`, project helpers), Task/Plan, Capability, Configuration (`PromptConfiguration`, `VictorPreferencesContract`, `ControlStudioConfigSnapshot`), Control Studio (`SkillDefinitionSchema`, `AgentProfileSchema`, `WorkflowTemplateSchema`, `ProductivityItemContract`, `VICTOR_HUD_THEME`), and `DEVICE_FORM_FACTOR_PROFILES`.
- **Victor Core (`@victor/core` — `185/185` tests PASS across `28` suites):**
  - Multi-tier `ModelRouter` (`fallbacks`, stream first-chunk timeout failover, `STREAM_INTERRUPTED` guard, secret sanitization) & `GeminiProvider` multimodal streaming/JSON.
  - `ConversationManager`, `ConversationSummarizer` (RFC-4122 UUID checkpoints), `ContextAssembler`, `WorkingMemoryExtractor`, `MemoryManager`, `MemoryExtractor`, `MemoryConsolidator`, `KnowledgeIngestor`, `HybridRetriever` (citations + project scope), `parseUploadedDocument()`.
  - `ProductivityManager` (tasks, reminders, calendar conflict detection, projects, notes, recurring routines, daily/weekly briefs, additive `20261208000001_productivity_mvp.sql` + `public.tasks` fallback).
  - `CapabilityRegistry` (`checkAllHealth`), `CapabilityInvoker`, `AuthorityEngine`, atomic `ApprovalManager`, `webFetchAdapter` (SSRF guard), `createSandboxedFileAdapters` (path-traversal guard), `emailDraftAdapter`, `emailSendAdapter` (honest unconfigured refusal), `messageDraftAdapter`, `WorkflowOrchestrator`.
  - `AgentOrchestrator`, `ProactiveAssistantEngine`, `runDeepResearch`, `ResponseSelfEvaluator`, `selectOptimalModelTier`.
- **Web Application (`@victor/web` — `16/16` route/parser tests PASS across `8` suites, `npm run build` `27/27` routes PASS, `type-check` `3/3` PASS, `lint` `0` errors):**
  - Cookie + Bearer JWT auth standardized across routes; CORS headers across `/api/victor/{chat,gateway}`.
  - `/chat` (SSE streaming, VTE L3 Approve/Deny cards, inline Retry, `History ☰` drawer with `?search=`, citation pills).
  - `/memories` (CRUD, project filter/tags, duplicate consolidation, JSON export).
  - `/dashboard` (fixed Integrations & memory timestamps, multipart knowledge file upload).
  - `/productivity` (Daily/Weekly Briefs, Tasks, Reminders, Calendar, Projects, Notes, Routines, Saved Plans).
  - `/studio` + `/api/victor/studio` + `RadialCommandMenu` (`Prompt`, `Memory`, `Skills & Agents`, `Workflow Runner`, `Permissions`, `Simple/Advanced Mode`, `Visual Theme`).
  - `/settings` (API Keys + Personality & Experience Mode sync).
- **3D Companion GLB Assets:** Binary `glTF 2.0` validated on `apps/web/public/models/wolf.glb` and `apps/android/app/src/main/assets/models/retargeted_animations.glb` (`13,902,920` bytes, `1` mesh, `70` nodes, `1` skin, `179` animation clips).

### 2. BLOCKED (External Hardware / Device Dependency)
- **`EXT-001` (`M0.2`, `M4.4`–`M4.6`, `M5.4`–`M5.7`):** `adb devices -l` shows **0 attached Android devices/emulators**.
  - Android unit tests (`32/32` across `7` suites including `ChatStreamParserTest`) and `app-debug.apk` (`68,951,673` bytes) passed cleanly in CI/Gradle, **but** live on-device installation, `VoiceInteractionService`, floating overlay drag/tap, mic wake-word, Accessibility screen actions, and device app launch remain unverified on real hardware until an Android device is attached.

### 3. BUILDABLE BUT UNVERIFIED (Live External Credentials / Production DB Migration Not Executed Here)
- **Additive DB Migration `20261208000001_productivity_mvp.sql`:** Authored cleanly and covered by mock fallback tests; **not applied** to live remote Supabase (`Rule 5`). Fallback persistence into existing `public.tasks` prevents 500 errors until applied.
- **Live Authenticated End-to-End API Round-Trips:** Automated tests in `@victor/web` verify endpoint auth gates (`401`), CORS preflight, SSE parsing, and state normalizers; authenticated end-to-end runs against live Supabase user sessions, live `RESEND_API_KEY` email delivery, and hosted Vercel redeployment of new commits were not executed without owner session credentials / deploy authorization (`Rule 5`).

### 4. NOT IMPLEMENTED (Hardware/Platform Scopes Explicitly Deferred)
- **`M6.9` Android TV App, `M6.10` Smartwatch WearOS App, `M6.11` Smart Glasses App:** Only shared gateway `DEVICE_FORM_FACTOR_PROFILES` contracts (`implementationStatus: 'contract_only'`) are implemented in `@victor/shared`; dedicated TV/Wear/AR client applications do not exist.
