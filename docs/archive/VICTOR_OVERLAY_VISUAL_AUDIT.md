# VICTOR OVERLAY VISUAL & INTERACTION AUDIT
## Dexter Copilot Living Companion Visual Parity Inspection

**Audit Date:** 2026-11-27  
**Auditor:** Independent Visual & Interaction Verification Engine  
**Target:** Android Floating Companion Overlay (`com.velmora.vic`)  
**Reference Target:** Dexter Copilot / Jarvis Living Companion Reference Art  
**Audit Policy:** Brutal honesty. No claims based on code presence alone. Real runtime visual demonstration.  

---

## 1. Executive Verdict: FAIL (DEXTER-STYLE PARITY NOT ACHIEVED)

The claimed "Living Companion" in the Android overlay does **NOT** meet the owner's visual vision of a Dexter-style living companion.

While the Android background service, window management flags, drag gesture logic, and notification controls are implemented, the visual rendering element inside the floating overlay is **a static 2D vector icon (`ImageView` with `R.drawable.ic_wolf_logo`)**. It is **not** rendering the 3D animated humanoid wolf (`retargeted_animations.glb`), does **not** play idle/breathing/sleeping/talking animations over third-party apps, and currently behaves like a conventional launcher bubble rather than an autonomous living companion.

---

## 2. Criterion-by-Criterion Audit Matrix

| Criterion | Target Experience (Dexter Reference) | Current Android Implementation | Classification | Root Cause / Evidence |
|---|---|---|---|---|
| **3D Animated Character in Overlay** | Autonomous 3D wolf in black leather jacket rendered directly on screen without container. | `ImageView(this).apply { setImageResource(R.drawable.ic_wolf_logo) }` | **FAIL** | Line 230 in `VictorOverlayService.kt`. Uses a static 130x130 Android vector drawable instead of a WebGL / Filament / Sceneview 3D renderer. |
| **Not a Static Bubble / Launcher** | Living character with visible depth, fur, lighting, and expressions. | Flat 2D wolf silhouette inside a touch target. | **FAIL** | It is precisely a static launcher bubble. `WolfCompanion3DView.kt` was written but only placed inside `ChatScreen.kt` (in-app activity), never inside `VictorOverlayService.kt`. |
| **Transparent Background** | No rectangular box or app card bounding the companion. | `PixelFormat.TRANSLUCENT` set on WindowManager, but avatar is bounded by standard ImageView layout. | **PARTIAL** | Translucent window is configured, but speech bubble uses a rigid rectangular card (`#091321` border `#20caff`) rather than an organic HUD overlay. |
| **Animation States (Idle, Breathing, Sleep, Talk)** | Continuous idle breathing, head turns, sleep when inactive, talking lip/jaw sync. | Static image with CSS-like scale animation on long-press (1.15x). Zero skeletal animations. | **FAIL** | 178 clips in `retargeted_animations.glb` are completely dormant in the overlay service. |
| **Single Tap — Quick-Action HUD** | Toggles futuristic radial or curved HUD quick actions. | Toggles horizontal linear layout card with text buttons: `MIC`, `DECK`, `HIDE`, `X`. | **PARTIAL** | Functionality exists in code, but visual presentation is a plain Android `LinearLayout` with colored rectangles, not a cybernetic HUD. |
| **Double Tap — Open Control Deck** | Launches full companion dashboard. | `now - lastTapTime < 350` launches `MainActivity` with `FLAG_ACTIVITY_NEW_TASK`. | **PASS (IN CODE)** | Successfully triggers activity launch to open the main app. |
| **Long Press — Smooth Dragging** | 450ms long press expands character and allows free dragging across screen. | `mainHandler.postDelayed(longPressRunnable, 450)` scales wolf to 1.15x; touch move updates `params.x/y`. | **PASS (IN CODE)** | Drag physics and gesture disambiguation are implemented. |
| **Position Persistence** | Avatar remembers screen coordinates after service restart. | `getSharedPreferences("vic_overlay_prefs", MODE_PRIVATE)` stores `pos_x` and `pos_y` on `ACTION_UP`. | **PASS (IN CODE)** | Code correctly reads saved position on service start. |
| **Hide / Show Without Killing Service** | Companion hides smoothly; background intelligence remains hot. | Foreground notification actions "Hide" and "Show" toggle `overlayContainer.visibility = GONE/VISIBLE`. | **PASS (IN CODE)** | Background service and audio pipelines stay active while hidden. |
| **Overlay Across Third-Party Apps** | Floats over Instagram, YouTube, WhatsApp, browser, home screen. | `WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY` configured. | **NOT VERIFIED (NO HARDWARE)** | Requires physical hardware installation and MIUI/HyperOS "Display over other apps" permission verification. |

