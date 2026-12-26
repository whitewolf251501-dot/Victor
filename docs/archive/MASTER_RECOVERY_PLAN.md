# VICTOR NOCTIS — MASTER RECOVERY PLAN

**Created:** 2026-12-01  
**Workspace Root:** `D:\Victor`  
**Package Name:** `com.velmora.vic`  
**Target Device:** Xiaomi Redmi Note 12 Pro+ 5G (Android 14, SDK 34)  
**Policy:** One mission at a time in strict order (`MISSION 0` -> `MISSION 9`). Every mission must pass its implementation, build, automated tests, regression checks, security checks, and produce an evidence report before advancing.

---

## Executive Reality Check (Mission 0 Findings)

Previous sprint reports (`COMPLETION_LEDGER.md`, `FINAL_INDEPENDENT_VERIFICATION.md`, `VICTOR_FINAL_SYSTEM_AUDIT.md`, `MISSION_0..9_REPORT.md`) claimed **100% Production Ready** across all 8 systems and 10 missions. Independent source inspection and build/test reproduction on 2026-12-01 proved those claims false across critical runtime paths:

1. **Monorepo Root Build Failure:** `npm run build` fails immediately because untracked `apps/desktop/package.json` defines `"build": "tsc"` with no `tsconfig.json`.
2. **Android Default Assistant Is Stubbed:** `VictorVoiceInteractionService.kt` is empty; `VictorRecognitionService.kt` has empty `{}` overrides; `VictorVoiceInteractionSession.onHandleAssist()` fires `ACTION_ACTIVATE_ASSISTANT_HUD` and immediately calls `hide()`, while `VictorOverlayService.kt` never handles `ACTION_ACTIVATE_ASSISTANT_HUD`! `RoleManager.ROLE_ASSISTANT` is never checked or requested.
3. **Living Companion Overlay Is Broken Offline & Fragile:** `WolfOverlay3DView.kt` loads Three.js and `GLTFLoader` from public CDNs and `retargeted_animations.glb` from `http://localhost:3000/...` (no local Android `assets/` copy), uses fixed `170px` dimensions instead of `dp`, has no WebGL context-loss or render-process-gone recovery, and `VictorOverlayService.scheduleDismiss()` calls `mainHandler.removeCallbacksAndMessages(null)` which wipes `sleepTimerRunnable`.
4. **No Genuine Offline Wake Word:** `"Hey Victor"` detection does not exist anywhere in Android (`VoiceInputManager.kt` is one-shot `SpeechRecognizer`), and `VictorOverlayService` lacks `foregroundServiceType="microphone"` / runtime safety for background mic usage on Android 14.
5. **Broken Intelligence / RAG / Provider Pipeline:**
   - `GeminiProvider.isAvailable()` reads `process.env.GEMINI_API_KEY` only, ignoring constructor-injected DB keys from `user_api_settings`, causing `ModelRouter` to silently fall back to `DeterministicProvider` (`"Tactical link established..."`) when env keys are absent.
   - `GeminiProvider` defaults to `gemini-1.5-pro` while `active-provider` / `test` routes reference `gemini-2.0-flash`.
   - `HybridRetriever.searchKnowledge()` omits `embedding` from its `.select(...)` query, `KnowledgeIngestor` never computes/stores embeddings, and `/api/victor/chat` never calls `HybridRetriever` or `ContextAssembler`.
   - Dashboard quick-chat reads `data.reply` while `/api/victor/chat` returns `response`, displaying `"Task acknowledged, boss."` instead of Victor's real answer.
6. **Fabricated Action Execution & Broken Approval Confirmation:**
   - `/api/victor/chat` confirmation path (`isConfirmation`) calls `authorityEngine.confirmApproval()` and returns hardcoded `"Action confirmed: ... Result: The operation has been authorized and dispatched."` **without executing any capability adapter or returning `actionPayload`**.
   - `BUILTIN_ADAPTERS` (`packages/core/src/capabilities/builtin-adapters.ts`) has hardcoded mock stubs for `vic.memory.read`, `vic.conversation.read`, `vic.device.status`, `vic.capability.list`, `vic.task.plan`, `vic.memory.write`, `vic.memory.delete`, `vic.conversation.create`, and `vic.message.send`, and zero adapters for `vic.app.launch`, `vic.call.make`, `vic.file.write`, `vic.notification.send`, etc.
7. **Screen Intelligence Lacks Controls & Vision Pipeline:**
   - `VictorAccessibilityService` captures `rootInActiveWindow` unconditionally without app exclusions, sensitive-screen/password guards, pause toggle, or visible capture status.
   - `ScreenCaptureManager` is not wired into the assistant/companion flow or Android 14 `FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION` lifecycle, and `/api/victor/chat` does not accept/process screen image payloads.
