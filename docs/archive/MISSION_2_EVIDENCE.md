# MISSION 2 EVIDENCE REPORT — LIVING WOLF COMPANION

**Date:** 2026-12-01  
**Mission:** Mission 2 — Living Floating Wolf Companion (`VictorOverlayService`, `WolfOverlay3DView`, `WolfCompanion3DView`, `CompanionStateController`, Local Offline GLB + Three.js Assets)  
**Status:** **TESTED** (Implemented, Unit-Tested, Debug APK Built; Physical Device Verification Pending Mission 9)

---

## 1. Root Causes Resolved
1. `WolfOverlay3DView.kt` and `WolfCompanion3DView.kt` previously loaded Three.js from public CDNs (`cdnjs.cloudflare.com`, `cdn.jsdelivr.net`) and `retargeted_animations.glb` from `http://localhost:3000/`, failing offline or without PC `adb reverse`.
2. `WolfOverlay3DView` used raw `170px` dimensions instead of `dp` scaling, lacked WebGL `webglcontextlost`/`webglcontextrestored` handling, lacked `onRenderProcessGone` crash recovery, and lacked battery-aware rendering throttling.
3. `VictorOverlayService.kt` had a hidden-child visibility bug (`bubbleCard` was made visible while inner `bubble` remained `View.GONE`), reset `activeConversationId = null` on every voice turn, ignored `VoiceOutputManager.isTtsEnabled`, and cancelled `sleepTimerRunnable` in `scheduleDismiss()`.

---

## 2. Files Changed / Created
- **Local Offline 3D Assets (`apps/android/app/src/main/assets/`):**
  - `models/retargeted_animations.glb` (13,902,920 bytes, 178 animation clips)
  - `three/build/three.core.js`, `three/build/three.module.js`, `three/examples/jsm/loaders/GLTFLoader.js`, `three/examples/jsm/utils/BufferGeometryUtils.js`, `three/examples/jsm/utils/SkeletonUtils.js`
  - [wolf_scene.html](file:///D:/Victor/apps/android/app/src/main/assets/companion/wolf_scene.html) — Offline Three.js ESM scene indexing all 178 clips, supporting `idle`/`breathing`/`sleeping`/`waking`/`listening`/`thinking`/`speaking`/`celebrating`/`confused`/`angry`/`error`/`offline`/`nod`/`walking`, autonomous idle clip cycling, `webglcontextlost`/`webglcontextrestored`, responsive `resize`, and battery-aware FPS throttling (`active`=45fps, `idle`=24fps, `sleeping`=12fps, `paused`=0fps).
- [VictorLocalAssetClient.kt](file:///D:/Victor/apps/android/app/src/main/java/com/velmora/vic/overlay/VictorLocalAssetClient.kt) — Local APK asset `WebViewClient` (`https://appassets.androidplatform.net/assets/...`) with MIME resolution and `onRenderProcessGone` crash recovery.
- [CompanionStateController.kt](file:///D:/Victor/apps/android/app/src/main/java/com/velmora/vic/companion/CompanionStateController.kt) — Shared native companion state machine enforcing valid transitions and forbidding `CELEBRATING` without `verifiedExecutionId`.
- [WolfOverlay3DView.kt](file:///D:/Victor/apps/android/app/src/main/java/com/velmora/vic/overlay/WolfOverlay3DView.kt) — Unified floating 3D view with loading spinner, 2D Canvas HUD fallback (`FallbackWolfCanvasView`), WebGL context-loss & render-process recovery, and clean `release()` lifecycle.
- [WolfCompanion3DView.kt](file:///D:/Victor/apps/android/app/src/main/java/com/velmora/vic/chat/WolfCompanion3DView.kt) — Reuses `wolf_scene.html` + `VictorLocalAssetClient` + `CompanionStateController`, defaulting `enable3D = true` in [ChatScreen.kt](file:///D:/Victor/apps/android/app/src/main/java/com/velmora/vic/chat/ChatScreen.kt).
- [VictorOverlayService.kt](file:///D:/Victor/apps/android/app/src/main/java/com/velmora/vic/overlay/VictorOverlayService.kt) — Single-instance overlay (`isRunning`), `dp`-scaled wolf & radial quick actions (`MIC`, `CHAT`, `DECK`, `HIDE`), double-tap Control Centre launch, `touchSlop` drag with screen bounds clamping and `SharedPreferences` coordinate persistence, `ACTION_SCREEN_OFF`/`ACTION_SCREEN_ON` battery pause/resume, preserved `activeConversationId`, and `isTtsEnabled` check.
- [CompanionMission2Test.kt](file:///D:/Victor/apps/android/app/src/test/java/com/velmora/vic/companion/CompanionMission2Test.kt) — 5 JVM unit tests covering state transitions, unverified-success guard, sleep/wake transitions, asset MIME types, and clip key mappings.

---

## 3. Verification Commands & Results

| Check | Command | Exit Code | Result |
|---|---|---|---|
| Android Unit Tests + Debug APK | `cd apps/android; .\gradlew testDebugUnitTest assembleDebug` | `0` | `BUILD SUCCESSFUL in 2m 16s`; **11/11** unit tests passed (`AssistantMission1Test` 6/6 + `CompanionMission2Test` 5/5); `app-debug.apk` built (`27,099,274` bytes with bundled offline GLB + Three.js). |

---

## 4. Remaining Limitations / Notes
- Live 60fps WebGL rendering and multi-app overlay touch gestures on physical Redmi Note 12 Pro+ 5G hardware remain `BLOCKED` until physical ADB deployment in Mission 9.
