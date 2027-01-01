# VICTOR FRONTEND REALITY AUDIT (THREE-PART ARCHITECTURE PRESERVED)

**Scope:** `D:\Victor\apps\web\src\**` (10 pages, 2 layouts, 43 component/helper files, 4 hooks, `manifest.json`, `sw.js`).  
**Design Invariant:** Preserve the existing **three-part frontend structure** (Part A: Access & Bootstrap, Part B: Command Centre, Part C: Control Studio). Do **not** replace it with a new layout architecture.

---

## 1. Exact Inventory of Active vs. Legacy Frontend

- **Active Pages (4):** `/` (`app/page.tsx` redirect), `/command` (`<VictorApp />`), `/setup` (4-step wizard), `/login` (owner auth).
- **Legacy Redirect Stubs (6 — REMOVE):** `/chat`, `/dashboard`, `/memories`, `/productivity`, `/settings`, `/studio` under `app/(dashboard)/`.
- **Active Layout (1):** `app/layout.tsx`.
- **Legacy Layout (1 — REMOVE):** `app/(dashboard)/layout.tsx` (still runs `getUser()` + `profiles` DB query before redirecting to `/command`!).
- **Route Boundaries (`error.tsx`, `loading.tsx`, `not-found.tsx`, `global-error.tsx`):** **0.** Active `/command` has **zero `ErrorBoundary`**.
- **Dead Hooks (2 — REMOVE):** `useNetworkStatus.ts` (also leaks `setTimeout`!), `useVictorState.ts`.
- **Active Hooks (2):** `useVoiceInput.ts` (default `850ms` silence, `450ms` final — not 1.5s as docs claim), `useVoiceOutput.ts` (`rate: 1.02, pitch: 0.96`).

---

## 2. Meaningless, Fake, Delusional, Broken & Redundant UI Elements

| Element | File:Line | Reality | Action |
|---|---|---|---|
| `"Victor Core · Connected"` badge | `components/victor/shell/top-bar.tsx:37-40` | **Hardcoded green pill** — ignores network/backend failures. | **Improve:** Bind to real `/api/victor/gateway` health + online listener. |
| `"Prototype access only..."` login banner | `components/victor/access/access-frame.tsx:23` | **False copy** — auth is real server-side HttpOnly session. | **Remove/rewrite copy.** |
| `"Saved on this screen. Prototype state only."` | `components/victor/ui/primitives.tsx:379` | **False copy** — saves persist to Supabase. | **Rewrite copy.** |
| Recovery key download says `"prototype... does not store outside this tab"` | `components/victor/access/recovery-key-step.tsx:34-38` | **False copy** left from prototype phase. | **Rewrite copy.** |
| Studio Workflows `"Mock visual builder..."` & Integrations `"Nothing is connected yet."` | `lib/victor/modules.ts:183,191` | Contradicts live integrations. | **Update descriptions / wire workflows.** |
| Capability **Approval toggles** | `command/intelligence.tsx:46-54,100-108` | Calls `saveCapability()` which **unconditionally throws** (`live-service.ts:539`). | **Remove toggle or make read-only badge** until real VTE override exists. |
| **"Regenerate recovery key"** button | `studio/security.tsx:39-52,85-87` | Calls `regenerateRecoveryKey()` which **unconditionally throws** (`live-service.ts:113`). | **Implement real API route or remove button.** |
| **"Proposed for your review (N)"** panel | `command/memory.tsx:68-72` | Renders empty box with only `<p className="sr-only">`. | **Fix:** Render actual proposed memories or hide panel. |
| **Delegation activity / log** panels | `command/overview.tsx:218`, `agent-operations.tsx:76` | Always empty (`listDelegationEvents()` returns `[]`). | **Merge into Execution Log** (`execution_records`). |
| **Raw JSON debug panel** | `command/intelligence.tsx:120-158` | Dumps truncated `JSON.stringify().slice(0, 1200)` for 5 routes. | **Remove from user UI** (or move behind dev flag). |
| Unused `interrupted` state | `command/chat.tsx:65` | Written 3 times, never rendered. | **Remove or display interrupted indicator.** |
| Dead 3D companion `Wolf3DScene.tsx` | `components/victor/Wolf3DScene.tsx` | 0 imports; pulls 13.9 MB `public/retargeted_animations.glb` + Three.js deps. | **Remove** (or intentionally mount in `chat.tsx`). |

