# VICTOR ARCHITECTURE MAP — COMPLETE REALITY INVENTORY

**Source of Truth:** Direct filesystem and source inspection of `D:\Victor` (`main` @ `bfe1223`).  
*Warning: Root `AGENTS.md` and `VICTOR_ARCHITECTURE.md` contain stale claims (e.g., wrong file paths, wrong capability count of 19 vs. 46, nonexistent `packages/shared/src/types/database.ts`).*

---

## 1. High-Level System Map

```mermaid
flowchart LR
    subgraph Clients
        Web["Web App (apps/web)\nNext.js 15 / 3-Part UI"]
        Android["Android App (apps/android)\nKotlin + Compose + Vosk"]
        Desktop["Electron Pet (apps/desktop)\nBROKEN BUILD"]
        Companion["Rust Sprite Pet (apps/desktop-companion)\n100% STANDALONE"]
        WinAgent["Windows Agent (apps/windows-agent)\nLocal CLI + 127.0.0.1:47822"]
    end

    subgraph Backend["Next.js API Routes (39 routes)"]
        MW["middleware.ts\nAuth Check #1"]
        Auth["/api/auth/* (8)"]
        Victor["/api/victor/* (20)"]
        Settings["/api/settings/* (4)"]
        Devices["/api/devices/* (3)"]
        TasksPlans["/api/tasks, /plans,\n/productivity/summary (3)"]
        Setup["/api/setup/migrate (1)"]
    end

    subgraph Core["@victor/core (58 src .ts) + @victor/shared (16 src .ts)"]
        Model["ModelRouter\nGemini / Groq / OpenAI"]
        Mem["Memory + Hybrid RAG\nJS Cosine Scan"]
        Cap["CapabilityRegistry\n46 defs / 15 adapters / 37 specs"]
        VTE["AuthorityEngine + ApprovalManager\nL0-L4 Policy"]
        Skills["skill-engine.ts\n7 SKILL.md (2 stubbed)"]
    end

    subgraph Infra["Supabase (22 tables, 0 pgvector)"]
        DB["Postgres + RLS"]
        SAuth["Supabase Auth"]
    end

    Web --> MW
    Android --> MW
    WinAgent -->|"POST /api/devices/pair only"| Devices
    MW --> Auth & Victor & Settings & Devices & TasksPlans & Setup
    Victor --> Model & Mem & Cap & VTE & Skills
    MW & Auth & Victor --> SAuth
    Mem & VTE & TasksPlans & Devices --> DB
```

---

## 2. Classification of Every Repository Component

### A. Implemented & Operational
- **Web 3-Part Active UI (`apps/web/src/app/command/page.tsx`):** `VictorApp`, `AppShell`, `TopBar`, `RadialDock`, `login/page.tsx`, `setup/page.tsx`, active Command/Studio modules backed by live Supabase APIs.
- **Core Active Pipeline (`packages/core/src` — 43 modules):** `personality.ts`, `model/{provider.interface,gemini.provider,openai-compatible.provider,model-router}.ts`, `intelligence/proactive-engine.ts`, `memory/{document-parser,embedding-service,hybrid-retriever,knowledge-ingestor,memory-consolidator,memory-extractor,memory-manager,memory-retriever,working-memory}.ts`, `conversation/{context-assembler,conversation-manager,conversation-summarizer}.ts`, `capabilities/{adapter-interface,capability-invoker,capability-registry,schema-validator,builtin-capabilities,builtin-adapters}.ts`, `capabilities/adapters/{web-search,web-fetch,file-sandbox}.adapter.ts`, `vte/{authority-engine,approval-manager,credential-cipher,execution-state-machine,hash-util,result-verifier,secret-sanitizer}.ts`, `access/{device-registry,pairing-protocol}.ts`, `planning/{plan-graph,retry-classifier,workflow-orchestrator}.ts`, `productivity/productivity-manager.ts`, `packs/{pack-types,power-pack-manager}.ts`.
- **Android Core (`apps/android`):** `AuthRepository`, `ChatRepository`, `MemoriesViewModel`, `SecureCredentialStore`, `WakeWordForegroundService` + Vosk, `VictorNotificationListenerService`, `WolfOverlay3DView`.
- **Windows Agent (`apps/windows-agent`):** Local CLI (`status`, `pair`, `run`, `serve`, `audit`) + `POST /api/devices/pair` claim.

