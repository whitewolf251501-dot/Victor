# VICTOR RECOMMENDED TARGET ARCHITECTURE

**Invariant Preserved:** Keep the **8 underlying systems** and the **three-part frontend architecture** (Part A: Access & Bootstrap, Part B: Command Centre, Part C: Control Studio). Consolidate and remove dead/duplicate layers without redesigning Victor's identity.

---

## 1. Key Consolidation Decisions

1. **Retire `apps/desktop` (Electron):** Broken build, hardcoded PIN `1234`, mocked cockpit. Use **Web PWA** (`/command`) + **native Rust `apps/desktop-companion`** (wired to `windows-agent` / local bridge) instead.
2. **Delete dead legacy web shell:** Remove `app/(dashboard)/`, `components/navigation/`, `StudioThemeProvider.tsx`, `Wolf3DScene.tsx` + 13.9 MB `retargeted_animations.glb`, unused Three.js packages, `useNetworkStatus.ts`, `useVictorState.ts`, and 52 KB `dashboard-custom.css`.
3. **Single source of truth for auth:** Validate Supabase session once in `middleware.ts` and pass verified user/claims via internal signed header or request-scoped helper (eliminating 2×–4× redundant `getUser()` calls).
4. **Single source of truth for capabilities:** Generate `TOOL_SPECS`, `DEVICE_CAPABILITIES`, and VTE policy table from **one** canonical registry so `/api/victor/tools`, `/api/victor/chat`, `skill-engine.ts`, and `SKILL.md` can never drift again.
5. **Real `pgvector` in Supabase:** Migrate `memories.embedding` and `knowledge_chunks.embedding` from `double precision[]` to `vector(768)` with HNSW index + `match_memories` / `match_knowledge_chunks` SQL RPCs. Eliminates JS full-table scans and the 200-chunk ceiling.
6. **Persist serverless state in Postgres:** Move `IdempotencyManager`, `SessionManager.validateSession()`, rate limits, and bootstrap tokens out of module-level memory `Map`s.
7. **Voice-first hybrid path:** Add optional **Gemini Live API** WebSocket session (ephemeral token minted server-side; all tool calls routed through VTE) alongside true token-streaming SSE + Groq Whisper / Kokoro / Piper fallback.

---

## 2. Target Three-Part Frontend Flow

```mermaid
flowchart TB
    subgraph PartA["Part A: Access & Bootstrap"]
        Login["/login\nReal copy, catch blocks"]
        Setup["/setup\nFixed probes, -> /command"]
    end

    subgraph Shell["Unified Shell (URL-synced + ErrorBoundary + Live Health Badge)"]
        TopBar["TopBar (real /api/victor/gateway health)"]
        Radial["RadialDock"]
    end

    subgraph PartB["Part B: Command Centre (6 focused modules)"]
        Overview["Overview"]
        Chat["Chat (Live Voice / True SSE)"]
        MyDay["My Day (merged Tasks)"]
        Memory["Memory (soft-delete + undo)"]
        Knowledge["Knowledge (AbortCtrl + confirm)"]
        Devices["Devices (real pairing + heartbeat)"]
    end

    subgraph PartC["Part C: Control Studio (consolidated)"]
        Identity["Identity & Prefs"]
        Models["Intelligence & Active Model"]
        Tools["Tools, Skills & Packs (no fake toggles)"]
        Workflows["Workflows (wired to /api/victor/workflows/execute)"]
        Integrations["Integrations (deduped fetch)"]
        Security["Security (real recovery regen)"]
    end

    PartA --> Shell
    Shell --> PartB
    Shell --> PartC
```

---

## 3. Target Unified Client/Backend Boundaries

- **Web (`apps/web`):** Next.js 15 PWA, `start_url: "/command"`, fixed `sw.js` (`503` offline errors), excluded public PWA assets in `middleware.ts`.
- **Android (`apps/android`):** One shared lifecycle-managed Ktor `HttpClient` with proper SSE timeout, fixed wake-word barge-in resume, persisted TTS settings, user-selectable `en-IN`/`hi-IN`/`gu-IN` STT, watchdog on 3D views, `unregister()` in `NetworkMonitor`, scoped sign-out cleanup.
- **Windows Companion Stack:** Merge control contract between `apps/desktop-companion` (`BCryptGenRandom` token, non-blocking async accept loop, cached DIB buffer) and hardened `apps/windows-agent` (`fs.realpathSync()`, remove default `node` allowlist, real interactive approval).
- **Supabase:** 22 tables upgraded with `pgvector` HNSW indexes, atomic DB sequence for `messages.sequence_number`, `deleted_at` soft-delete on `memories`/`productivity_items`, explicit `WITH CHECK` on `user_api_settings`, drop 5 redundant indexes, remove `combined_pending_migrations.sql` from active migrations folder.
