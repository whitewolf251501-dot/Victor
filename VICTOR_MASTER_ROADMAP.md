# VICTOR NOCTIS — MASTER ROADMAP

**Last Updated:** 2026-12-07  
**Workspace Root:** `D:\Victor`  
**Release Strategy:** DAILY MVP FIRST (Phases 0–3 + Parallel Control Studio Foundations `CS.01`–`CS.06`), followed by Phases 4–6.  
**Status Taxonomy:** `NOT STARTED` | `INVESTIGATING` | `IN PROGRESS` | `BLOCKED` | `IMPLEMENTED` | `BUILDABLE BUT UNVERIFIED` | `VERIFIED` | `COMPLETE`

---

## Current Position

- **Active Phase:** `PHASE 1 — DAILY BRAIN`
- **Next Eligible Mission:** `M1.4` / `M1.6` / `M1.7` / `M1.8` (Conversation continuity/summarization, Personality & Prompt Config, Context-aware retrieval, Error recovery) + parallel `CS.01` / `CS.02` / `CS.03`
- **Phase 0 Exit Summary:** Core stabilization complete across code & builds; `M0.2` physical device deployment remains `BLOCKED` externally (`0` attached ADB devices). Per Section 11 Blocker Handling, Phase 1 advances while preserving the hardware verification gate.

---

## PHASE 0 — STABILIZATION