### B. Implemented but Disconnected
- **11 unused `@victor/core` modules** (exported from `index.ts`, never imported by `apps/web/src`): `intelligence/{victor-core,intent-classifier,agent-orchestrator,deep-researcher,self-evaluator}.ts`, `model/cost-router.ts`, `planning/task-planner.ts`, `presence/companion-state-controller.ts`, `access/{access-guard,realtime-authorizer}.ts`, `vte/local-agent-authenticator.ts` (instantiated in `AuthorityEngine` but never called by any route).
- **`POST /api/victor/workflows/execute`:** Fully implemented DAG workflow engine with zero frontend caller (`studio/workflows.tsx` is a mock builder).
- **`apps/desktop-companion`:** Native Rust/Win32 sprite pet (`127.0.0.1:47821`) with zero connection to web, Android, Supabase, or `windows-agent` (`127.0.0.1:47822`).
- **4 capabilities registered + adapted in core but omitted from `TOOL_SPECS`:** `vic.conversation.read`, `vic.conversation.create`, `vic.device.status`, `vic.search.prepare`.
- **`ErrorBoundary.tsx`:** Only mounted in legacy `app/(dashboard)/layout.tsx`, NOT in active `/command`.
- **`WolfAvatar.tsx`:** Only mounted in legacy `(dashboard)` shell, NOT in active `/command`.

### C. Partially Implemented
- **`vte/idempotency-manager.ts`:** Accepts `supabase` param but stores everything in memory `Map`.
- **`access/session-manager.ts`:** Writes to `device_sessions` on create, but `validateSession()` only reads `inMemorySessions`.
- **`capabilities/adapters/communication.adapter.ts`:** `emailSendAdapter` sends email but omits `evidence.receipt`, causing `ResultVerifier` to fail every send.
- **`apps/web/src/app/api/victor/chat/route.ts`:** SSE streaming only fakes sentence chunking after awaiting full response.
- **`apps/windows-agent`:** Local loopback server only; no remote polling, heartbeat, or realtime task pull.
- **`apps/android/src/device/DeviceManager.kt`:** Updates presence only on start/background; no heartbeat loop; uses `update()` instead of `upsert()`.

### D. Dead Code & Unused Assets
- **Legacy web shell:** `app/(dashboard)/layout.tsx`, 6 redirect-only `page.tsx` stubs (`chat`, `dashboard`, `memories`, `productivity`, `settings`, `studio`), `components/navigation/{sidebar,mobile-nav,RadialCommandMenu}.tsx`, `components/control-studio/StudioThemeProvider.tsx`.
- **Dead hooks:** `apps/web/src/hooks/useNetworkStatus.ts`, `hooks/useVictorState.ts` (0 imports).
- **Dead 3D web companion:** `components/victor/Wolf3DScene.tsx` (0 imports) + `public/retargeted_animations.glb` (**13.9 MB**).
- **Unused web deps (`apps/web/package.json`):** `@react-three/drei`, `@react-three/fiber`, `class-variance-authority`, `three` & `@types/three` (only used by dead `Wolf3DScene.tsx`).
- **Dead CSS:** `apps/web/src/app/dashboard-custom.css` (~52 KB legacy styles imported by `globals.css:243`).
- **Unused core method:** `memoryManager.pruneExpiredMemories()` (`memory-manager.ts:436`).
- **Repo clutter in `apps/desktop-companion`:** `pet_bundle_phase35_backup/` (109 files), 2 old `.exe` files in `dist/`, `tools/glb_render/.chrome-profile`.
- **Empty migration placeholder:** `supabase/migrations/00000000000000_init.sql` (3 lines) + duplicate risk `combined_pending_migrations.sql` inside `migrations/`.

### E. Duplicate Implementations
- `vic.message.draft` adapter registered twice (`builtin-adapters.ts:169` silently overwritten at line 440 by `communication.adapter.ts:127`).
- Dual auth logic: `packages/core/src/access/access-guard.ts` (unused) vs. `apps/web/src/lib/victor/gateway-core.ts:25` (`authenticateRequest`).
- Dual intent routing: `packages/core/src/intelligence/intent-classifier.ts` (unused) vs. inline `detectActionIntent()` in `chat/route.ts:273`.
- Triple Android wolf renderers: `WolfAvatar.kt` (Compose 2D), `WolfCompanion3DView.kt` (Compose WebView 3D), `WolfOverlay3DView.kt` (View WebView 3D).
- Triple unclosed Android Ktor `HttpClient(Android)` instances (`AuthRepository.kt`, `ChatRepository.kt`, `MemoriesViewModel.kt`).
- Duplicate `DEVICE_CAPABILITIES` sets: **9** in `api/victor/tools/route.ts:16-26` vs. **24** in `chat/route.ts` & `tool-orchestrator.ts`.
- Duplicate `GET /api/tasks` calls (`listTasks()` + `listSchedule()`), duplicate `/api/settings/api-keys` in `studio/integrations.tsx`, duplicate `/api/victor/studio` in `studio/tools-skills.tsx`.
- Duplicate `retargeted_animations.glb` (13.9 MB) across web (dead), desktop, and android.

