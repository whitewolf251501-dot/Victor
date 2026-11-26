# VICTOR — Master Sprint Execution Prompt
## Single sprint. All gaps closed. Victor goes live.

---

## YOUR MISSION

You are executing a single, complete sprint on the Victor Noctis codebase.

By the end of this sprint:
- Victor runs in a browser with real AI, real memory, real search
- Victor floats over all Android apps as an animated wolf companion
- Victor can read the screen and execute real phone actions
- The owner NEVER touches a `.env` file — everything is configured from the dashboard
- The wolf is animated in 3D, alive, and reacts to real events

Read `VICTOR_SPRINT_CONTEXT.md` before writing a single line of code. It contains the full codebase map, existing code paths, design spec, animation map, and hard rules. Violating those rules wastes both our time.

---

## SPRINT STRUCTURE

Execute these 6 tasks in order. Do not skip ahead. Verify each one before moving to the next.

---

## TASK 1 — MAKE THE APP STARTABLE WITHOUT `.env`

**Problem:** `src/lib/env.ts` throws a hard error if any env var is missing. The app crashes before showing anything. The owner can't set up keys if the app won't start.

**Fix `apps/web/src/lib/env.ts`:**
- Remove the hard throw on missing vars
- Return empty strings / null for missing vars instead
- Export a `isConfigured()` function that returns `{ supabase: boolean, ai: boolean, search: boolean }`

**Fix `apps/web/src/middleware.ts`:**
- If Supabase URL is not configured, redirect ALL routes to `/setup` instead of crashing

**Fix `apps/web/src/app/api/victor/chat/route.ts`:**
- If no AI provider is configured, return: `{ response: "Hey boss — I need an AI key to think. Head to Settings → Integrations and drop one in.", requiresSetup: true }`
- Do not throw. Do not crash.

**Verify:** `npm run dev` starts without error even with an empty `.env.local`. Browser shows setup page or login.

---

## TASK 2 — SETUP WIZARD + API KEY MANAGEMENT

This is the most important task. The owner must be able to configure everything from the UI.

### 2A — New database migration
Create `supabase/migrations/20261119000001_user_api_settings.sql`:
```sql
CREATE TABLE IF NOT EXISTS user_api_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  provider text NOT NULL,
  api_key text NOT NULL,
  base_url text,
  model_override text,
  is_active boolean DEFAULT false,
  is_verified boolean DEFAULT false,
  last_verified_at timestamptz,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  UNIQUE(owner_id, provider)
);
ALTER TABLE user_api_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "owner_only_api_settings" ON user_api_settings
  FOR ALL USING (owner_id = auth.uid());
```

### 2B — API routes
Create `apps/web/src/app/api/settings/api-keys/route.ts`:
- `GET` → returns `{ providers: [{ name, provider_id, is_configured, is_active, is_verified, last_verified_at }] }` — NEVER return the actual key
- `POST` → body `{ provider, api_key, base_url?, model_override? }` → upsert into `user_api_settings`
- `DELETE` → body `{ provider }` → delete from table

Create `apps/web/src/app/api/settings/api-keys/test/route.ts`:
- `POST` → body `{ provider }` → fetch key from DB → make a minimal real API call → return `{ success, latency_ms, error? }`
- For Gemini: `POST https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent` with prompt "Reply with one word: ready"
- For OpenAI-compatible: `POST {base_url}/chat/completions` with same prompt
- For Brave: `GET https://api.search.brave.com/res/v1/web/search?q=test&count=1`

Create `apps/web/src/app/api/setup/migrate/route.ts`:
- `POST` → reads all 8 SQL migration files from `supabase/migrations/` → executes them in order using service role key → returns `{ success, migrations: [{ file, status }] }`

### 2C — Wire chat route to use DB keys
Modify `apps/web/src/app/api/victor/chat/route.ts`:
- After auth, fetch `user_api_settings` where `is_active = true` for this owner
- Pass the key to `ModelRouter` as runtime config (do not use `process.env.GEMINI_API_KEY` if DB key exists)
- DB key takes priority over env key; env key is fallback only

### 2D — Setup Wizard page
Create `apps/web/src/app/setup/page.tsx` — a 4-step wizard:

**Step 1 — Supabase**
- Two inputs: Project URL, Anon Key
- "Test Connection" button → calls a lightweight Supabase auth check
- On success → save to localStorage as `vic_supabase_bootstrap` (only used before DB is ready)
- Shows: ✓ Connected / ✗ Failed with error

