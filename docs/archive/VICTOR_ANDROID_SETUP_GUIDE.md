# VICTOR NOCTIS — ANDROID SETUP & DEVICE ONBOARDING GUIDE

**Target Device:** Xiaomi Redmi Note 12 Pro+ 5G (MIUI / HyperOS, Android 14, SDK 34)  
**Package Name:** `com.velmora.vic`  
**APK Location:** `apps/android/app/build/outputs/apk/debug/app-debug.apk`  

---

## 1. Installation via ADB

Connect your phone to your PC via USB with USB Debugging enabled in Developer Options:

```bash
# Check device connection
adb devices

# Install Victor application (replacing existing package if present)
adb install -r apps/android/app/build/outputs/apk/debug/app-debug.apk
```

---

## 2. Permission Configuration Checklist

For Victor to float over other apps and capture voice directives seamlessly, configure the following settings on your phone:

### 2.1 Overlay Permission ("Display over other apps")
1. Open phone **Settings** -> **Apps** -> **Manage Apps**.
2. Select **Victor** (or **Vic**).
3. Tap **Display over other apps** (or **Other permissions** -> **Display pop-up window while running in background**).
4. Set to **Always Allow**.

### 2.2 Microphone Permission
1. In the app settings, tap **App Permissions** -> **Microphone**.
2. Select **Allow only while using the app** (or **Allow all the time** if available for voice wake-up).

### 2.3 Notifications
1. Under **App info**, tap **Notifications**.
2. Ensure **Show notifications** is toggled ON.
3. This maintains the foreground service and provides the quick "Hide" / "Show" / "Stop" companion controls.

---

## 3. Xiaomi / MIUI / HyperOS Battery Optimizations (CRITICAL)

Xiaomi devices employ aggressive background process termination. Follow these steps to ensure Victor's companion service runs 24/7 without being killed:

### 3.1 Autostart Permission
1. Go to **Settings** -> **Apps** -> **Permissions** -> **Autostart**.
2. Find **Victor** and toggle **ON**.

### 3.2 Battery Saver Settings
1. Go to **Settings** -> **Apps** -> **Manage Apps** -> **Victor**.
2. Tap **Battery saver**.
3. Change selection from *MIUI Battery Saver (Recommended)* to **No restrictions**.

### 3.3 Lock in Recent Apps
1. Open Victor from your app drawer.
2. Swipe up and hold to view **Recent Apps**.
3. Long-press on the **Victor** card and tap the **Padlock icon** to lock the app in memory.

---

## 4. Overlay Gesture Quick Reference

| Gesture | Action | Feedback |
|---|---|---|
| **Single Tap** | Opens Quick Action HUD Card | Displays Victor greeting + MIC, DECK, HIDE, and X buttons |
| **Double Tap (<350ms)** | Launches Full Command Deck | Opens `MainActivity` in landscape or portrait |
| **Long Press (450ms)** | Enters Drag Mode | Avatar scales up to 1.15x; drag to any position on screen |
| **Release Drag** | Saves Position | Coordinates automatically saved to `vic_overlay_prefs` |
| **Notification Action "Hide"** | Conceals Avatar | Floating wolf hidden while background service stays warm |
| **Notification Action "Show"** | Reveals Avatar | Floating wolf reappears at last saved position |

---

## 5. Web API Gateway Connection

By default, the Android app dynamically resolves the API host:
- In Android Emulator: `http://10.0.2.2:3000`
- On Physical Phone: Set your local machine's IP (e.g. `http://192.168.1.X:3000`) in `Settings` -> `Server URL` within the app, or host Victor on your private network.

The custom URL persists in Android Jetpack DataStore across app restarts.
