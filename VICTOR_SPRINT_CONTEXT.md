# VICTOR — Sprint Context Document
## Read this first. Every word matters.

---

## WHO YOU ARE WORKING FOR

The owner is building Victor Noctis (VIC) — a personal AI companion that lives on his phone and laptop. Not a chatbot. Not an app you open once. A persistent wolf companion that floats over all apps, sees the screen, executes real actions, and feels alive.

Target experience: **Jarvis + Dexter Copilot — but real, on Android.**

---

## WHAT ALREADY EXISTS (DO NOT REBUILD ANY OF THIS)

The codebase is a monorepo at the root. All backend intelligence is complete and unit-tested.

### Repository structure
```
Victor-main/
├── apps/
│   ├── web/                              ← Next.js 15 + Tailwind + TypeScript
│   └── android/                          ← Kotlin + Jetpack Compose
├── packages/
│   ├── core/                             ← ALL intelligence — DO NOT TOUCH
│   └── shared/                           ← Shared types — DO NOT TOUCH
└── supabase/migrations/                  ← 8 SQL files — need to run, not rewrite
```

### What is 100% complete and tested (149 tests passing)
- **Victor Core** — personality, intent, ModelRouter (Gemini + OpenAI-compatible + fallback)
- **Memory system** — Supabase + pgvector hybrid retrieval, auto-extraction, CRUD
- **Conversation system** — history, context assembly, cross-device handover
- **Planning & orchestration** — DAG task planner, retry, recovery
- **Capability registry** — 19 built-in capabilities across L0–L4
- **VTE (Victor Trust & Execution Engine)** — L0–L4 permission enforcement, approval tokens, audit log
- **Web search** — Brave API + DuckDuckGo fallback, already wired
- **Chat API** — `POST /api/victor/chat` — full pipeline: intent → memory → VTE → model → save → respond
- **Memory API** — `/api/victor/memories` CRUD
- **Conversations API** — `/api/victor/conversations`
- **Devices API** — `/api/devices` registration and heartbeat
- **Authentication** — Supabase GoTrue, login page, middleware, server client

### What exists but is broken/incomplete
- **Wolf 3D** — `wolf-3d-companion.tsx` defaults to `'2d_svg'` mode. The GLB is at `apps/web/public/models/wolf.glb` (13.9MB, 178 animations, fully rigged humanoid). The Three.js rendering is NOT implemented — it falls back to a 2D SVG wolf.
- **Dashboard UI** — pages exist at `/chat`, `/dashboard`, `/memories`, `/settings` but the UI does not match the reference design. It's functional but plain.
- **Settings page** — exists but has NO API key management. Keys are hardcoded to `.env` only.
- **Android app** — compiles to APK, but:
  - Only has `INTERNET` and `RECORD_AUDIO` permissions
  - Has NO overlay service
  - Has NO accessibility service
  - Has NO floating wolf
  - Was never installed on a real device
- **`.env.local`** — was never created with real keys. The app crashes on startup without it.

---

## THE 3D WOLF ASSET

**File location:** `apps/web/public/models/wolf.glb`  
**Size:** 13.9 MB  
**Rig:** Humanoid, 70 bones, 1 material, 1 texture  
**Animations:** 178 total

### Animation map for Victor states
```typescript
export const VICTOR_ANIMATION_MAP = {
  idle:       ['Idle_A', 'Idle_Subtle', 'Idle_FoldArms'],  // cycle every 8s
  listening:  'Idle_Listening',
  speaking:   'Idle_Talking',
  thinking:   'Meditate',
  greeting:   'Greeting',
  success:    'Victory',
  celebrate:  'Cheer_One_arm',
  error:      'Dizzy',
  offline:    'Sleeping',
  rejected:   'Reject',
  nod:        'Head_Nod',
  excited:    'Power_Up',
  dance:      'Dance_Simple',        // easter egg
  angry:      'Angry',
  confused:   'Confused',
} as const;
```

---

## ENVIRONMENT VARIABLES — THE BLOCKER

The app currently THROWS AN ERROR on startup if `.env.local` doesn't exist. This must be fixed.

### Current required vars (from `src/lib/env.ts`)
```
NEXT_PUBLIC_SUPABASE_URL          ← blocks everything
NEXT_PUBLIC_SUPABASE_ANON_KEY     ← blocks everything  
SUPABASE_SERVICE_ROLE_KEY         ← blocks server routes
GEMINI_API_KEY                    ← blocks AI
BRAVE_SEARCH_API_KEY              ← optional, has fallback
```

### The fix
Make ALL vars optional in `env.ts`. If Supabase URL is missing, show the Setup Wizard instead of crashing. If Gemini key is missing, show "No AI provider — configure in Settings" instead of throwing.

---

## DESIGN SPEC

### Colors (already defined in `globals.css` — extend, don't replace)
```css
--vic-black: #0a0a0f;
--vic-dark: #111118;
--vic-surface: #1a1a24;
--vic-border: #2a2a3a;
--vic-accent: #38bdf8;      /* cyan */
--vic-purple: #a855f7;      /* purple */
--vic-green: #10b981;       /* success */
--vic-red: #ef4444;         /* error */
--vic-gold: #f59e0b;        /* important */
--vic-text: #e2e8f0;
--vic-muted: #64748b;
```

### Typography
- Headings/logo: `Orbitron` (Google Fonts)
- Body: `Inter` (already configured)
- HUD data: `JetBrains Mono`

