# MASTER EXECUTION PLAN — VICTOR NOCTIS

## Mission Objective
Make **Victor Noctis** a reliable, secure, daily personal AI companion across Web and Android, strictly scoped to the owner's personal life (conversation, memory, research, files, tasks, and VTE-approved actions), without orchestrating Yugantar Growth, THALOS, YUVI, or JFS-OS.

---

## Execution Phases & Status

### Mission 0 — Complete System Audit [COMPLETED]
- Audit monorepo (`apps/web`, `packages/core`, `packages/shared`, `apps/android`, `apps/desktop`, `supabase/migrations`).
- Run `npm run type-check`, `npm run lint`, `npm run test`, `npm run build`, and Android `./gradlew.bat testDebugUnitTest assembleDebug`.
- Probe live external dependencies (`.env.local` keys, Supabase DNS/REST, Gemini API).
- Classify all subsystems (`Working`, `Disconnected`, `Broken`, `Partially implemented`, `Missing`, `Unsafe or obsolete`).
- **Deliverables**: `MASTER_EXECUTION_PLAN.md`, `MISSION_LOG.md`, `SYSTEM_HEALTH.md`, `PROVIDER_STATUS.md`, `MEMORY_VALIDATION.md`, `TEST_REPORT.md`.

### Mission 1 — Make the Web App Usable [IN PROGRESS]
1. **Fix Setup & Migration Consistency**:
   - Align `MIGRATION_FILES` in `apps/web/src/app/api/setup/migrate/route.ts` and `apps/web/src/app/setup/page.tsx` to include all 11 migrations (adding `20261201000001_embedding_vectors.sql` and `20261208000001_productivity_mvp.sql`).
   - Fix `GET /api/setup/migrate` so it reports actual DB/migration status honestly instead of treating `fs.existsSync()` as `applied`.
2. **Fix AI Provider Resilience & Failover**:
   - Verify live Gemini model availability (`gemini-3.5-flash` vs `gemini-3.5-flash-lite` / `gemini-3.8-flash`) and add intra-provider transient 503/429 model fallback or clear error reporting.
   - Ensure `ModelRouter` failover and `api/settings/api-keys/test` use valid, current default models.
3. **Fix Brave Search User Key Wiring**:
   - Pass user-configured `brave` API key from `user_api_settings` into `vic.web.search` capability execution context so `/settings` Brave Search configuration actually works.
4. **Remove Sample Integrations from Live Service**:
   - Remove `SAMPLE_INTEGRATIONS` from `liveData.listIntegrations()` in `apps/web/src/lib/victor/services/live-service.ts` so only real configured/available integrations are shown, and remove THALOS/YUVI from live integration listings.
5. **Persist Settings Server-Side (Eliminate `localStorage`-only settings)**:
   - Persist `VictorSettings` sections (`identity`, `preferences`, `memory`, `intelligence`, `notifications`, `security`, `voice`) via `/api/settings/preferences` and `/api/victor/studio` instead of relying on `localStorage` as the primary store.
6. **Address Delegation Event Stream**:
   - Wire `listDelegationEvents()` to real `execution_records` / `audit_log` or remove misleading empty-stream expectation cleanly in Command/Overview.
7. **Live Supabase Verification (BLOCKED on valid Supabase URL/credentials)**:
   - Once valid `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` are provided, apply migrations and run end-to-end web auth, chat, memory, tasks, and approval tests.

### Mission 2 — Continuous Memory and Context [PENDING]
- Verify `ContextAssembler`, `MemoryManager`, `HybridRetriever`, `ConversationManager`, `ConversationSummarizer`, and `WorkingMemoryExtractor`.
- Ensure owner-scoped isolation, deduplication, contradiction handling, and memory inspection/correction/deletion in `/memories`.
- Validate cross-session and cross-device recall with real Supabase.

### Mission 3 — Daily Personal Assistant Workflows [PENDING]
- Verify end-to-end workflows: chat, web search, document upload/RAG, task creation/tracking, daily planning, reminders, and honest capability boundaries.

