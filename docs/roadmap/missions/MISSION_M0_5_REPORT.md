# MISSION M0.5 REPORT — ANDROID-TO-HOSTED-BACKEND CONNECTIVITY

- **MISSION ID:** `M0.5`
- **MISSION NAME:** Android-to-hosted-backend connectivity
- **STATUS:** `COMPLETE` (Build & Config verified; Physical network test `BLOCKED` on ADB)
- **OBJECTIVE:** Ensure Android defaults to the live HTTPS backend without laptop or ADB reverse tunnel dependency.
- **INITIAL STATE:** `apps/android/local.properties` set `VIC_WEB_API_URL=https://web-kappa-three-yxcipefm7j.vercel.app`, but `VicConfig.kt:40` fell back to unconfigured `https://victor-noctis.vercel.app` and `ControlDeckScreen.kt:189` instructed `adb reverse tcp:3000 tcp:3000`.
- **INVESTIGATION FINDINGS:** Confirmed `network_security_config.xml` enforces HTTPS globally (permitting cleartext only for `localhost`, `127.0.0.1`, `10.0.2.2`), and `ChatRepository.kt` / `MemoriesViewModel.kt` use Bearer JWT refresh retry against `VicConfig.getEffectiveWebApiUrl(context)`.
- **IMPLEMENTATION DETAILS:** Updated `VicConfig.kt` fallback URL to `https://web-kappa-three-yxcipefm7j.vercel.app` and updated `ControlDeckScreen.kt` offline error text to reference network connectivity and Settings Gateway URL.
- **FILES CHANGED:** [VicConfig.kt](file:///D:/Victor/apps/android/app/src/main/java/com/velmora/vic/core/VicConfig.kt), [ControlDeckScreen.kt](file:///D:/Victor/apps/android/app/src/main/java/com/velmora/vic/deck/ControlDeckScreen.kt)
- **TESTS EXECUTED:** `.\gradlew.bat testDebugUnitTest assembleDebug --no-daemon`; live probe of `https://web-kappa-three-yxcipefm7j.vercel.app/api/victor/gateway`.
- **ACTUAL RESULTS:** Android build & unit tests passed (`29/29`), `app-debug.apk` built cleanly; hosted gateway active (`HTTP 401` unauthenticated).
- **INTEGRATION VERIFICATION:** On-device cellular/Wi-Fi HTTP round-trip deferred until device attached (`M0.2`).
- **REMAINING RISKS:** None in config; physical TLS/WebView test pending hardware.
- **EVIDENCE:** Task `348` (`GRADLE_ALL_EXIT=0`).
- **GIT CHECKPOINT:** Included in Phase 0 checkpoint commit.