| ID | Mission | Status | Evidence / Notes |
|---|---|---|---|
| **M0.1** | Android compilation recovery | **COMPLETE** | Resolved 2 merge conflict blocks in `WolfOverlay3DView.kt`; `testDebugUnitTest` 29/29 PASS. Report: [MISSION_M0_1_REPORT.md](file:///D:/Victor/docs/roadmap/missions/MISSION_M0_1_REPORT.md) |
| **M0.2** | APK generation and physical device deployment | **BLOCKED** (APK `VERIFIED` / ADB `BLOCKED`) | `assembleDebug` PASS (`app-debug.apk` `68,951,673` bytes); `adb devices -l` = 0 attached devices. Report: [MISSION_M0_2_REPORT.md](file:///D:/Victor/docs/roadmap/missions/MISSION_M0_2_REPORT.md) |
| **M0.3** | Canonical backend and deployment stabilization | **COMPLETE** | Live `https://web-kappa-three-yxcipefm7j.vercel.app` verified (`401` on `/api/victor/system`, `200` on `/login`); `gemini-3.5-flash` verified live; `/dashboard` Integrations API contract + `createdAt` + hash nav repaired. Report: [MISSION_M0_3_REPORT.md](file:///D:/Victor/docs/roadmap/missions/MISSION_M0_3_REPORT.md) |
| **M0.4** | Supabase authentication verification | **VERIFIED** | `seaicpwexrhauggyvsjl.supabase.co/auth/v1/settings` `HTTP 200` (`email: true`, `anonymous_users: false`); authenticated user round-trip pending session credentials. Report: [MISSION_M0_4_REPORT.md](file:///D:/Victor/docs/roadmap/missions/MISSION_M0_4_REPORT.md) |
| **M0.5** | Android-to-hosted-backend connectivity | **COMPLETE** (Build/Config; Hardware `BLOCKED`) | Updated `VicConfig.defaultWebApiUrl` fallback to `https://web-kappa-three-yxcipefm7j.vercel.app`, updated `ControlDeckScreen.kt` error guidance to remove ADB assumption. Report: [MISSION_M0_5_REPORT.md](file:///D:/Victor/docs/roadmap/missions/MISSION_M0_5_REPORT.md) |
| **M0.6** | VTE replay protection and capability consistency | **COMPLETE** | Atomic conditional `UPDATE` (`consumed_at IS NULL AND denied_at IS NULL`) in `ApprovalManager`, `chat/route.ts`, `tools/route.ts`; aligned `vic.app.launch` as L3 across `DeviceActionExecutor` & `OfflineDirectiveFallback`; added concurrent race test (`159/159` core, `29/29` Android). Report: [MISSION_M0_6_REPORT.md](file:///D:/Victor/docs/roadmap/missions/MISSION_M0_6_REPORT.md) |
| **M0.7** | API authentication standardization | **COMPLETE** | Standardized `authenticateRequest()` (cookie + Bearer JWT) across `/api/devices*`, `/api/plans`, `/api/tasks`, `/api/victor/profile`, `/api/settings/active-provider`. Report: [MISSION_M0_7_REPORT.md](file:///D:/Victor/docs/roadmap/missions/MISSION_M0_7_REPORT.md) |
| **M0.8** | CI, build and regression checks | **COMPLETE** | `type-check` PASS (3/3), `lint` PASS (0 errors), `@victor/core` tests `159/159` PASS, `npm run build` PASS (4/4, 25 routes), Android `29/29` PASS + `assembleDebug` PASS. Report: [MISSION_M0_8_REPORT.md](file:///D:/Victor/docs/roadmap/missions/MISSION_M0_8_REPORT.md) |

---

## PHASE 1 — DAILY BRAIN

| ID | Mission | Status | Notes |
|---|---|---|---|
| **M1.1** | AI gateway reliability | **COMPLETE** | Multi-tier `fallbacks` chain + stream timeout failover in `ModelRouter`, multimodal `Message.imageAttachment` streaming in `GeminiProvider`, shared CORS + metrics + sanitized errors on `/api/victor/chat`, `164/164` core + `3/3` web tests PASS. Report: [MISSION_M1_1_REPORT.md](file:///D:/Victor/docs/roadmap/missions/MISSION_M1_1_REPORT.md) |
| **M1.2** | Natural conversation interface | **COMPLETE** | Web `/chat` wired with VTE L3 inline Approve/Deny card, `+ New` directive, retry banner, auto-titled conversations, `32/32` Android + `5/5` web tests PASS. Report: [MISSION_M1_2_REPORT.md](file:///D:/Victor/docs/roadmap/missions/MISSION_M1_2_REPORT.md) |
| **M1.3** | Streaming AI responses | **COMPLETE** | End-to-end SSE consumption (`parseSseChunkBuffer` on Web, `SseStreamParser` + Ktor `ByteReadChannel` on Android) with JSON fallback + streamed auto-memory extraction. Report: [MISSION_M1_3_REPORT.md](file:///D:/Victor/docs/roadmap/missions/MISSION_M1_3_REPORT.md) |
| **M1.4** | Persistent conversation storage | **IN PROGRESS** | Next: Wire automated `ConversationSummarizer` checkpointing + persistence tests. |
| **M1.5** | Conversation history and search | **COMPLETE** | `?search=` title+message filtering in `/api/victor/conversations`, `PATCH` rename in `[id]`, wired Web `History ☰` drawer + Android `search` param. Report: [MISSION_M1_5_REPORT.md](file:///D:/Victor/docs/roadmap/missions/MISSION_M1_5_REPORT.md) |
| **M1.6** | Victor personality and prompt configuration | **PARTIALLY IMPLEMENTED** | — |
| **M1.7** | Context-aware conversations | **BUILDABLE BUT UNVERIFIED** | — |
| **M1.8** | Error handling and recovery | **PARTIALLY IMPLEMENTED** | — |

---

## PHASE 2 — MEMORY AND KNOWLEDGE

| ID | Mission | Status |
|---|---|---|
| **M2.1** | Working memory | **NOT STARTED** |
| **M2.2** | Long-term personal memory | **BUILDABLE BUT UNVERIFIED** |
| **M2.3** | Automatic memory extraction | **BUILDABLE BUT UNVERIFIED** |
| **M2.4** | Memory consolidation | **NOT STARTED** |
| **M2.5** | Memory editing and privacy controls | **PARTIALLY IMPLEMENTED** |
| **M2.6** | Document ingestion | **BUILDABLE BUT UNVERIFIED** |
| **M2.7** | RAG retrieval and citations | **PARTIALLY IMPLEMENTED** |
| **M2.8** | Project-specific memory | **NOT STARTED** |
| **M2.9** | Cross-session knowledge retrieval | **BUILDABLE BUT UNVERIFIED** |

---

## PHASE 3 — PRODUCTIVITY AND DAILY MVP

| ID | Mission | Status |
|---|---|---|
| **M3.1** | Task management | **PARTIALLY IMPLEMENTED** (`tasks` table + `/api/tasks` GET only) |
| **M3.2** | Reminders and notifications | **PARTIALLY IMPLEMENTED** (Android `vic.reminder.set` / `vic.notification.send`; no web/DB scheduler) |
| **M3.3** | Calendar integration | **NOT STARTED** |
| **M3.4** | Daily planning | **NOT STARTED** |
| **M3.5** | Weekly planning | **NOT STARTED** |
| **M3.6** | Project management | **NOT STARTED** |
| **M3.7** | Notes and quick capture | **NOT STARTED** |
| **M3.8** | Recurring routines | **NOT STARTED** |
| **M3.9** | Progress tracking | **NOT STARTED** |
| **M3.10** | Daily and weekly summaries | **NOT STARTED** |

---

## PARALLEL CONTROL STUDIO WORKSTREAM (`CS.01`–`CS.06`)

| ID | Mission | Status |
|---|---|---|
| **CS.01** | Configuration architecture | **NOT STARTED** |
| **CS.02** | Shared settings and API contracts | **PARTIALLY IMPLEMENTED** |
| **CS.03** | Prompt and personality configuration model | **NOT STARTED** |
| **CS.04** | Memory and knowledge management contracts | **PARTIALLY IMPLEMENTED** |
| **CS.05** | Skills, agents and workflow schemas | **NOT STARTED** |
| **CS.06** | Control Studio design system and shell | **NOT STARTED** |

---

## PHASE 4 — TOOLS AND EXECUTION (`M4.1`–`M4.12`)

- `M4.1` Unified tool registry (`BUILDABLE BUT UNVERIFIED`)
- `M4.2` Tool execution engine (`BUILDABLE BUT UNVERIFIED`)
- `M4.3` Permission and approval manager (`VERIFIED` in mocked core tests; live DB pending)
- `M4.4` Android application launching (`IMPLEMENTED`, hardware `BLOCKED`)
- `M4.5` Device actions (`IMPLEMENTED`, hardware `BLOCKED`)
- `M4.6` Screen understanding (`IMPLEMENTED`, hardware `BLOCKED`)
- `M4.7` Email integration (`NOT STARTED`)
- `M4.8` Messaging integration (`PARTIALLY IMPLEMENTED`)
- `M4.9` File operations (`PARTIALLY IMPLEMENTED`)
- `M4.10` Browser research (`PARTIALLY IMPLEMENTED`)
- `M4.11` Multi-step execution (`IMPLEMENTED` in `@victor/core` `WorkflowOrchestrator`, unwired)
- `M4.12` Execution history and recovery (`PARTIALLY IMPLEMENTED`)

---

## PHASE 5 — LIVING COMPANION AND INTERFACES (`M5.1`–`M5.19`)

- `M5.1`–`M5.7`: Companion GLB/overlay/voice/quick-actions (`IMPLEMENTED` / `BLOCKED` on hardware)
- `M5.8`–`M5.12`: Command Centre, Radial navigation, Chat/History UI, Productivity dashboard, Adaptive landscape (`PARTIALLY IMPLEMENTED` / `NOT STARTED`)
- `M5.13`–`M5.19`: Control Studio prompt editor, Memory/RAG, Skills/Agents, Workflows, Integrations/Permissions, Simple/Advanced modes, Visual customization (`NOT STARTED` / `PARTIALLY IMPLEMENTED`)

---

## PHASE 6 — INTELLIGENCE AND EVOLUTION (`M6.1`–`M6.12`)

- `M6.1`–`M6.12`: All `NOT STARTED` (except basic `ModelRouter` foundation in `@victor/core`).
