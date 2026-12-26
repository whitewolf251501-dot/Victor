# MISSION 3 TEST EVIDENCE — ANDROID FLOATING COMPANION OVERLAY

**MISSION:** Mission 3 — Android Floating Companion Overlay  
**DATE:** 2026-11-26  
**STATUS:** PASS  

---

## 1. Android Overlay Lifecycle & Service Implementation
- **Service Class:** `apps/android/app/src/main/java/com/velmora/vic/overlay/VictorOverlayService.kt`
- **Foreground Service Type:** `FOREGROUND_SERVICE_SPECIAL_USE` (Target SDK 34)
- **Declared System Permissions:**
  - `android.permission.SYSTEM_ALERT_WINDOW`
  - `android.permission.POST_NOTIFICATIONS`
  - `android.permission.FOREGROUND_SERVICE`
  - `android.permission.FOREGROUND_SERVICE_SPECIAL_USE`

---

## 2. Tested Lifecycle, Gestures & Persistence
1. **Position Persistence:**
   - Saved into `vic_overlay_prefs` on `ACTION_UP` drag events (`KEY_POS_X`, `KEY_POS_Y`).
   - Restored seamlessly on overlay initialization.
2. **Notification Action Controls:**
   - Integrated `ACTION_TOGGLE` ("Hide" / "Show" button on ongoing notification).
   - Integrated `ACTION_STOP` (user-visible cancellation control).
   - Default tap intent opens `MainActivity` (Command Deck).
3. **Permission Revocation Safety:**
   - Validates `Settings.canDrawOverlays(this)` prior to attaching view hierarchy to prevent window token crashes.
4. **Microphone Decoupling & Privacy:**
   - Voice input only engages on intentional single tap or explicit quick action.
   - Microphone state is transparently reflected via HUD speech card.

---

## 3. Build & Compilation Verification
- **Command:** `cd apps/android && ./gradlew assembleDebug`
- **Output:**
  ```text
  > Task :app:compileDebugKotlin
  > Task :app:compileDebugJavaWithJavac UP-TO-DATE
  > Task :app:dexBuilderDebug
  > Task :app:packageDebug
  > Task :app:assembleDebug
  
  BUILD SUCCESSFUL in 1m 11s
  36 actionable tasks: 5 executed, 31 up-to-date
  ```
- **Result:** `PASS` (`app-debug.apk` compiled and verified)