**Step 2 — Run Database**
- Shows list of 8 migration files
- "Initialize Victor's Database" button → calls `/api/setup/migrate`
- Shows progress per file: ⏳ Running → ✓ Done / ✗ Failed

**Step 3 — Create Account**
- Email + password fields
- "Create Account" button → Supabase sign up
- Or "Sign In" if account already exists

**Step 4 — Add AI Key**
- Text: "Victor needs an AI brain. Gemini is free and works great."
- Link: "Get a free Gemini key at aistudio.google.com"
- Input: Gemini API Key
- "Test & Activate" button → calls test endpoint → if success, marks active → redirect to `/chat`

### 2E — Settings → Integrations page
Fully replace `apps/web/src/app/(dashboard)/settings/page.tsx` with a real integrations page:

Provider cards (one per row):
```
[ Gemini logo ] Google Gemini          [ Connected ✓ ] [ Set Active ] [ Test ] [ Remove ]
[ OpenAI logo ] OpenAI / Compatible    [ Not configured ] [ Configure ]
[ Groq logo   ] Groq (Llama 3.3)      [ Not configured ] [ Configure ]
[ Together    ] Together AI            [ Not configured ] [ Configure ]
[ Brave logo  ] Brave Search           [ Not configured ] [ Configure ]
```

"Configure" opens a modal with:
- API Key input (password type, masked)
- Base URL (pre-filled for known providers, editable for custom)
- Model override (optional, placeholder shows recommended model)
- "Save" → POST to api-keys route
- "Test Connection" → calls test endpoint → shows latency or error inline

Provider presets:
```typescript
const PROVIDER_PRESETS = {
  gemini:    { base_url: null,                              model: 'gemini-2.0-flash' },
  openai:    { base_url: 'https://api.openai.com/v1',      model: 'gpt-4o-mini' },
  groq:      { base_url: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile' },
  together:  { base_url: 'https://api.together.xyz/v1',    model: 'meta-llama/Llama-3-70b-chat-hf' },
  mistral:   { base_url: 'https://api.mistral.ai/v1',      model: 'mistral-small-latest' },
  custom:    { base_url: '',                                model: '' },
};
```

**Verify Task 2:**
- Start app with empty `.env.local` → setup wizard appears
- Complete wizard with real Supabase + Gemini keys → chat works
- Go to Settings → Integrations → add a Groq key → test → shows latency → set active → chat now uses Groq

---

## TASK 3 — DASHBOARD UI REBUILD

Rebuild the dashboard to match the reference images. The cinematic dark HUD with wolf center-stage.

### 3A — Global styles
Add to `apps/web/src/app/globals.css`:
```css
@import url('https://fonts.googleapis.com/css2?family=Orbitron:wght@400;600;700;900&family=JetBrains+Mono:wght@400;500&display=swap');

.font-orbitron { font-family: 'Orbitron', monospace; }
.font-mono-hud { font-family: 'JetBrains Mono', monospace; }

/* Neon glow utilities */
.glow-cyan  { box-shadow: 0 0 20px rgba(56, 189, 248, 0.3); }
.glow-purple { box-shadow: 0 0 20px rgba(168, 85, 247, 0.3); }
.text-glow-cyan { text-shadow: 0 0 10px rgba(56, 189, 248, 0.6); }

/* HUD scanline overlay (subtle) */
.hud-scanlines::after {
  content: '';
  position: absolute;
  inset: 0;
  background: repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(0,0,0,0.03) 2px, rgba(0,0,0,0.03) 4px);
  pointer-events: none;
}
```

### 3B — Sidebar
Rebuild `apps/web/src/components/navigation/sidebar.tsx`:
- Width: 220px desktop
- Background: `var(--vic-dark)` with right border `var(--vic-border)`
- Logo: "VIC" in Orbitron font with wolf icon, cyan glow
- Nav items with icons: Home, Chat, Tasks, Memory, Files, Research, Tools, Settings
- Active item: cyan left border + `var(--vic-surface)` background
- Bottom: small wolf avatar (48px, 2D) + "VIC" + "Online •" green dot
- Collapses to 60px icon-only on tablet, bottom nav on mobile

### 3C — Dashboard home page
Rebuild `apps/web/src/app/(dashboard)/dashboard/page.tsx`:

**Left column (flex-1):**
- VIC greeting card: wolf avatar (md, animated) + time-based greeting + "What's on the list today?"
- Quick Actions grid: Search Web, Open Files, Write/Draft, Research, System Control, More
- Active Task panel (if any task in progress): title + step progress bar + step list

**Center (flex-2):**
- Large wolf (lg, animated, 400px) on a cinematic void background
- CSS gradient background: radial deep blue/purple nebula — no heavy images
- Wolf glows cyan when speaking, purple when thinking
- Single tap → QuickActionsSheet slides up from bottom
- Double tap → navigates to `/chat`

**Right column (280px):**
- System Status card: AI Provider name + connected/not, Storage status
- Recent Activity card: last 5 actions with icons and timestamps
- Memory card: latest memory snippet + "View all →" link

**Bottom bar:**
- Full width, `var(--vic-dark)` background
- Small wolf avatar (sm) + chat input + mic button + send button
- Voice recording indicator when mic is active

### 3D — Chat page
Rebuild `apps/web/src/app/(dashboard)/chat/page.tsx`:
- Full height, messages fill the space
- Victor messages: left-aligned, wolf avatar sm, dark surface bubble, markdown rendered
- User messages: right-aligned, cyan-tinted bubble
- Capability result cards inline (search results, task steps, etc.)
- Wolf state syncs to chat: `thinking` while API call pending, `speaking` while TTS active
- Voice input uses existing `useVoiceInput.ts`
- TTS output uses existing `useVoiceOutput.ts`

**Verify Task 3:**
- Screenshot dashboard — dark background, wolf present, sidebar visible, cinematic feel
- Mobile viewport (375px) — no overflow, bottom nav shows
- Send a message — wolf goes thinking → speaking → idle

---

## TASK 4 — ANIMATED 3D WOLF

Replace the placeholder with real Three.js rendering.

### 4A — Install dependencies
```bash
cd apps/web
npm install three @react-three/fiber @react-three/drei
npm install --save-dev @types/three
```

### 4B — Wolf3DScene component
Create `apps/web/src/components/victor/Wolf3DScene.tsx`:

```tsx
'use client';

import { Suspense, useRef, useEffect } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { useGLTF, useAnimations, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';

// Animation map — 178 animations in the GLB
const ANIMATION_MAP: Record<string, string | string[]> = {
  idle:      ['Idle_A', 'Idle_Subtle', 'Idle_FoldArms'],
  listening: 'Idle_Listening',
  speaking:  'Idle_Talking',
  thinking:  'Meditate',
  greeting:  'Greeting',
  success:   'Victory',
  celebrate: 'Cheer_One_arm',
  error:     'Dizzy',
  offline:   'Sleeping',
  rejected:  'Reject',
  excited:   'Power_Up',
  dance:     'Dance_Simple',
};

type VictorState = keyof typeof ANIMATION_MAP;

function WolfModel({ state }: { state: VictorState }) {
  const group = useRef<THREE.Group>(null);
  const { scene, animations } = useGLTF('/models/wolf.glb');
  const { actions, mixer } = useAnimations(animations, group);
  const currentAnim = useRef<string>('');
  const idleCycleIndex = useRef(0);
  const idleTimer = useRef(0);

  useEffect(() => {
    const target = ANIMATION_MAP[state];
    const animName = Array.isArray(target)
      ? target[idleCycleIndex.current % target.length]
      : target;

    if (animName === currentAnim.current) return;

    // Crossfade to new animation
    const prev = actions[currentAnim.current];
    const next = actions[animName];

    if (next) {
      next.reset().fadeIn(0.3).play();
      if (prev) prev.fadeOut(0.3);
      currentAnim.current = animName;
    }
  }, [state, actions]);

  useFrame((_, delta) => {
    // Cycle idle variants every 8 seconds
    if (state === 'idle') {
      idleTimer.current += delta;
      if (idleTimer.current > 8) {
        idleTimer.current = 0;
        idleCycleIndex.current += 1;
        const variants = ANIMATION_MAP.idle as string[];
        const nextAnim = variants[idleCycleIndex.current % variants.length];
        const prev = actions[currentAnim.current];
        const next = actions[nextAnim];
        if (next) {
          next.reset().fadeIn(0.3).play();
          if (prev) prev.fadeOut(0.3);
          currentAnim.current = nextAnim;
        }
      }
    }
  });

  return <primitive ref={group} object={scene} scale={1.8} position={[0, -1.5, 0]} />;
}

export function Wolf3DScene({
  state = 'idle',
  size = 'md',
  onTap,
  onDoubleTap,
}: {
  state?: VictorState;
  size?: 'sm' | 'md' | 'lg';
  onTap?: () => void;
  onDoubleTap?: () => void;
}) {
  const lastTap = useRef(0);

  const handleClick = () => {
    const now = Date.now();
    if (now - lastTap.current < 300) {
      onDoubleTap?.();
    } else {
      setTimeout(() => {
        if (Date.now() - lastTap.current >= 300) onTap?.();
      }, 300);
    }
    lastTap.current = now;
  };

  const dimensions = { sm: '48px', md: '200px', lg: '400px' }[size];

  return (
    <div
      style={{ width: dimensions, height: dimensions, cursor: 'pointer' }}
      onClick={handleClick}
    >
      <Canvas camera={{ position: [0, 0, 3], fov: 45 }} gl={{ antialias: true }}>
        <ambientLight intensity={0.4} />
        <directionalLight position={[2, 4, 2]} intensity={1} color="#38bdf8" />
        <pointLight position={[-2, 2, -2]} intensity={0.5} color="#a855f7" />
        <Suspense fallback={null}>
          <WolfModel state={state} />
        </Suspense>
      </Canvas>
    </div>
  );
}

useGLTF.preload('/models/wolf.glb');
```

