# MISSION 3 EVIDENCE REPORT — VOICE & WAKE WORD

**Date:** 2026-12-01  
**Mission:** Mission 3 — Unified Voice Pipeline, Barge-In Interruption, Android 14 Mic FGS Compliance & Optional Offline "Hey Victor" Wake Word  
**Status:** **TESTED** (Implemented, Unit-Tested, Debug APK Built; Physical Microphone/Vosk Runtime Pending Mission 9)

---

## 1. Android VoiceInteractionService & Hardware Support Investigation
- Android's `VoiceInteractionService.createAlwaysOnHotwordDetector(...)` requires `@SystemApi` privileged permissions (`CAPTURE_AUDIO_HOTWORD` / `MANAGE_HOTWORD_DETECTION` granted only to preinstalled OEM/GMS system apps), which are blocked for user-installed apps (`com.velmora.vic`).
- **Real Supported Architecture Implemented:** Optional user-controlled offline keyword spotting using **Vosk (`com.alphacephei:vosk-android:0.3.47`)** + `AudioRecord` (16kHz PCM mono) inside a dedicated Android 14 `foregroundServiceType="microphone"` service (`WakeWordForegroundService`) with an explicit mic privacy indicator notification and Pause/Stop controls. Never uses a fake `SpeechRecognizer` loop.

---

## 2. Files Changed / Created
- [build.gradle.kts](file:///D:/Victor/apps/android/app/build.gradle.kts) — Added `com.alphacephei:vosk-android:0.3.47` and `net.java.dev.jna:jna:5.13.0@aar`.
- [AndroidManifest.xml](file:///D:/Victor/apps/android/app/src/main/AndroidManifest.xml) — Added `FOREGROUND_SERVICE_MICROPHONE` permission and `WakeWordForegroundService` (`exported="false"`, `foregroundServiceType="microphone"`).
- [VoiceSessionCoordinator.kt](file:///D:/Victor/apps/android/app/src/main/java/com/velmora/vic/voice/VoiceSessionCoordinator.kt) — Unified state coordinator (`IDLE`, `WAKE_LISTENING`, `LISTENING`, `THINKING`, `SPEAKING`, `ERROR`), duplicate-activation debounce lock, barge-in TTS interruption, and automatic wake-word pause/resume around active speech & TTS.
- [VoiceInputManager.kt](file:///D:/Victor/apps/android/app/src/main/java/com/velmora/vic/voice/VoiceInputManager.kt) — Integrated with `VoiceSessionCoordinator`, RMS dB flow, transient `ERROR_RECOGNIZER_BUSY` single retry, and double-submit guard.
- [VoiceOutputManager.kt](file:///D:/Victor/apps/android/app/src/main/java/com/velmora/vic/voice/VoiceOutputManager.kt) — Added `AudioFocusRequest` (`AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK`), configurable rate/pitch/language persistence, `VoiceSessionCoordinator` start/done sync, and speech text cleaning.
- [WakeWordConfig.kt](file:///D:/Victor/apps/android/app/src/main/java/com/velmora/vic/voice/WakeWordConfig.kt) — DataStore persistence for opt-in wake-word toggle (default `false`), sensitivity, battery-saver pause, and cooldown.
- [WakeWordDetectorParser.kt](file:///D:/Victor/apps/android/app/src/main/java/com/velmora/vic/voice/WakeWordDetectorParser.kt) — Pure Kotlin `kotlinx.serialization` Vosk JSON parser, RMS VAD energy pre-gate, false-positive partial filter, and cooldown debouncer.
- [WakeWordModelManager.kt](file:///D:/Victor/apps/android/app/src/main/java/com/velmora/vic/voice/WakeWordModelManager.kt) — On-demand Vosk small Indian-English model downloader/verifier (`vosk-model-small-en-in-0.4.zip`) with zip-slip protection; honestly reports `NotInstalled` until downloaded.
- [WakeWordEngine.kt](file:///D:/Victor/apps/android/app/src/main/java/com/velmora/vic/voice/WakeWordEngine.kt) — Real `AudioRecord` + Vosk grammar `["hey victor", "victor", "[unk]"]` detector with RMS VAD gate.
- [WakeWordForegroundService.kt](file:///D:/Victor/apps/android/app/src/main/java/com/velmora/vic/voice/WakeWordForegroundService.kt) — Dedicated mic FGS with privacy notification (`Pause` / `Stop`) and `ACTION_SCREEN_OFF`/`ACTION_SCREEN_ON` battery pause.
- [SettingsScreen.kt](file:///D:/Victor/apps/android/app/src/main/java/com/velmora/vic/settings/SettingsScreen.kt) — Added Wake Word toggle, Vosk model download/remove UI, and sensitivity slider.
- [VoiceMission3Test.kt](file:///D:/Victor/apps/android/app/src/test/java/com/velmora/vic/voice/VoiceMission3Test.kt) — 5 JVM unit tests covering wake phrase parsing, false-positive filtering, RMS/sensitivity scaling, cooldown debounce, duplicate-activation lock, and speech text sanitization.

---

## 3. Verification Commands & Results

| Check | Command | Exit Code | Result |
|---|---|---|---|
| Android Unit Tests + Debug APK | `cd apps/android; .\gradlew testDebugUnitTest assembleDebug` | `0` | `BUILD SUCCESSFUL in 1m 21s`; **16/16** unit tests passed (`AssistantMission1Test` 6/6 + `CompanionMission2Test` 5/5 + `VoiceMission3Test` 5/5); `libvosk.so` & `libjnidispatch.so` packaged in `app-debug.apk`. |

---

## 4. Remaining Limitations / Notes
- Offline `"Hey Victor"` requires downloading the ~36 MB Vosk acoustic model once in Settings (or pre-placing it in app files dir) and `RECORD_AUDIO` permission.
- Live microphone acoustic capture and wake-word latency on physical Redmi Note 12 Pro+ 5G hardware remain `BLOCKED` until Mission 9 physical ADB verification.