---

## 3. Three-Part Frontend Improvement Plan (Preserving Structure)

### Part A — Access & Bootstrap (`login`, `setup`, `access/*`)
- **Retain:** Owner password, 6-digit PIN, recovery key, lockout countdown.
- **Fix:** Remove prototype copy; add `catch` blocks on network errors in `login/page.tsx:375,421`; fix `setup/page.tsx:214,577` redirecting to `/chat` instead of `/command`; fix `setup/page.tsx:379` ("8 migrations" → real count); fix `manifest.json` `start_url: "/chat"` → `"/command"`.

### Part B — Command Centre (`command/*` — 9 modules)
- **Retain:** `overview`, `chat`, `my-day`, `memory`, `knowledge`, `devices`.
- **Merge:** Fold `tasks.tsx` into `my-day.tsx` (eliminates duplicate task lists & duplicate `GET /api/tasks`). Fold `agent-operations.tsx` empty delegation log into real `execution_records` history.
- **Simplify:** Move `command/intelligence.tsx` capability diagnostics into Studio (`tools-skills.tsx`), keeping Command strictly operational.
- **Fix:** Render real error states when `useVictorQuery` returns `error` (currently stuck on `"Loading …"`); add confirmation dialogs on `knowledge.tsx` deletes; add `AbortController` to `openDocument()`.

### Part C — Control Studio (`studio/*` — 12 modules)
- **Retain:** `overview`, `identity`, `memory-engine`, `knowledge`, `tools-skills` + `power-packs-panel`, `integrations`, `security`, `preferences`.
- **Improve:**
  - `studio/workflows.tsx`: Wire directly to existing `POST /api/victor/workflows/execute` instead of mock visual builder.
  - `studio/integrations.tsx`: Remove duplicate direct `fetch('/api/settings/api-keys')` (already fetched by `useIntegrations()`). Add confirm dialog on key disconnect.
  - `studio/tools-skills.tsx`: Use cached studio hook instead of bypassing cache with raw `fetch('/api/victor/studio')`.
  - `studio/intelligence.tsx`: Display actual active model name + provider from `/api/settings/active-provider`.
  - `studio/agents.tsx`: Clarify single-owner agent orchestration status vs. future multi-agent plans.

### Shared Shell (`AppShell`, `TopBar`, `RadialDock`, `use-victor-data.ts`)
- Sync `AppShell` active module to URL query/hash (`?ws=command&m=chat`) so browser Back and Refresh preserve state.
- Wrap `VictorApp` in `ErrorBoundary` and add `app/error.tsx` + `app/global-error.tsx`.
- Add in-flight request deduplication to `use-victor-data.ts` (`cachedToolsPayload` race).
- Remove entire legacy `app/(dashboard)/` tree, `components/navigation/`, `StudioThemeProvider.tsx`, and 52 KB `dashboard-custom.css`.

---

## 4. Electron (`apps/desktop`) & Android Frontend Reality

- **Electron (`apps/desktop`):** **Broken & heavily mocked.** Fails to launch (`tsconfig.json` `noEmit: true`), exposes literal `Owner PIN: 1234`, fakes Supabase connection & pgvector ingest alert, stores Groq key in `localStorage`. Recommendation: **Retire `apps/desktop`** and consolidate desktop UX on `apps/desktop-companion` (connected to local bridge) + Web PWA.
- **Android (`apps/android`):** Functional Compose app with 3 redundant wolf renderers (`WolfAvatar`, `WolfCompanion3DView`, `WolfOverlay3DView`). Needs watchdog on `WolfCompanion3DView` to prevent infinite spinner if WebGL stalls.
