# MISSION 1 EVIDENCE REPORT — ANDROID DIGITAL ASSISTANT

**Date:** 2026-12-01  
**Mission:** Mission 1 — Android Digital Assistant (`VoiceInteractionService`, `Session`, `RecognitionService`, `ACTION_ASSIST`, `RoleManager`, Auth-Aware Startup & Onboarding)  
**Status:** **TESTED** (Implemented, Unit-Tested, Debug APK Built; Physical Device Verification Pending Mission 9)

---

## 1. Root Causes Resolved
1. `VictorVoiceInteractionService.kt` was an empty class; `VictorRecognitionService.kt` had empty `{}` overrides; `VictorVoiceInteractionSessionService.kt` immediately called `hide()` on `onHandleAssist` without checking auth, overlay permission, or keyguard state.
2. `VictorOverlayService.kt` ignored `ACTION_ACTIVATE_ASSISTANT_HUD` sent by `VictorAssistantActivity` and `VictorVoiceSession`.
3. `RoleManager.ROLE_ASSISTANT` availability, request, selection, and revocation tracking did not exist.
4. `VicNavGraph.kt` and `MainActivity.kt` bypassed authentication and onboarding (`startDestination = Screen.Chat.route`), and launched the overlay unconditionally before login.
5. `AndroidManifest.xml` lacked `<queries>` for `android.speech.RecognitionService` (required on Android 11+ to avoid binding failures or self-recursion).

---

## 2. Files Changed / Created
- [AssistantRoleHelper.kt](file:///D:/Victor/apps/android/app/src/main/java/com/velmora/vic/assistant/AssistantRoleHelper.kt) — `RoleManager.ROLE_ASSISTANT` availability/holder check, `Settings.Secure` (`assistant` / `voice_interaction_service`) cross-check, intent builders with `ACTION_VOICE_INPUT_SETTINGS` fallback.
- [AssistantInvocationRouter.kt](file:///D:/Victor/apps/android/app/src/main/java/com/velmora/vic/assistant/AssistantInvocationRouter.kt) — Auth-aware cold/warm routing (`REQUIRE_AUTH`, `WAKE_OVERLAY_HUD`, `OPEN_IN_APP_ASSISTANT`), keyguard & FGS-exception-safe companion wake.
- [VictorVoiceInteractionService.kt](file:///D:/Victor/apps/android/app/src/main/java/com/velmora/vic/assistant/VictorVoiceInteractionService.kt) — `onReady()`, `onLaunchVoiceAssistFromKeyguard()`, `onShutdown()` with live readiness state.
- [VictorVoiceInteractionSessionService.kt](file:///D:/Victor/apps/android/app/src/main/java/com/velmora/vic/assistant/VictorVoiceInteractionSessionService.kt) — Complete `VictorVoiceSession` lifecycle (`onPrepareShow`, `onShow`, `onCreateContentView` fallback HUD, opt-in-guarded `onHandleAssist`, `onHandleScreenshot`, `onHide`, `onDestroy`).
- [VictorRecognitionService.kt](file:///D:/Victor/apps/android/app/src/main/java/com/velmora/vic/assistant/VictorRecognitionService.kt) — Delegating `RecognitionService` bridging to external platform `SpeechRecognizer` while strictly excluding `com.velmora.vic` to prevent self-recursion.
- [VictorAssistantActivity.kt](file:///D:/Victor/apps/android/app/src/main/java/com/velmora/vic/assistant/VictorAssistantActivity.kt) — Cold/warm `ACTION_ASSIST` & `ACTION_VOICE_COMMAND` handler via `AssistantInvocationRouter`.
- [assistant_service_config.xml](file:///D:/Victor/apps/android/app/src/main/res/xml/assistant_service_config.xml) — Complete `voice-interaction-service` metadata (`supportsAssist`, `supportsLaunchVoiceAssistFromKeyguard`, `supportsLocalInteraction`, `settingsActivity`).
- [AndroidManifest.xml](file:///D:/Victor/apps/android/app/src/main/AndroidManifest.xml) — Added `<queries>` for `RecognitionService` & `MAIN`, `singleTop` on `MainActivity`, `singleTask`/`excludeFromRecents`/`noHistory` on `VictorAssistantActivity`.
- [SupabaseClient.kt](file:///D:/Victor/apps/android/app/src/main/java/com/velmora/vic/core/SupabaseClient.kt) — Added synchronized `hasCachedAccessToken` on `VicSessionManager`.
- [VictorContextStore.kt](file:///D:/Victor/apps/android/app/src/main/java/com/velmora/vic/core/VictorContextStore.kt) — Added explicit `screenContextOptedIn` gate (default `false`).
- [VictorOverlayService.kt](file:///D:/Victor/apps/android/app/src/main/java/com/velmora/vic/overlay/VictorOverlayService.kt) — Wired `ACTION_ACTIVATE_ASSISTANT_HUD` and fixed `scheduleDismiss` not to clear `sleepTimerRunnable`.
- [OnboardingPrefs.kt](file:///D:/Victor/apps/android/app/src/main/java/com/velmora/vic/setup/OnboardingPrefs.kt), [OnboardingScreen.kt](file:///D:/Victor/apps/android/app/src/main/java/com/velmora/vic/setup/OnboardingScreen.kt), [PermissionSetupActivity.kt](file:///D:/Victor/apps/android/app/src/main/java/com/velmora/vic/setup/PermissionSetupActivity.kt) — Unified first-run onboarding with live `ON_RESUME` status refresh for Overlay, Mic, Notifications, Default Assistant role, and honest Xiaomi/HyperOS gesture guidance.
- [AuthViewModel.kt](file:///D:/Victor/apps/android/app/src/main/java/com/velmora/vic/auth/AuthViewModel.kt), [MainActivity.kt](file:///D:/Victor/apps/android/app/src/main/java/com/velmora/vic/MainActivity.kt), [VicNavGraph.kt](file:///D:/Victor/apps/android/app/src/main/java/com/velmora/vic/navigation/VicNavGraph.kt), [SettingsScreen.kt](file:///D:/Victor/apps/android/app/src/main/java/com/velmora/vic/settings/SettingsScreen.kt) — Auth-gated startup (`login` -> `onboarding` -> companion/chat), warm `onNewIntent` routing, and Default Assistant role status & revocation card in Settings.
- [AssistantMission1Test.kt](file:///D:/Victor/apps/android/app/src/test/java/com/velmora/vic/assistant/AssistantMission1Test.kt) — 6 JVM unit tests covering role detection, auth/overlay invocation routing, and self-recursion guard.

---

## 3. Verification Commands & Results

| Check | Command | Exit Code | Result |
|---|---|---|---|
| Android Unit Tests + Debug APK | `cd apps/android; .\gradlew testDebugUnitTest assembleDebug` | `0` | `BUILD SUCCESSFUL in 1m 53s` (42 tasks); **6/6** unit tests in `AssistantMission1Test` passed (`0` failed, `0` skipped). |

---

## 4. Remaining Limitations / Notes
- Physical device gesture invocation (`RoleManager` dialog + Android 14 assist gesture on Redmi Note 12 Pro+ 5G) is `BLOCKED` until physical hardware is connected via ADB (tracked for Mission 9).
- Xiaomi/HyperOS hardware power-button shortcuts remain controlled by Xiaomi System Settings and are never falsely claimed as programmatically overrideable.
