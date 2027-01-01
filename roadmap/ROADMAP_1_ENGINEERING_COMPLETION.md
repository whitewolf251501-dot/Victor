# ROADMAP 1 — ENGINEERING COMPLETION (REAL VICTOR)

**Objective:** Transform Victor from an alpha/pre-production prototype into a reliable, secure, genuinely functional personal AI companion platform with **zero fake capabilities, zero misleading controls, green tests, verified architecture, and owner-configurable settings infrastructure** required for Roadmap 2 (VIC).

**Invariant:** Do **not** activate Roadmap 2 personality or autonomous companion behaviour during Roadmap 1. Build the trustworthy engineering and configuration infrastructure first.

---

## Phase Sequence & Dependencies

- **Phase 0 — Trust, Security & Integrity** *(No dependencies)*
  - Real `email-composer` & `web-research` execution or fail-closed honesty (`CRIT-01`)
  - Fix `vic.email.send` `evidence.receipt` (`CRIT-02`)
  - Align `vic.memory.delete` L3 policy, fix `mission5-adapters.test.ts:213`, and route `forget X` through VTE (`CRIT-03`, `CRIT-07`)
  - Close High security flaws: `SEC-01` (open redirect), `SEC-02` (SSRF + sanitization + timeout), `SEC-03` (pairing rate limit), `SEC-04` (symlink escape), `SEC-05` (self-approve bypass), `SEC-06` (`node -e` bypass), plus `SEC-09` (security headers)
  - Remove fake UI/API lies: `BIG-06` (`integrityChecksum`), `UX-04` (prototype copy), `UX-05` (hardcoded Connected pill), `MAJ-09` (throwing approval toggles), `MAJ-10` (throwing recovery regen), `MAJ-11` (empty Proposed panel)
- **Phase 1 — Core Backend & Reliability** *(Depends on Phase 0)*
  - Durable serverless memory extraction (`MAJ-01`), `SessionManager` DB validation (`MAJ-06`), `IdempotencyManager` DB persistence (`MAJ-07`), `AuthorityEngine` canonical token (`MAJ-08`), `ARC-01`, `ARC-02`
  - `/api/setup/migrate` probes (`MAJ-03`), PWA middleware exclusion (`MAJ-04`), `sw.js` `503` (`MAJ-05`), `manifest.json` `/command` (`UX-09`), `/command` `ErrorBoundary` (`MAJ-14`)
  - Minor API/UI fixes (`MIN-01..06`, `RED-11`)
  - Android critical/reliability fixes (`CRIT-05`, `CRIT-06`, `MAJ-12`, `MAJ-13`, `MIN-07`, `PERF-06`, `PERF-07`, `UX-08`)
- **Phase 2 — Frontend & Capability Integrity** *(Depends on Phase 1)*
  - Single canonical capability registry unifying `TOOL_SPECS`, `DEVICE_CAPABILITIES` (9 vs 24), `BUILTIN_ADAPTERS` (`BIG-01..05`, `RED-08`, `MFC-02..03`)
  - Connect `studio/workflows.tsx` to `POST /api/victor/workflows/execute` (`MFC-01`), connect `self-evaluator.ts` (`MFC-04`)
  - Retire broken `apps/desktop` (`CRIT-04`, `SEC-08`) and remove dead legacy web assets (`RED-01..07`, `RED-10`)
  - Fix UX friction (`UX-01..03`, `UX-06`), double auth (`PERF-01`), sequential loops (`PERF-04`), duplicate fetches (`PERF-05`), desktop-companion token/loop (`SEC-07`, `PERF-08`, `SEC-10`)
- **Phase 3 — Memory & Knowledge Infrastructure** *(Depends on Phase 2)*
  - Evaluate & add `pgvector` migration (`vector(768)` + HNSW + SQL RPCs) where supported (`MK-01..03`)
  - Fix `ContextAssembler` double-count (`MK-04`), SQL filters before `LIMIT` (`MK-05`), re-embed on `correct` + normalize OpenAI vectors (`MK-06`)
  - Upgrade streaming from fake sentence-split to real tokens (`MAJ-02`), fix `ModelRouter` timeout & Gemini dedup (`PERF-02`, `ARC-04`), prune `TOOL_SPECS` per intent (`PERF-03`)
  - Add `deleted_at` soft-delete (`MF-01`), atomic `messages.sequence_number` (`ARC-03`), `pruneExpiredMemories` wiring (`MFC-06`), `user_api_settings` `WITH CHECK` (`SEC-11`), drop 5 redundant indexes (`RED-09`)
- **Phase 4 — Voice Infrastructure** *(Depends on Phases 1 & 3)*
  - Verify end-to-end web/Android voice, language selection (EN/HI/GU), barge-in recovery, streaming latency, and evaluate Gemini Live API pilot architecture
- **Phase 5 — Apps & Companion Integration** *(Depends on Phases 1, 2, 4)*
  - Verify Web, Android, and Windows Agent/Desktop Companion parity, device pairing (`MFC-05`, `MF-03`), and clean up unsupported paths
- **Phase 6 — Configuration Infrastructure for Roadmap 2** *(Depends on Phases 2 & 3)*
  - Build versioned, validated, persistent central configuration system separating owner-editable settings from immutable system security policies (supporting all 17 VIC config sections, layered prompts, import/export, history & rollback)
- **Phase 7 — Production Readiness & Deployment** *(Depends on Phases 0–6)*
  - Full test/type-check/build/security regression, migration verification, `.env.example` (`ARC-05`), updated docs (`ARC-06`), Android release signing guidance (`MF-06`), production smoke-test report (`docs/VICTOR_PRODUCTION_ACCEPTANCE_REPORT.md`)

---

## Five Mandatory Acceptance Gates
1. **Gate 1 — Access:** Auth, authz, pairing, permissions, zero High/Crit security bypasses.
2. **Gate 2 — Intelligence:** Real model connections, real context, real streaming, proper timeouts.
3. **Gate 3 — Knowledge:** Persistent memory, working retrieval/RAG, citations, updates/deletes, continuity.
4. **Gate 4 — Execution:** Real skills/tools, independent receipt verification, enforced approvals, zero false success.
5. **Gate 5 — Reliability:** Passing tests, visible error handling, acceptable latency, verified deployment/runtime evidence.
