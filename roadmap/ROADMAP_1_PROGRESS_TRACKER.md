# ROADMAP 1 — PROGRESS TRACKER

**Current Phase:** Phase 7 — Production Readiness & Owner Approval Gates  
**Baseline:** `bfe1223` + uncommitted Checkpoint 1–5 + Autonomous Execution Loop patches  
**Roadmap 2 Status:** **LOCKED** (`roadmap2Activated: false`)  
**Last Reconciled:** 1 January 2027 (IST)

| Task ID | Phase | Objective | Defect IDs | Impl Status | Verify Status | Evidence |
|---|---|---|---|---|---|---|
| `R1-P0-01` | P0 | Fix `email-composer` & `web-research` fake `ok: true` completions | `CRIT-01` | Complete | Local Verified | `skill-engine.ts`; `skills-execution.test.ts` PASS |
| `R1-P0-02` | P0 | Add `evidence.receipt` to `vic.email.send` adapter | `CRIT-02` | Complete | Local Verified | `communication.adapter.ts`; `@victor/core:test` PASS |
| `R1-P0-03` | P0 | Align `vic.memory.delete` L3 policy, fix `mission5-adapters.test.ts:213`, route `forget X` through VTE | `CRIT-03`, `CRIT-07` | Complete | Local Verified | `builtin-capabilities.ts`, `mission5-adapters.test.ts` PASS |
| `R1-P0-04` | P0 | Fix OAuth open redirect in `auth/callback/route.ts` | `SEC-01` | Complete | Local Verified | `auth/callback/route.ts` |
| `R1-P0-05` | P0 | Harden `settings/api-keys/test/route.ts` (SSRF, timeout, `SecretSanitizer`) | `SEC-02` | Complete | Local Verified | `settings/api-keys/test/route.ts` |
| `R1-P0-06` | P0 | Add rate limit to `POST /api/devices/pair` claim | `SEC-03` | Complete | Local Verified | `devices/pair/route.ts` |
| `R1-P0-07` | P0 | Harden `apps/windows-agent` (realpath, no self-approve, drop `node` default, metachar filter) | `SEC-04`, `SEC-05`, `SEC-06` | Complete | Local Verified | `@victor/windows-agent:test` 5/5 PASS |
| `R1-P0-08` | P0 | Add HTTP security headers in `apps/web/next.config.ts` | `SEC-09` | Complete | Local Verified | `next.config.ts:6-19` |
| `R1-P0-09` | P0 | Remove fake `integrityChecksum` in `api/victor/system/route.ts` | `BIG-06` | Complete | Local Verified | `api/victor/system/route.ts` |
| `R1-P0-10` | P0 | Fix false Prototype copy, hardcoded Connected badge, throwing toggles/regen button, empty Proposed box | `UX-04`, `UX-05`, `MAJ-09`, `MAJ-10`, `MAJ-11` | Complete | Local Verified | Web UI diffs verified by type-check/lint/test |
| `R1-P1-01` | P1 | Fix serverless `scheduleAutoMemoryExtraction`, `IdempotencyManager`, `SessionManager`, `AuthorityEngine` token | `MAJ-01`, `MAJ-06`, `MAJ-07`, `MAJ-08`, `MF-04`, `ARC-01`, `ARC-02` | Complete | Local Verified | `@victor/core:test` 195/195 PASS |
| `R1-P1-02` | P1 | Fix `/api/setup/migrate`, `middleware.ts` PWA/gateway exclusions (`A1`), `sw.js`, `manifest.json`, `/command` ErrorBoundary, `setup/page.tsx` (`A2`) | `MAJ-03`, `MAJ-04`, `MAJ-05`, `MAJ-14`, `MIN-06`, `UX-09` | Complete (Local) | Prod Pending (`E1`) | `middleware.ts:65-67`, `setup/page.tsx:220,608`; prod `gateway` still `401` |
| `R1-P1-03` | P1 | Fix minor API/UI bugs (`MIN-01..05`, `RED-11`) | `MIN-01..05`, `RED-11` | Complete | Local Verified | `@victor/web:test` PASS |
| `R1-P1-04` | P1 | Android fixes (sign-out key wipe, wake-word barge-in, TTS init, `hi`/`gu` STT, `NetworkMonitor`, watchdog) | `CRIT-05`, `CRIT-06`, `MAJ-12`, `MAJ-13`, `MIN-07`, `PERF-06`, `PERF-07`, `UX-08` | Complete (Code) | Hardware Blocked (`D1`) | `app-debug.apk` built (`71,345,286` B); no device attached |
| `R1-P2-01` | P2 | Unified capability registry (50 IDs), canonical `DEVICE_EXECUTION_CAPABILITIES`, workflows execute | `BIG-01..04`, `RED-08`, `MFC-01..03` | Complete | Local Verified | `checkpoint3-regressions.test.ts` PASS; `BIG-05` doc mismatch logged |
| `R1-P2-02` | P2 | Remove dead legacy shell, unused GLB/CSS/hooks, retire broken `apps/desktop` (PIN `1234`), clean backups | `CRIT-04`, `SEC-08`, `RED-01..07`, `RED-10` | Blocked (`C2`–`C9`) | Awaiting Approval | 10/10 checked items still on disk |
| `R1-P2-03` | P2 | URL-synced `AppShell`, real query error states, AbortController, auth/fetch dedup & parallelism | `UX-01..03`, `UX-06`, `PERF-01`, `PERF-04`, `PERF-05` | Complete | Local Verified | `@victor/web` type-check/lint/test PASS |
| `R1-P2-04` | P2 | Harden `desktop-companion` token + accept loop | `SEC-07`, `SEC-10`, `PERF-08` | Partial | Unverified | Separate Rust crate; not rebuilt in this session |
| `R1-P3-01` | P3 | Phase 3 `pgvector` + `SEC-11` + `deleted_at` + `RED-09` migration | `MK-01..07`, `SEC-11`, `RED-09`, `ARC-03`, `MFC-06`, `MF-01` | Drafted (Not Applied) | Blocked (`B1`/`B2`) | Live DB probes show `deleted_at` & `embedding_vec` HTTP 400 |
| `R1-P3-02` | P3 | True token-streaming SSE, `ModelRouter` timeout/dedup, intent-pruned `TOOL_SPECS` | `MAJ-02`, `PERF-02`, `PERF-03`, `ARC-04` | Complete (Local) | Prod Pending (`E1`) | Unit tests PASS; live prod latency unverified |
| `R1-P4-01` | P4 | Voice infrastructure validation & Gemini Live spec | `UX-07`, `MF-02` | Spec Complete | Hardware Blocked (`D1`) | `docs/VIC_VOICE_SPECIFICATION.md` ready |
| `R1-P5-01` | P5 | App/companion sync verification, pairing alignment | `MFC-05`, `MFC-07`, `MF-03`, `MF-05` | Partial | Hardware Blocked (`D1`) | Web pairing tests PASS; physical device unattached |
| `R1-P6-01` | P6 | Central versioned VIC configuration infra (17 sections, 10 layers, rollback, secret-free export/import, **dry-run `preview`**) | Prerequisite for R2 (`DEF-06`) | Complete | Local Verified | `config-schema.ts`, `config/route.ts`, `configuration-editor.tsx`, `config-preview.test.ts` |
| `R1-P7-01` | P7 | Full tests, `.env.example`, docs sync, production acceptance report | `ARC-05`, `ARC-06`, `MF-06` | Partial | Blocked (`B1`/`B2`/`C`/`D`/`E`) | Awaiting owner approvals for prod deploy & cleanup |