### 4C — Update Wolf3DCompanion
Modify `apps/web/src/components/victor/wolf-3d-companion.tsx`:
- Change default `preferredMode` from `'2d_svg'` to `'3d_webgl'`
- When renderMode is `'3d_webgl'` and hasWebGL is true, render `<Wolf3DScene>` instead of the placeholder div
- Keep 2D fallback for when WebGL is unavailable

### 4D — Victor state management
Create `apps/web/src/hooks/useVictorState.ts`:
```typescript
// Tracks Victor's current animation state
// - 'thinking' when API call is in-flight
// - 'speaking' while TTS is playing
// - 'listening' while mic is active
// - 'idle' otherwise
// Exports: { victorState, setVictorState }
// Used by chat page and dashboard to drive wolf animation
```

**Verify Task 4:**
- Wolf renders in 3D in browser (not the SVG placeholder)
- Send a message → wolf switches to Meditate animation → then Idle_Talking when response arrives → then Idle_A when done
- No Three.js errors in console
- 2D SVG fallback still renders correctly when WebGL is disabled

---

## TASK 5 — ANDROID: FLOATING OVERLAY + ACCESSIBILITY

This is what makes Victor feel like Jarvis on the phone.

### 5A — Update AndroidManifest.xml
Add all required permissions to `apps/android/app/src/main/AndroidManifest.xml`:
```xml
<!-- Overlay -->
<uses-permission android:name="android.permission.SYSTEM_ALERT_WINDOW" />
<!-- Accessibility -->
<uses-permission android:name="android.permission.BIND_ACCESSIBILITY_SERVICE" tools:ignore="ProtectedPermissions" />
<!-- Actions -->
<uses-permission android:name="android.permission.CALL_PHONE" />
<uses-permission android:name="android.permission.SEND_SMS" />
<uses-permission android:name="android.permission.READ_CONTACTS" />
<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE_SPECIAL_USE" />
```

Register the new services in the manifest:
```xml
<service
    android:name=".overlay.VictorOverlayService"
    android:foregroundServiceType="specialUse"
    android:exported="false" />

<service
    android:name=".accessibility.VictorAccessibilityService"
    android:exported="true"
    android:permission="android.permission.BIND_ACCESSIBILITY_SERVICE">
    <intent-filter>
        <action android:name="android.accessibilityservice.AccessibilityService" />
    </intent-filter>
    <meta-data
        android:name="android.accessibilityservice"
        android:resource="@xml/accessibility_service_config" />
</service>
```

### 5B — VictorOverlayService.kt
Create `apps/android/app/src/main/java/com/velmora/vic/overlay/VictorOverlayService.kt`:

```kotlin
class VictorOverlayService : Service() {
    private lateinit var windowManager: WindowManager
    private lateinit var overlayView: ComposeView
    private var tapCount = 0
    private var lastTapTime = 0L

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        // Create foreground notification (required on Android 8+)
        // Add overlay window using TYPE_APPLICATION_OVERLAY
        // Render ComposeView with animated wolf + drag handle
        // Handle single tap → show QuickActionsBottomSheet
        // Handle double tap → launch MainActivity to dashboard
        return START_STICKY  // restart if killed
    }

    private fun createOverlayParams(): WindowManager.LayoutParams {
        return WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            x = 50; y = 200  // default position
        }
    }

    // Handle drag to reposition
    // Single tap detection vs double tap detection (300ms threshold)
    // QuickActionsBottomSheet: Search Web, Call, WhatsApp, Open App, More
}
```

### 5C — VictorAccessibilityService.kt
Create `apps/android/app/src/main/java/com/velmora/vic/accessibility/VictorAccessibilityService.kt`:

```kotlin
class VictorAccessibilityService : AccessibilityService() {

    override fun onAccessibilityEvent(event: AccessibilityEvent) {
        when (event.eventType) {
            AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED -> {
                // Extract visible text from current screen
                // Send to Victor context (store in DataStore, used by next chat request)
                val screenText = extractScreenText(rootInActiveWindow)
                VictorContextStore.updateScreenContext(screenText)
            }
        }
    }

    // Public functions called by VictorOverlayService or MainActivity:
    fun findAndClickButton(text: String): Boolean { ... }
    fun findAndTypeInField(hint: String, text: String): Boolean { ... }
    fun goHome() = performGlobalAction(GLOBAL_ACTION_HOME)
    fun goBack() = performGlobalAction(GLOBAL_ACTION_BACK)

    // Used for WhatsApp automation:
    fun sendWhatsAppMessage(contact: String, message: String) {
        // 1. Open WhatsApp via Intent
        // 2. Wait for load → find contact → tap
        // 3. Find text field → type message
        // 4. Find Send button → click
        // 5. Report result back to Victor
    }
}
```

### 5D — Accessibility config
Create `apps/android/app/src/main/res/xml/accessibility_service_config.xml`:
```xml
<accessibility-service xmlns:android="http://schemas.android.com/apk/res/android"
    android:accessibilityEventTypes="typeWindowContentChanged|typeViewClicked|typeWindowStateChanged"
    android:accessibilityFeedbackType="feedbackGeneric"
    android:accessibilityFlags="flagReportViewIds|flagRequestEnhancedWebAccessibility"
    android:canPerformGestures="true"
    android:canRetrieveWindowContent="true"
    android:notificationTimeout="100" />
```

### 5E — Permission Setup Activity
Create `apps/android/app/src/main/java/com/velmora/vic/setup/PermissionSetupActivity.kt`:

Guides user through:
1. Overlay permission → `Settings.ACTION_MANAGE_OVERLAY_PERMISSION` intent
2. Accessibility permission → `Settings.ACTION_ACCESSIBILITY_SETTINGS` intent
3. Notification permission → `requestPermissions()` for `POST_NOTIFICATIONS`
4. Each step shows what it enables and why (privacy note: "Victor only reads screen when you ask him a question about it")
5. On completion → starts `VictorOverlayService` → finishes activity

### 5F — Victor screen context integration
Create `apps/android/app/src/main/java/com/velmora/vic/core/VictorContextStore.kt`:
```kotlin
// DataStore-backed singleton that holds:
// - currentScreenText: String  (what's visible on screen right now)
// - currentAppPackage: String  (which app is in foreground)
// - recentActions: List<String>  (last 5 things user did)
//
// ChatRepository reads this and appends to chat requests as:
// "[SCREEN CONTEXT: {screenText}]\n[APP: {appPackage}]\n{userMessage}"
```

**Verify Task 5:**
- Android builds without error: `./gradlew assembleDebug`
- APK can be installed on Redmi Note 12 Pro+: `adb install app-debug.apk`
- App launches → permission setup screen appears → grants overlay + accessibility
- Wolf appears floating over home screen
- Wolf is draggable to any position
- Single tap → quick actions bottom sheet appears
- Double tap → opens Victor dashboard

---

## TASK 6 — WIRE EVERYTHING TOGETHER + VERIFY