---

## 3. Discrepancy Analysis: Dexter Reference vs Reality

### Reference Vision (`docs/design_references/Victor_ Your Neon AI Companion.png`)
1. **The Character:** A 3D anthropomorphic furry wolf in a black leather jacket, with expressive blue eyes, glowing cyan ear/chest accents, and fluid body language.
2. **The Overlay:** The wolf stands or sits directly on the glass of your phone screen. When idle, he leans forward or blinks. When you speak, his ears perk up. When he speaks, his mouth moves and an ambient holographic audio wave pulses beneath him.
3. **The Quick HUD:** Curved pill buttons floating organically near his paws: `[Search Web]`, `[Check Tasks]`, `[Open Files]`, `[Play Music]`.

### Current Code Reality (`apps/android/.../VictorOverlayService.kt`)
1. **The Character:** An Android `ImageView` displaying `R.drawable.ic_wolf_logo` (a flat monochromatic geometric logo).
2. **The Overlay:** A small square icon with an adjacent flat navy rectangle showing `"Victor Noctis standing by."`
3. **The Quick HUD:** Four small boxed buttons labeled `MIC`, `DECK`, `HIDE`, `X` inside an Android `LinearLayout`.

---

## 4. Architectural Defect & Why 3D Was Omitted in Overlay

1. **Why `WolfCompanion3DView.kt` Was Not Used in `VictorOverlayService`:**
   - In `apps/android`, `WolfCompanion3DView.kt` was implemented as an Android `WebView` that loads an internal HTML/JS Three.js bundle from `file:///android_asset/`.
   - Running a heavy hardware-accelerated `WebView` inside a `TYPE_APPLICATION_OVERLAY` window requires careful memory management, alpha transparency handling (`view.setBackgroundColor(0)`), and WebGL context lifecycle handling.
   - Instead of bridging `WolfCompanion3DView` into the overlay, `VictorOverlayService.kt` took a shortcut and instantiated a basic `ImageView`.
2. **Result:** The overlay compiles and runs, but looks like a generic floating button rather than an AI companion.

---

## 5. What Needs to Be Redesigned for True Dexter Parity

1. **Overlay Surface Replacement:**
   - Replace `val wolf = ImageView(this)` in `VictorOverlayService.kt` with a transparent, hardware-accelerated 3D renderer:
     - **Option A (Recommended):** Google Sceneview / Filament Android library (`io.github.sceneview:arsceneview`), loading `retargeted_animations.glb` directly with native Vulkan/OpenGL rendering and zero WebView overhead.
     - **Option B (Bridge):** Embed `WolfCompanion3DView` (transparent WebGL Three.js) directly into the overlay `WindowManager` layout.
2. **Organic HUD Arc:**
   - Redesign the Quick Actions bubble from a flat `LinearLayout` to an animated arc/fan HUD matching the reference art.
3. **State Machine Binding:**
   - Wire the 3D model's animation clips (`Idle_A`, `Idle_Listening`, `Idle_Talking`, `Sleeping`) to the overlay's voice input and TTS playback states in real time.