### Mission 4 — Trusted Execution System (VTE) [PENDING]
- Validate L0–L4 policies, SHA-256 payload binding, 5-min expiry, single-use tokens, idempotency, secret sanitization, and audit logs.
- Verify no action claims success without execution evidence.

### Mission 5 — Natural Voice and Android Companion [PENDING]
- Audit Kotlin/Compose voice pipeline (`VoiceInputManager`, `VoiceOutputManager`, `WakeWordEngine`, `WakeWordModelManager`, `ChatRepository`, `DeviceManager`).
- Requires physical Android device or emulator via `adb` for real-device voice/background testing.

### Mission 6 — Reliability, Continuity & Final Acceptance [PENDING]
- Verify Electron remains isolated (`apps/desktop`).
- Verify 3D Wolf / 2D SVG fallback performance, network recovery, cross-device sync, and all 12 Final Acceptance Criteria.

### Mission 7 — Authentication & Mobile Experience Repair [PHASES 2–4 COMPLETED / SUPABASE RESUME & ADB DEVICE PENDING]
- **Phase 1 (Supabase Infrastructure)**: Identified `seaicpwexrhauggyvsjl` (`"Victor"`, `ap-northeast-2`) in `supabase projects list` with status `INACTIVE` (paused). `.env.local`, `apps/android/local.properties`, and Vercel `whitewolf251501-2827s-projects/web` already match `seaicpwexrhauggyvsjl`.
- **Phase 2 (Auth Repair)**: Added `authenticated` verification + Bearer token support to `/api/auth/owner/status` and `AuthRepository.kt`; updated `AuthViewModel.kt` to verify local tokens against the backend, surface backend errors, and handle expired sessions.
- **Phase 3 (WebView Repair)**: Updated `ControlDeckScreen.kt` + `VicNavGraph.kt` to resolve the effective base URL before loading (single `loadUrl`), intercept `/login` redirects safely without loops, and return cleanly to native auth on session expiry.
- **Phase 4 (Native Login Experience)**: Upgraded `LoginScreen.kt` with 6-digit segmented `PinDots` indicator, rotated recovery key confirmation step, and removal of noisy static setup notice when configured.
- **Phase 5 (Build & Device Verification)**: Android `testDebugUnitTest assembleDebug` and Web `type-check` / `lint` / `test` passed. Real-device ADB install & E2E auth remain blocked until `seaicpwexrhauggyvsjl` is resumed in Supabase and a physical device is connected via `adb`.


## 2026-12-25 — Final Engineering Verification & Remaining External Blockers
- **Engineering Complete (`main`):** Skill discovery/execution (`skill-engine.ts` + 7 `SKILL.md` skills), manual-only mic (`VoiceSessionCoordinator.kt`, `ChatScreen.kt`, `chat.tsx`), stale-while-revalidate perf fix, `@victor/windows-agent`, live Supabase RAG E2E (`PDF`/`DOCX`/`TXT`/`CSV`), and Android APK (`adb install -r`, `1614ms` cold launch) all verified (**228/228** tests, `5/5` build, `0` lint/typecheck errors).
- **External Blockers:** Requires your `team_JnDsls4Vy1GxMM27EhQZ1BYq` Vercel login to deploy `prj_ku1SQcGcZF0exQwM37XAsdcZ83mo` and your `seaicpwexrhauggyvsjl` Supabase login / SQL Editor to apply `20261208000001_productivity_mvp.sql`.


## 2026-12-25 — Post-Deployment Verification Complete
- **Vercel & Supabase Blockers Resolved:** Live `https://web-kappa-three-yxcipefm7j.vercel.app` and `seaicpwexrhauggyvsjl.productivity_items` both verified live.
- **Remaining Action:** Sign in with your Master Password on `89o7dmivnjqwmzf6` to perform your personal 5-turn spoken & `Inspect Screen` acceptance test.
