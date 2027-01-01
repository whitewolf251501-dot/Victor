# CHECKPOINT 4 — ANDROID READINESS REPORT

**Mode:** Strictly Read-Only device inspection + local debug build only. No APK installed on device. No release keystore created or altered.

## 1. Local Build Verification
- **Command:** `.\gradlew.bat assembleDebug --no-daemon` (`apps/android`)
- **Result:** **`BUILD SUCCESSFUL` in 1m 12s** (`ASSEMBLE_EXIT=0`, 38 actionable tasks: 4 executed, 34 up-to-date)
- **Output APK:** `D:\Victor\apps\android\app\build\outputs\apk\debug\app-debug.apk`
- **Exact Size:** **71,345,286 bytes (~68.04 MB)**
- **Timestamp:** `2026-12-31 14:01:15` (includes Checkpoint 1–3 fixes: `CRIT-05`, `CRIT-06`, `MAJ-12`, `MAJ-13`, `MIN-07`, `PERF-07`, `UX-07`, `UX-08`).
- **Unit Tests (Checkpoint 3):** `gradlew.bat testDebugUnitTest --no-daemon` → **`BUILD SUCCESSFUL` (`exit 0`)**.

## 2. Connected Physical Device Inspection (Read-Only ADB)
- **Device Serial:** `89o7dmivnjqwmzf6`
- **Model:** Xiaomi `22101316UP` (`rubypro_in`)
- **Android Version / SDK:** Android **14** (API **34**)
- **Installed Package:** `com.velmora.vic` (`versionName=1.0.0`, `versionCode=1`, `minSdk=26`, `targetSdk=34`)
- **Flags:** `DEBUGGABLE HAS_CODE ALLOW_CLEAR_USER_DATA`
- **Current Process:** **Running (`pid 30478`)**
- **Last Installed/Updated on Device:** `2026-12-28 14:50:59` *(older than today's rebuilt `app-debug.apk` — Checkpoint 1–3 fixes are NOT yet installed on the phone)*.

## 3. Permissions Snapshot (`dumpsys package com.velmora.vic`)
| Permission | Device Status | Impact |
|---|---|---|
| `RECORD_AUDIO` | `granted=true` | Voice input / Vosk wake word ready |
| `POST_NOTIFICATIONS` | `granted=true` | Notifications ready |
| `READ_SMS` / `SEND_SMS` | `granted=true` (`GRANTED_BY_ROLE`) | SMS tools ready |
| `BIND_NOTIFICATION_LISTENER_SERVICE` | Registered (`VictorNotificationListenerService`) | Listener declared |
| `SYSTEM_ALERT_WINDOW` | **`granted=false`** in dumpsys | Verify floating overlay AppOps toggle in MIUI settings |
| `CALL_PHONE` | `granted=false` | Calling actions require user prompt / dialer intent |
| `CAMERA` / `READ_CONTACTS` | `granted=false` | Not granted |

## 4. Blockers & Required Owner Authorization
1. **In-place debug install approval:** Run `adb -s 89o7dmivnjqwmzf6 install -r apps\android\app\build\outputs\apk\debug\app-debug.apk` to test Checkpoint 1–3 fixes on device without wiping data.
2. **Release keystore decision (`MF-06`):** No release keystore exists; production Play/release signing requires owner-managed keystore creation and secure offline backup.
3. **Device acceptance tests pending after install:** sign-out preserves Groq key, wake word resumes post-barge-in, TTS prefs survive restart, `hi-IN`/`gu-IN` STT, and 3D wolf WebGL watchdog fallback.