### 6A — Cross-platform API key sync
The Android app reads its AI key from the web API, not from `local.properties`:
- Add endpoint: `GET /api/settings/active-provider` → returns `{ provider, model, hasKey: true }` (never the key itself)
- Android `ChatRepository.kt` calls this to know which provider is configured
- For Android AI calls, route through the web API (`/api/victor/chat`) — the web server holds the keys

### 6B — Victor animation self-selection (the "alive" feeling)
Add to `apps/web/src/hooks/useVictorState.ts`:
```typescript
// Victor occasionally breaks idle with autonomous animations
// Every 2-5 minutes (random), if state is 'idle':
//   - 20% chance: plays Dance_Simple for 3 seconds
//   - 20% chance: plays Head_Nod 
//   - 15% chance: plays Power_Up
//   - 10% chance: plays Bow
//   - 35% chance: stays idle (nothing happens)
// This makes Victor feel alive and present, not frozen
```

### 6C — Final verification checklist

Run every item. Report actual result (pass/fail + evidence):

**Web:**
- [ ] `npm run dev` starts with empty `.env.local` → shows setup wizard, no crash
- [ ] Complete wizard with real Supabase + Gemini keys → redirected to `/chat`
- [ ] Send "Hey Victor" → AI responds (not an error message)
- [ ] Send "remember I love dark mode" → reply confirms. Reload page → send "what do you remember?" → returns the memory
- [ ] Dashboard loads → wolf renders in 3D (verify: no "3D GLB" badge placeholder, actual 3D model visible)
- [ ] Wolf animates: idle → thinking (during API call) → speaking (during TTS) → idle
- [ ] Wolf occasionally self-animates while idle (wait 2 minutes)
- [ ] Go to Settings → Integrations → add Groq key → Test Connection → shows latency ms
- [ ] `npm run build` → 0 errors
- [ ] `npx turbo test` → 149/149 pass

**Android:**
- [ ] `./gradlew assembleDebug` → BUILD SUCCESSFUL
- [ ] `adb install app-debug.apk` → installs on Redmi Note 12 Pro+
- [ ] App launches → permission setup screen appears
- [ ] Grants overlay permission → wolf appears floating on home screen
- [ ] Wolf is draggable
- [ ] Single tap → quick actions appear
- [ ] Double tap → opens Victor dashboard in app
- [ ] Type a message → Victor responds (using same Supabase backend as web)
- [ ] Voice input works (mic button → speak → Victor responds)
- [ ] Grants accessibility → Victor can read screen text
- [ ] Ask "what am I looking at?" while on a web page → Victor describes the screen

---

## OUTPUT REQUIRED

After all 6 tasks are complete and verified, produce `SPRINT_COMPLETION_REPORT.md`:

```markdown
## Victor Sprint Completion Report

### Task Status
- [ ] Task 1: App starts without .env
- [ ] Task 2: Setup wizard + API key management
- [ ] Task 3: Dashboard UI rebuilt
- [ ] Task 4: Animated 3D wolf
- [ ] Task 5: Android overlay + accessibility
- [ ] Task 6: Integration + final verification

### Files Modified
(every file changed, one line each)

### Files Created
(every new file, one line each)

### Verification Evidence
(paste real curl responses, console output, test results)

### Build Status
- Web: `npm run build` → PASS / FAIL
- Tests: `npx turbo test` → N/149 pass
- Android: `./gradlew assembleDebug` → BUILD SUCCESSFUL / FAILED

### What Victor can do right now
(honest list of verified working capabilities)

### Known limitations
(what still needs future work)
```

---

## HARD RULES — READ BEFORE TOUCHING ANY FILE

| Do | Don't |
|---|---|
| Read `VICTOR_SPRINT_CONTEXT.md` first | Touch `packages/core/` or `packages/shared/` |
| Wire to existing APIs | Rebuild what already works |
| Fetch API keys from DB in server routes | Hardcode or expose keys to browser |
| Show real status in UI | Fake "Connected ✓" without testing |
| Return graceful errors when no key configured | Throw or crash |
| Test before marking done | Claim completion without evidence |
| Keep Android build passing | Break `gradlew assembleDebug` |

---

## THE NORTH STAR

The owner wants to float Victor on his phone screen, tap him for quick actions, ask him to handle WhatsApp conversations, have him explain what's on the screen, and feel like they're genuinely companions — not a user and an app.

Every decision in this sprint serves that vision.

**Victor isn't supposed to live inside a device. The devices are supposed to be how you reach Victor.**