8. **Severe Security Backdoors & Plaintext Secrets:**
   - `apps/web/src/middleware.ts` exempts `/dashboard` and all `/api/*` routes from auth enforcement.
   - `/api/victor/gateway` falls back to dummy `ownerId = '00000000-0000-0000-0000-000000000001'` when unauthenticated.
   - `/api/victor/system` and `/api/setup/migrate` have zero authentication checks; `POST /api/setup/migrate` fabricates `status: 'success'` when unconfigured.
   - `apps/web/src/app/(auth)/login/page.tsx` includes `⚡ QUICK UNLOCK (PIN: 1234)` bypassing auth; `dashboard/page.tsx` and `GlassmorphicSettingsScreen.kt` gate on hardcoded PIN `1234`.
   - `AuthViewModel.kt` + `LoginScreen.kt` expose `⚡ QUICK DEV LOGIN (TEST MODE)` saving `"test_commander_bearer_token"`.
   - `VicSessionManager` and `ModelConfigManager` store tokens and Groq API keys in plaintext Jetpack DataStore without Android Keystore encryption.
   - `AndroidManifest.xml` sets `android:allowBackup="true"`, `android:usesCleartextTraffic="true"`, and `VictorOverlayService` is `exported="true"` with no permission guard.
9. **Dashboard Mismatches & Dead Controls:**
   - `/api/victor/tools` queries non-existent `pending_approvals.status`, `pending_approvals.action_name`, `audit_log.event_type`, `audit_log.details`.
   - `dashboard/page.tsx` Approve/Deny buttons have no `onClick`; RAG results read `r.source`/`r.content` instead of `r.chunk.content`; Integrations and Subsystems Matrix are hardcoded arrays; Settings sliders don't persist.
10. **Zero Android Unit/UI Tests & No Attached Physical Device:** `adb devices -l` shows 0 connected devices; `apps/android` has 0 tests.

---

## Sequenced 10-Mission Recovery Roadmap

| Mission | Focus | Exit Gate |
|---|---|---|
| **Mission 0** | Baseline, Code Audit, Repro, Blocker Ledger | `MASTER_RECOVERY_PLAN.md`, `BLOCKER_LEDGER.md`, `IMPLEMENTATION_PROGRESS.md`, `MISSION_0_EVIDENCE.md` complete |
| **Mission 1** | Android Default Assistant (`VoiceInteractionService`, `Session`, `RecognitionService`, `ACTION_ASSIST`, `RoleManager`, Auth-aware startup & onboarding) | Assistant selectable via `RoleManager` / Settings; cold & warm assist triggers wake Victor; unit tests + debug APK pass |
| **Mission 2** | Living Wolf Companion (`VictorOverlayService`, `WolfOverlay3DView`, local bundled GLB + Three.js offline assets, 178-clip mapping, radial single-tap HUD, double-tap control centre, drag, sleep/wake, WebGL recovery) | Local GLB renders offline in `WolfOverlay3DView`; single companion instance woken by assist; battery-aware & FGS compliant |
| **Mission 3** | Voice & Optional Offline Wake Word (unified `VoiceInputManager`/`VoiceOutputManager`, barge-in interruption, Android 14 mic FGS rules, real offline `"Hey Victor"` engine or honest documented hardware/SDK path) | Voice round-trip & barge-in verified; zero fake `SpeechRecognizer` infinite loops; configurable wake-word toggle & tests pass |
| **Mission 4** | Intelligence, Memory & Hybrid RAG (`/api/victor/chat` authoritative gateway, `GeminiProvider` key/model fix, `HybridRetriever` embedding selection + generation + prompt injection, streaming/fallback, conversation continuity) | Real memories + knowledge chunks reach model prompts; `ModelRouter` DB keys work; streaming + integration tests pass |
| **Mission 5** | Execution & VTE Approval Engine (real capability adapters, fix `confirmApproval` execution path, real Android actions for apps/calls/SMS/notifications/files/reminders/device info, idempotency, verification) | No fake `"authorized and dispatched"` replies; L3 requires explicit user confirmation before executing & verifying outcome |
| **Mission 6** | Screen Intelligence (user-controlled `VictorAccessibilityService` with app exclusions, sensitive-screen filter, pause toggle, visible indicator, `MediaProjection` screenshot flow + multimodal AI analysis) | Screen observation opt-in, sensitive fields redacted, observation never auto-authorizes actions |
| **Mission 7** | Security & Device Reliability (Keystore-encrypted credentials, remove all `1234` / test bypasses, close unauthenticated API/middleware holes, unexport internal services, boot/network/crash recovery, HyperOS battery guidance) | Security audit tests pass; zero hardcoded bypasses; Keystore encryption verified; clean manifest exports |
| **Mission 8** | Functional Control Centre (repair `dashboard/page.tsx`, `/api/victor/tools`, `/api/victor/knowledge`, integrations, settings persistence, approval actions, live device/health sync; dashboard optional for daily use) | All 12 dashboard sections wired to real APIs & DB state; zero hardcoded telemetry/arrays |
| **Mission 9** | End-to-End Acceptance & Release (release APK build, full unit/API/security/UI test suite, ADB deploy & real-world walkthrough on Redmi Note 12 Pro+ 5G if attached, else explicit `BLOCKED` hardware report + instructions) | Release APK built & verified; full test matrix passing; `COMPLETION_LEDGER.md` updated honestly |