### Reference layout (match Image 4 — the dark cinematic HUD screenshot)
```
┌──────────────────────────────────────────────────────────────────────┐
│  [VIC logo]  Velmora Intelligence Commander     [status]      🕐 Live │
├─────────┬────────────────────────────────────┬────────────────────────┤
│ 🏠 Home │                                    │ System Status          │
│ 💬 Chat │    [3D Wolf — center, 400px]       │ AI Provider: Connected │
│ ✅ Tasks│                                    │ CPU / RAM / Storage    │
│ 🧠 Mem  │  "Good evening, Boss."             ├────────────────────────┤
│ 📁 Files│  "What's on the list today?"       │ Recent Activity        │
│ 🔍 Res  │                                    │ Memory updated 2m ago  │
│ 🔧 Tools│  [Quick Actions grid]              │ Web search done 5m ago │
│ ⚙️ Set  │  Search | Files | Draft | More    ├────────────────────────┤
│         │                                    │ Memory snippet         │
│ [avatar]│  [Active Task panel]               │ "User prefers..."      │
│ Online• │  Task name — 3/5 steps             │                        │
├─────────┴────────────────────────────────────┴────────────────────────┤
│  [wolf sm]  Type a message...                              [🎤]  [→]  │
└──────────────────────────────────────────────────────────────────────┘
```

---

## ANDROID — WHAT NEEDS TO BE ADDED

### New permissions required in `AndroidManifest.xml`
```xml
<!-- Overlay -->
<uses-permission android:name="android.permission.SYSTEM_ALERT_WINDOW" />
<!-- Accessibility (screen reading + UI control) -->
<uses-permission android:name="android.permission.BIND_ACCESSIBILITY_SERVICE" />
<!-- Phone calls -->
<uses-permission android:name="android.permission.CALL_PHONE" />
<!-- SMS -->
<uses-permission android:name="android.permission.SEND_SMS" />
<uses-permission android:name="android.permission.READ_SMS" />
<!-- Contacts -->
<uses-permission android:name="android.permission.READ_CONTACTS" />
<!-- Notifications -->
<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE_SPECIAL_USE" />
<!-- Camera (for screen context, future) -->
<uses-permission android:name="android.permission.CAMERA" />
```

### New Android components to add
```
VictorOverlayService.kt      ← WindowManager + TYPE_APPLICATION_OVERLAY floating wolf
VictorAccessibilityService.kt ← reads screen, executes UI actions
VictorForegroundService.kt   ← keeps Victor alive in background
PermissionSetupActivity.kt   ← guides user through granting overlay + accessibility
```

### How the overlay works
```kotlin
// VictorOverlayService extends Service
// Uses WindowManager.addView() with:
//   type = WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
//   flags = FLAG_NOT_FOCUSABLE or FLAG_LAYOUT_IN_SCREEN
//   format = PixelFormat.TRANSLUCENT
// 
// Renders: ComposeView with animated wolf (Lottie or frame-based)
// Single tap → QuickActionsSheet
// Double tap → launches MainActivity to dashboard
// Draggable via onTouch with ACTION_MOVE
```

### How the accessibility service works
```kotlin
// VictorAccessibilityService extends AccessibilityService
// onAccessibilityEvent() receives:
//   - TYPE_WINDOW_CONTENT_CHANGED → extract visible text → send to Victor context
//   - TYPE_VIEW_CLICKED → track user interactions
// 
// performGlobalAction() for:
//   - GLOBAL_ACTION_BACK
//   - GLOBAL_ACTION_HOME
//   - GLOBAL_ACTION_RECENTS
//
// findAccessibilityNodeInfosByText() for:
//   - finding buttons to click (e.g. "Send" in WhatsApp)
//   - finding text fields to type into
```

---

## SUPABASE MIGRATIONS

8 SQL files in `supabase/migrations/`. They are complete and correct. They need to be run against a real Supabase project. Do not modify them.

Order to run:
1. `00000000000000_init.sql`
2. `20261101000001_victor_foundation.sql`
3. `20261101000002_vte_pending_approvals.sql`
4. `20261101000003_vte_hardening.sql`
5. `20261101000004_device_pairing_and_revocation.sql`
6. `20261101000005_memory_knowledge_hardening.sql`
7. `20261101000006_conversation_context_hardening.sql`
8. `20261101000007_planning_orchestration_hardening.sql`

Build a `/api/setup/migrate` route that runs these using the service role key.

---

## API KEY MANAGEMENT — DATABASE TABLE

Add this as a new migration `20261119000001_user_api_settings.sql`:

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

---

## RULES — NON-NEGOTIABLE

1. **Do not touch `packages/core/` or `packages/shared/`** — they are complete, tested, and correct.
2. **Do not rebuild the chat API route** — it works. Only add the API key fetching logic to it.
3. **Do not hardcode any API keys** — keys come from `user_api_settings` table, fetched server-side only.
4. **Wolf animation state must match real events** — speaking animation ONLY while TTS is playing, not faked.
5. **Every UI status must reflect reality** — "Connected ✓" only after a real test call succeeds.
6. **Do not break the Android build** — `gradlew assembleDebug` must still pass after all changes.
7. **Do not expose secrets to the browser** — API keys are fetched in server-side API routes only.
8. **The owner never edits `.env` files** — that is the entire point of the Settings → Integrations page.

---

## WHAT THE OWNER WANTS (IN HIS WORDS)

> "Victor floats on my screen. I activate him, ask him to flirt with a girl on WhatsApp while I'm gone — he does it. I'm watching a reel, I ask what that product is — he finds it and sends me a link. He sees me playing games too much — he closes it. He overlays on everything. Single tap = quick actions. Double tap = dashboard. He's alive — sleeping, reacting, dancing. He knows me. We're companions."

This is the north star. Every decision should serve this vision.

---

*Victor Noctis — Velmora Intelligence Commander*  
*"Victor isn't supposed to live inside a device. The devices are supposed to be how you reach Victor."*
