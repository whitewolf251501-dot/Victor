# VICTOR NOCTIS — RELEASE NOTES (v1.0.0-release)

**Release Name:** Sprint 10 Master Release  
**Release Date:** 2026-11-26  
**Target Platform:** Android (Redmi Note 12 Pro+ 5G / Android 14) + Web Control Deck  

---

## 1. What is Victor Noctis?

Victor Noctis is a private, owner-controlled personal AI companion and execution system. He lives on your smartphone as a floating 3D companion, listens to voice commands, remembers personal context over time, executes authorized daily tasks, and provides a mobile-landscape control deck for configuring intelligence and capabilities.

---

## 2. Key Features in v1.0.0

### Living 3D Wolf Companion
- Powered by `retargeted_animations.glb` (13.9 MB, 178 embedded animation clips).
- 12 semantic animation states: `Sleeping`, `LayToIdle`, `Idle_A`, `Idle_Listening`, `Idle_Talking`, `Meditate`, `Walk`, `Dance_Simple`, `Consume`, `Greeting`, `Head_Nod`, `Victory`, `Dizzy`.
- Real-time transitions mapped to companion thinking, listening, and speaking states.

### Floating Android Overlay
- Floats over any application with persistent X/Y coordinate storage across app restarts.
- Single tap: Toggles quick HUD action card (Mic, Deck, Hide, Dismiss).
- Double tap (<350ms): Launches full Command Deck in `MainActivity`.
- Long press (450ms): Visual scale expansion (1.15x) entering fluid drag mode.
- Ongoing foreground notification with Hide/Show and Stop actions.

### Voice & Conversational Intelligence
- Tap-to-talk voice input via Android `SpeechRecognizer` and Web Speech API.
- Indian English (`en-IN`) prioritized for authentic Hinglish tone, with automatic device locale fallback.
- Text-to-speech audio response with calm, deep cadence (pitch: 0.85, rate: 0.9).
- Unified conversational context across all authorized devices.

### Long-Term Memory & RAG
- Supabase Postgres storage for personal memories, preferences, profiles, and instructions.
- Natural voice directives: "remember that...", "forget...", "what do you remember".
- Hybrid semantic retrieval (keyword + vector embeddings) with scored citations.

### Capability Fabric & Victor Trust Engine (VTE)
- 19 built-in capabilities mapped to strict Authority Levels:
  - L0 Observe: Auto-allowed read-only queries.
  - L1 Prepare: Staged actions without external side effects.
  - L2 Execute: Permitted low-risk executions.
  - L3 Approval Required: Cryptographic approval token with 300-second TTL.
  - L4 Restricted: Prohibited kernel actions denied always.
- Android application launching (WhatsApp, YouTube, Settings, Camera, Browser).
- False-success mock fallback completely removed; missing adapters return `NOT_IMPLEMENTED`.

### Mobile-Landscape Control Deck (`/dashboard`)
- 12 comprehensive operational sections:
  1. Command Deck (3D companion, live HUD prompt bar, metrics)
  2. Intelligence (Active provider routing, neural parameters)
  3. Conversations (Searchable session history, resume chat)
  4. Memory Bank (Supabase Postgres CRUD, search, categories)
  5. Knowledge / RAG (Document ingestion, live vector search test)
  6. Database (Supabase connection, 9 applied migration versions)
  7. Tools & Actions (19 capabilities, pending approval queue, audit log)
  8. Access & Security (Paired devices, session status, VTE policy)
  9. Integrations (Masked API keys, connection tests)
  10. Settings (Speech rate, pitch, language, wake-word, companion scale)
  11. System Health (Latency, uptime, sanitized diagnostics bundle export)
  12. Maintenance (Staged release pipeline, rollback safety)

---

## 3. Verified Artifacts

| Component | Path | Checksum (SHA-256) |
|---|---|---|
| **Debug APK** | `apps/android/app/build/outputs/apk/debug/app-debug.apk` | `C0CB3F9DFC19880E4EC0E268D0307E2E4F11C8C56D86E1AE967019D57FD237AE` |
| **Release APK (Unsigned)** | `apps/android/app/build/outputs/apk/release/app-release-unsigned.apk` | `850FC42AED8E31BEC3C16329E999676F0F1AFD5FA00565E0B32D19128AF7315B` |
| **Character Asset** | `apps/web/public/retargeted_animations.glb` | `38AC9F68B3C4258BD4F9AFB5FA3677A34033C0FCE21C04F0D6D7F605A7957EEB` |
