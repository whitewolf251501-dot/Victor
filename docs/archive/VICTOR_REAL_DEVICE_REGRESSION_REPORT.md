# VICTOR REAL DEVICE REGRESSION REPORT

**Date:** 2026-12-09  
**Target Device:** Xiaomi Redmi Note 12 Pro+ 5G (`89o7dmivnjqwmzf6`)

---

## 1. Automated Build & Test Verification (Post-Fix)

| Suite | Command | Result |
|---|---|---|
| TypeScript Type-Check | `npm run type-check` | **PASS** (3/3 packages) |
| ESLint | `npm run lint` | **PASS** (0 errors, 0 warnings) |
| Core Unit Tests | `npm test` (`@victor/core`) | **185/185 PASS** (28 suites) |
| Web Route/SSE Tests | `npm test` (`@victor/web`) | **16/16 PASS** (8 suites) |
| Android Unit Tests | `.\gradlew.bat testDebugUnitTest --no-daemon` | **32/32 PASS** (7 suites) |
| Android APK Build | `.\gradlew.bat assembleDebug --no-daemon` | **BUILD SUCCESSFUL** (`app-debug.apk`, SHA-256 `0275482C1AF0D76312B8B46080B6A3CDE3D77A08AFF33728171D923C6B2EC762`) |

---

## 2. Physical Device Regression Status (`89o7dmivnjqwmzf6`)

- **APK Updated In Place:** `adb -s 89o7dmivnjqwmzf6 install -r` -> `Performing Streamed Install -> Success` (`lastUpdateTime=2026-12-09 11:27:xx`, `firstInstallTime=2026-11-30 23:26:27` preserved).
- **Floating Companion Overlay Rendering:** **PASS (Verified via `screencap`)** — Floating 3D Wolf overlay is now clearly visible on both the Redmi Home screen and over `MainActivity`.
- **Session / 401 Root Cause Confirmed via Logcat:** `VicSessionManager: refreshSession failed: Invalid Refresh Token: Already Used` — caused by `gotrue-kt` rotating single-use Supabase refresh tokens without syncing `SecureCredentialStore`. Fixed with `refreshMutex`, automatic token sync, and stale-session cleanup (`"Session expired or refresh token already used. Please sign in again."` banner verified on screen).
- **Pending User-Interactive Checks (after 1x re-login & optional Vercel deploy of backend changes):**
  1. Sign in once on Redmi to store a fresh synchronized `access_token` + `refresh_token`.
  2. Test floating companion voice (confirming 0 `401` errors) and single/double-tap gestures.
  3. Test `"Remember that my test code is Orion-7"` -> `MEMORY` tab -> fresh conversation retrieval (requires Vercel deploy of `chat/route.ts` fix).
  4. Test `vic.device.info` natural battery response and `vic.reminder.set` Calendar time/timezone pre-fill.
  5. Measure live end-to-end latency against hosted Vercel without `adb reverse`.