### F. Mock / Placeholder / Lying Implementations
- `skill-engine.ts:248-277`: `email-composer` and `web-research` return `ok: true, status: 'completed'` after only checking env vars exist — zero external calls.
- `api/victor/system/route.ts:161`: Hardcoded `integrityChecksum: 'sha256-verified-release-v1.0.0'`.
- `components/victor/shell/top-bar.tsx:37-40`: Hardcoded `"Victor Core · Connected"` badge.
- `apps/web/src/lib/victor/services/live-service.ts:471-474`: `listDelegationEvents()` returns hardcoded `[]`.
- `apps/web/src/lib/victor/services/live-service.ts:109-115`: `verifyRecoveryKey()` returns `{ ok: false }`; `regenerateRecoveryKey()` unconditionally throws.
- `apps/web/src/lib/victor/services/live-service.ts:539-541`: `saveCapability()` unconditionally throws.
- `apps/desktop/cockpit.html`: Hardcoded `Owner PIN: 1234`, fake `"CONNECTED (seaicpwexrhauggyvsjl)"`, fake `alert('Document ingested into pgvector knowledge base!')`, `localStorage`-only key save falsely labeled `"SAVE TO VICTOR CORE"`.
- `packages/core/src/model/deterministic-provider.ts`: Canned test stub provider.

### G. Documentation-Only / Stale Documentation Claims
- `AGENTS.md` references nonexistent `packages/core/src/intelligence/gemini-provider.ts`, `personality-prompt.ts`, and `packages/shared/src/types/database.ts`.
- `AGENTS.md` claims "19 built-in capabilities" (actual: **46**), "1.5s silence auto-submit" on web (actual: **850ms**), web TTS `rate: 0.9, pitch: 0.85` (actual: `1.02, 0.96`).
- `PHASE_4_FINAL_RELEASE_REPORT.md` claims `@victor/core` tests pass (HEAD fails 1/195).
- `setup/page.tsx:379` claims "8 foundation migration schemas" (actual: **11** listed, **12** timestamped files on disk).

---

## 3. Complete Database Schema (22 Tables)

| # | Table | Migration | RLS | `updated_at` Trigger | Notes |
|---:|---|---|---|---|---|
| 1 | `profiles` | `20261101000001` | SELECT, UPDATE | YES | PK → `auth.users` |
| 2 | `devices` | `20261101000001` + `000004` | ALL 4 | NO | Presence + pairing secret hash |
| 3 | `conversations` | `20261101000001` | ALL 4 | YES | Owner + optional device |
| 4 | `messages` | `20261101000001` + `000006` | SELECT, INSERT | N/A | `sequence_number` race risk (no DB seq) |
| 5 | `memories` | `20261101000001` + `000005` + `20261201000001` | ALL 4 | YES | `embedding double precision[]` (no pgvector) |
| 6 | `tasks` | `20261101000001` | SELECT, INSERT, UPDATE | YES | No DELETE policy |
| 7 | `operations` | `20261101000001` | SELECT, INSERT, UPDATE | YES | No DELETE policy |
| 8 | `pending_approvals` | `20261101000002` + `000003` | ALL 4 | NO | Redundant index on UNIQUE `token` |
| 9 | `audit_log` | `20261101000002` | SELECT only | N/A | Service role writes |
| 10 | `idempotency_records` | `20261101000003` | SELECT, INSERT, UPDATE | N/A | Unused by `IdempotencyManager`! |
| 11 | `execution_records` | `20261101000003` | SELECT, INSERT | N/A | Redundant index on UNIQUE `execution_id` |
| 12 | `device_pairing_requests` | `20261101000004` | SELECT, INSERT, UPDATE | N/A | Redundant index on UNIQUE `code` |
| 13 | `device_sessions` | `20261101000004` | SELECT, INSERT, UPDATE | N/A | Ignored by `SessionManager.validateSession()`! |
| 14 | `knowledge_documents` | `20261101000005` | ALL 4 | NO | SHA-256 `content_hash` dedup |
| 15 | `knowledge_chunks` | `20261101000005` + `20261201000001` | ALL 4 | N/A | `embedding double precision[]` (no pgvector) |
| 16 | `conversation_summaries` | `20261101000006` | SELECT, INSERT, DELETE | N/A | No UPDATE policy |
| 17 | `plans` | `20261101000007` | ALL 4 | YES | Wrongly probed as `task_plans` in `migrate` |
| 18 | `plan_steps` | `20261101000007` | ALL 4 | YES | DAG steps |
| 19 | `plan_events` | `20261101000007` | SELECT, INSERT | N/A | Progress events |
| 20 | `user_api_settings` | `20261119000001` | `FOR ALL USING` | NO | Missing explicit `WITH CHECK` |
| 21 | `productivity_items` | `20261208000001` | ALL 4 | YES | Real task/reminder/habit store |
| 22 | `user_studio_state` | `20261225000001` | ALL 4 | NO | PK → `auth.users`; missing from `migrate` |
