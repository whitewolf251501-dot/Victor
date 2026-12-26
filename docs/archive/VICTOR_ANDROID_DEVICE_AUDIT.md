# VICTOR ANDROID DEVICE AUDIT

**Audit Date:** 2026-12-09  
**Target Device:** Xiaomi Redmi Note 12 Pro+ 5G (`89o7dmivnjqwmzf6`, `22101316UP`, `rubypro_in`)  
**OS / ABI:** Android 14 (SDK 34), `arm64-v8a`, HyperOS `V816`

---

## 1. Package, Signing & In-Place Update Verification

| Check | Pre-Update State | Post-Update State |
|---|---|---|
| **Package** | `com.velmora.vic` (`DEBUGGABLE`) | `com.velmora.vic` (`DEBUGGABLE`) |
| **Version** | `versionCode=1`, `versionName=1.0.0` | `versionCode=1`, `versionName=1.0.0` |
| **First Install Time** | `2026-11-30 23:26:27` | `2026-11-30 23:26:27` (**Preserved**) |
| **Last Update Time** | `2026-12-02 23:15:16` | `2026-12-09 09:58:09` (**Updated in place**) |
| **Signing Certificate** | `CN=Android Debug` (SHA-256 `a7091bf5bef56ee07e876027e75811e67e49f7d19132c516161dd02888857607`) | Exact match with `apps/android/app/build/outputs/apk/debug/app-debug.apk` |
| **APK Artifact** | Pulled `base.apk` (66,291,593 bytes) | `app-debug.apk` (68,951,673 bytes, SHA-256 `0723E4EB82D48AFF387D7F2053E1D0694E0434E6697282192483E8040FD2E43F`) |
| **Install Command** | — | `adb -s 89o7dmivnjqwmzf6 install -r apps/android/app/build/outputs/apk/debug/app-debug.apk` -> `Success` |
| **ADB Reverse** | None (`adb reverse --list` empty) | None (`adb reverse --list` empty) |

---

## 2. Permissions & System Services State

- `SYSTEM_ALERT_WINDOW`: `allow` (`VictorOverlayService` running as foreground service `foregroundId=202611`, channel `victor_overlay_channel`)
- Default Digital Assistant (`settings get secure assistant`): `com.velmora.vic/.assistant.VictorVoiceInteractionService` (active service)
- Runtime Permissions: `RECORD_AUDIO=granted`, `POST_NOTIFICATIONS=granted`, `READ_SMS=granted`, `SEND_SMS=granted`, `CALL_PHONE=denied`, `READ_CONTACTS=denied`
- Accessibility (`enabled_accessibility_services`): Empty (`VictorAccessibilityService` not enabled)

---

## 3. Real-Device Validation Matrix

| Feature | Result | Evidence |
|---|---|---|
| **Session & Settings Preservation** | **PASS** | `victor@shlok.com`, Groq key/model (`openai/gpt-oss-120b`), and `https://web-kappa-three-yxcipefm7j.vercel.app` preserved across `adb install -r`. |
| **Cold Launch & 3D Companion (`DIRECTIVE`)** | **PASS** | `MainActivity` launched (`pid=16670`), 3D Wolf rendered (`3D MODE: ON (TAP FOR 2D)`), 0 crashes/ANRs. |
| **Hosted Memory Bank (`MEMORY`)** | **PASS** | Loaded cleanly from hosted backend (`No memories stored in the neural ledger yet.`). |
| **Hosted Control Deck (`CONTROL DECK`)** | **PASS** | WebView loaded `https://web-kappa-three-yxcipefm7j.vercel.app` in landscape (`● ONLINE`, `12/12 SECTIONS VERIFIED`), zero `adb reverse`. |
| **Settings (`SETTINGS`)** | **PASS** | Displays `Xiaomi 22101316UP`, `Android 14 (API 34)`, `ONLINE`, `L0-L4 ACTIVE`. |
| **Floating Overlay (`VictorOverlayService`)** | **ISSUE FOUND** | `Window #13` (`frame=[185,967][515,1297]`, `mViewVisibility=0x0`) was allocated, but did not render visibly on the Home screen and did not open the radial menu on ADB tap `(350, 1130)`. |
| **Text/Voice Chat, Memory Write, L3 Approval** | **NOT TESTED (Blocked by HyperOS ADB restriction)** | HyperOS silently drops `adb shell input text` (`Compose Focus: Owner FocusChanged(true)` fired, no text entered); requires manual user input or Mission 08 verification. |
| **Wake-Word, Accessibility, MediaProjection, Offline** | **NOT TESTED** | Requires manual user interaction / permission dialogs on device. |
