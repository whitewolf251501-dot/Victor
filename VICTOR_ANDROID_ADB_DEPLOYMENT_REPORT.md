# VICTOR — ANDROID ADB DEPLOYMENT & DEVICE VERIFICATION REPORT (UPDATED)

**Execution Date:** 2026-11-27  
**Execution Type:** Clean Uninstallation, Rebuild, and Reinstallation with Mobile Landscape Control Deck  
**Target Hardware:** Xiaomi Redmi Note 12 Pro+ 5G (`22101316UP` / `rubypro_in`)  
**Android OS:** Android 14 (API Level 34, Architecture `arm64-v8a`)  
**Target Package:** `com.velmora.vic`  
**Git Branch:** `main` (Head commit: `72676fa`, uncommitted changes preserved)  

---

## Executive Summary

Per owner directive, the previous installation was completely purged via `adb uninstall com.velmora.vic`. The application was updated and rebuilt with two critical structural upgrades:
1. **Mobile Landscape Control Deck (`ControlDeckScreen.kt`):** Completely replaced the legacy 3-tab static screen (`DIRECTIVE`, `MEMORY`, `TERMINAL`). Now, launching the app or double-tapping Victor immediately opens the full **Mobile Landscape Control Deck** featuring the 3D animated character, curved holographic orbit navigation, live waveform HUD, and 12 operational sections.
2. **GestureDetector & WindowManager Re-measuring (`VictorOverlayService.kt` & `WolfOverlay3DView.kt`):** Replaced touch listeners with Android's official `GestureDetector`:
   - Single tap reliably toggles the Quick Actions HUD card (`MIC`, `CONTROL DECK`, `HIDE`, `DISMISS`).
   - Fixed the WindowManager overlay clipping bug by invoking `windowManager.updateViewLayout` and `requestLayout` whenever the HUD card is shown or dismissed, guaranteeing the HUD bubble is measured and rendered on screen.
   - Double tap directly launches the Mobile Landscape Control Deck.
   - Long press scales Victor up by 1.18x and enables smooth dragging across the screen, persisting coordinates in `SharedPreferences`.

---

## 1. Fresh Installation Telemetry

| Parameter | Execution Result | Status |
| :--- | :--- | :---: |
| **Clean Uninstall** | `adb uninstall com.velmora.vic` ➔ `Success` | **PASS** |
| **Port Reverse** | `adb reverse tcp:3000 tcp:3000` (Direct local Next.js Control Deck bridge) | **PASS** |
| **Fresh APK Install** | `Performing Streamed Install -> Success` | **PASS** |
| **Package Verification** | `/data/app/.../com.velmora.vic-.../base.apk` | **PASS** |
| **Overlay Permission** | `appops set SYSTEM_ALERT_WINDOW allow` ➔ `SYSTEM_ALERT_WINDOW: allow` | **PASS** |
| **Runtime Permissions** | `RECORD_AUDIO`: Granted, `POST_NOTIFICATIONS`: Granted | **PASS** |

---

## 2. Activity & Foreground Service State

- **Primary Destination:** `MainActivity` launches directly into `Screen.Deck.route` (`ControlDeckScreen.kt`), locking/orienting to landscape for the cockpit experience.
- **Companion Overlay Service:** `VictorOverlayService` runs with `isForeground=true`, persistent ongoing notification `victor_overlay_channel`, and transparent 3D character surface `WolfOverlay3DView.kt`.
- **Active Windows in WindowManager:**
  - `Window #13 Window{c0f9a8b u0 com.velmora.vic}` (`appop=SYSTEM_ALERT_WINDOW`)
  - `Window #16 Window{... com.velmora.vic.MainActivity}` (Mobile Landscape Control Deck)
- **Runtime Exceptions:** 0 crashes, 0 fatal exceptions, 0 ANRs.

---

## 3. Evidence Artifacts Captured

1. [device_redmi_control_deck_landscape.png](file:///D:/Victor/docs/visual_audit_evidence/device_redmi_control_deck_landscape.png) (3.86 MB) — Full resolution screen capture of the Mobile Landscape Control Deck on the physical Redmi Note 12 Pro+ screen.
2. [device_redmi_tap_hud.png](file:///D:/Victor/docs/visual_audit_evidence/device_redmi_tap_hud.png) (3.91 MB) — Full resolution screen capture after single-tap interaction.
3. [device_redmi_mainactivity_deck.png](file:///D:/Victor/docs/visual_audit_evidence/device_redmi_mainactivity_deck.png) (193 KB) — Screen capture of the launcher and landscape deck transition.
