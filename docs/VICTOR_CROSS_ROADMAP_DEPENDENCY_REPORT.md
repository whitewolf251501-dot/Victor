# VICTOR CROSS-ROADMAP DEPENDENCY REPORT

**Audit Date:** 1 January 2027 (IST)  
**Scope:** Dependencies, premature artifacts, conflicts, duplicates, missing interfaces, and technical debt between Roadmap 1 and Roadmap 2.

---

## 1. Hard Dependency Map (Roadmap 2 → Roadmap 1)

| Roadmap 2 Capability | Required Roadmap 1 Foundation | Current Roadmap 1 State | Unblocked? |
|---|---|---|---|
| Layered Prompt & Identity (`R2-P1`) | Versioned config store (`R1-P6-01`), Auth/RLS (`SEC-11`) | Config store built & mounted; `SEC-11` unapplied on live DB | **NO** |
| Social & Adaptive Expression (`R2-P2`) | Low-latency streaming LLM + live Gemini verification | Local streaming built; live prod latency unverified | **NO** |
| 6-Tier Relationship Memory (`R2-P3`) | Persistent Postgres + `pgvector` HNSW + soft-delete `deleted_at` | Core tables live (16/16); Phase 3 migration absent (HTTP 400) | **NO** |
| Understanding Master Mission (`R2-P4`) | Knowledge ingestion, hybrid retrieval, provenance fields | Base RAG works locally; `pgvector` + provenance schema missing | **NO** |
| Autonomous Mission Intelligence (`R2-P5`) | Unified capability registry + VTE L0–L4 + verified receipts | Registry (50 caps) & VTE complete locally; live Brave/Resend blocked | **NO** |
| Proactive Interaction Engine (`R2-P6`) | Android/Desktop presence, reliable notifications, quiet-hour prefs | `ProactiveAssistantEngine` generates basic nudges only; Xiaomi unattached | **NO** |
| Decision Intelligence (`R2-P7`) | `ResponseSelfEvaluator` (`MFC-04`), honest capability introspection | `ResponseSelfEvaluator` is dead code (0 callers) | **NO** |
| Character Voice (`R2-P8`) | Verified web/Android STT+TTS, language selection (`en-IN`/`hi-IN`/`gu-IN`) | Local code built; physical Xiaomi audio test pending | **NO** |

---

## 2. Roadmap 2 Components Already Built Prematurely?
- **No unsafe/premature activation found.** `apps/web/src/app/api/victor/config/route.ts:144,228` enforces `roadmap2Activated: false`.
- **Safe infrastructure preparation present:** The Phase 6 `ConfigurationEditor` (`apps/web/src/components/victor/studio/configuration-editor.tsx`) and `/api/victor/config` are intentionally built as Roadmap 1 `R1-P6-01` infrastructure, and zero config values leak into `chat/route.ts`.
- **Mild overlap:** `packages/core/src/intelligence/proactive-engine.ts` already implements basic factual suggestions (`overdue_alert`, `upcoming_event`, `routine_nudge`, `focus_recommendation`), which overlaps partially with future `R2-P6` but lacks quiet hours, cooldowns, and dismissal state.

---

## 3. Architectural Conflicts & Duplicate Implementations

| Issue | Locations | Impact |
|---|---|---|
| **Two desktop stacks coexist** | `apps/desktop/` (legacy Electron, literal PIN `1234` at `cockpit.html:267`) vs. `apps/desktop-companion/` (Rust companion) | Security risk + confusion; `apps/desktop/` should be deleted (`C2`) |
| **Two web dashboard trees coexist** | `apps/web/src/app/command/` (active) vs. `apps/web/src/app/(dashboard)/` (legacy) | Maintenance confusion & dead code (`C3`) |
| **Dual prompt config shapes** | Legacy `promptConfig` in `packages/core/src/personality.ts` vs. new `versionedConfig.layeredPrompts` in `apps/web/src/app/api/victor/config/route.ts` | Must unify into a single reader when Roadmap 2 unlocks |
| **Dead/unwired core exports** | `ResponseSelfEvaluator` (`packages/core/src/intelligence/self-evaluator.ts`), `pruneExpiredMemories` (`packages/core/src/memory/memory-manager.ts:436`) | Misleading API surface if assumed active |
| **Unused large assets & backups** | `apps/web/public/retargeted_animations.glb`, `dashboard-custom.css`, `pet_bundle_phase35_backup/`, `phase35/36` EXEs, `.chrome-profile/` | Repo bloat (`C4`–`C9`) |

---

## 4. Missing Interfaces Before Roadmap 2 Unlock
1. **Prompt composition bridge:** Adapter mapping `versionedConfig` (Layers 2–10 + 17 sections) into `buildSystemPrompt()`, bounded strictly by Layer 1 immutable safety policies.
2. **Dry-run preview API:** Candidate-config test mode specified in `docs/VIC_CONFIGURATION_SCHEMA.md`.
3. **6-tier memory provenance schema:** `identity | episodic | behavioural | relationship | mission | knowledge` with `user_confirmed | inferred | imported | unverified`.
4. **Proactive policy store:** Quiet hours, cooldown timers, interruption budget, and `dismissed_until_summoned` state.
