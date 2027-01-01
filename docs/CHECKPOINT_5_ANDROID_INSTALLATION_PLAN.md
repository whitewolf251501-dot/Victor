# CHECKPOINT 5 — ANDROID INSTALLATION & DEVICE TEST PLAN

**Status:** **PROPOSED — NOT INSTALLED** (awaiting owner approval).

## 1. APK & Device Compatibility Verification (Read-Only Facts)
| Property | Local Built APK | Installed on Xiaomi `89o7dmivnjqwmzf6` |
|---|---|---|
| Path / Package | `D:\Victor\apps\android\app\build\outputs\apk\debug\app-debug.apk` | `com.velmora.vic` (`pid 30478` running) |
| Application ID | `com.velmora.vic` | `com.velmora.vic` |
| Version | `versionCode=1`, `versionName=1.0.0` | `versionCode=1`, `versionName=1.0.0` |
| SDK | `minSdk=26` (`output-metadata.json`) | Android **14** (API **34**), `targetSdk=34` |
| Signing / Flags | Debug-signed APK | `DEBUGGABLE`, signature `[36d6b42f]` |
| Size | **71,345,286 bytes (~68.04 MB)** | Updated `2026-12-28 14:50:59` (pre-Checkpoint 1–3) |
| SHA-256 | `7C6ED9D684E5967E7CDF5F4EB2EE04ED0EFA24B8A4E5CE2A810DF1710408F7B6` | — |

- **Compatibility Verdict:** Compatible for **in-place debug update (`adb install -r`)** only if signed with the same local debug keystore. **Do NOT uninstall** (would wipe app data). No release keystore exists; release signing remains a separate owner decision (`MF-06`).

## 2. Permissions Check
- Already granted: `RECORD_AUDIO`, `POST_NOTIFICATIONS`, `READ_SMS`, `SEND_SMS`.
- Not granted in `dumpsys`: **`SYSTEM_ALERT_WINDOW`** (check MIUI "Display over other apps" toggle manually if floating overlay fails to appear), `CALL_PHONE`, `CAMERA`, `READ_CONTACTS`.

## 3. Authorized Execution Procedure (Run Only After Owner Approval)
```powershell
# 1. Confirm SHA-256 matches before install
Get-FileHash "D:\Victor\apps\android\app\build\outputs\apk\debug\app-debug.apk" -Algorithm SHA256

# 2. In-place install (preserves app data; aborts safely if signature differs)
adb -s 89o7dmivnjqwmzf6 install -r "D:\Victor\apps\android\app\build\outputs\apk\debug\app-debug.apk"

# 3. Verify launch & zero fatal crashes
adb -s 89o7dmivnjqwmzf6 shell pidof com.velmora.vic
adb -s 89o7dmivnjqwmzf6 logcat -d -s AndroidRuntime:E
```

## 4. Physical-Device Acceptance Checklist
1. Sign out and sign back in — confirm **Groq API key is preserved** (`CRIT-05`).
2. Trigger TTS reply, barge in / interrupt — confirm **wake word resumes** (`CRIT-06`).
3. Change TTS rate/pitch/language, force-stop & relaunch — confirm **settings persist** (`MAJ-12`).
4. Test `hi-IN` / `gu-IN` STT input (`MAJ-13`).
5. Open chat 3D wolf view — confirm smooth render or 3.5s 2D fallback watchdog (`UX-08`).
6. Confirm MIUI overlay permission if using floating HUD.

## 5. Rollback
Keep the existing installed APK or backup via `adb shell pm path com.velmora.vic` / `git revert` prior to installing.
