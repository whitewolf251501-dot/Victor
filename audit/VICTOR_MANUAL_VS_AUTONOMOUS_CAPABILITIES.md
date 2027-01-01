# VICTOR MANUAL VS. AUTONOMOUS CAPABILITY MATRIX

**Legend — Status:**
- **Fully operational:** End-to-end verified in code & tests
- **Operational with limitations:** Works, with known bug/constraint
- **Disconnected:** Code exists, not wired end-to-end
- **Backend-only / Frontend-only:** Missing counterpart
- **Broken / Stub:** Fails or fabricates completion
- **Not implemented:** Absent

**Legend — Autonomy Class:** **A** Manual · **B** Auto · **C** Auto w/ approval · **D** External infra · **E** Not implemented

---

## 1. Core Intelligence, Memory, Knowledge & Skills

| Capability | Status | Autonomy | Can Victor Execute Himself? | Blocker / Notes |
|---|---|---|---|---|
| Chat & vision reasoning | Operational w/ limitations | **B / D** | Yes | Needs valid API key; 4.5s timeout & fake SSE streaming |
| Explicit memory save (`remember`) | Fully operational | **B** | Yes | Persists to Postgres |
| Auto memory extraction | Operational w/ limitations | **B** | Yes (unreliable) | Regex-only; unawaited on serverless (`MAJ-01`) |
| Memory retrieval (keyword + vector) | Operational w/ limitations | **B / D** | Yes | No `pgvector`; full-table scan in JS (`MK-02`) |
| Memory update (`correct`) | Operational w/ limitations | **B** | Yes | Leaves `embedding = null` in chat path (`MK-06`) |
| Memory delete (`forget`) | Operational w/ policy bypass | **C** (should be) | Bypassed L3 | Hard-deletes without approval (`CRIT-07`); test fails (`CRIT-03`) |
| Memory consolidate / dedup | Operational (manual) | **A** | No (UI button only) | Never scheduled automatically |
| Memory expiry pruning | Disconnected | **E** | No | `pruneExpiredMemories()` has 0 callers |
| RAG doc upload (txt/md/csv/code/pdf/docx/xlsx) | Fully operational | **A** | Manual upload | Sequential loop for ZIP bundles |
| RAG hybrid search & citations | Operational w/ limitations | **B / D** | Yes | `limit(200)` JS scan misses chunks >200 (`MK-03`) |
| Web search (`vic.web.search`) | Operational w/ limitations | **B / D** | Yes | Brave key needed; DDG scraping hits CAPTCHAs |
| Email send (`vic.email.send`) | **Broken verification** | **C / D** | Sends then reports FAIL | Missing `evidence.receipt` (`CRIT-02`) |
| Skill `email-composer` | **Stub / Lie** | **E** | **NO** | Returns fake `ok: true` without calling Resend (`CRIT-01`) |
| Skill `web-research` | **Stub / Lie** | **E** | **NO** | Returns fake `ok: true` without calling Brave (`CRIT-01`) |
| Skills `unpdf`, `docx-reader`, `xlsx-analyzer`, `csv-analyzer` | Fully operational | **B** | Yes | Verified by unit tests |
| Skill `task-manager` (`productivity_items`) | Operational (bypasses VTE) | **B / C** | Yes | `vic.task.list/update/complete` bypass `AuthorityEngine` |
| Multi-step DAG workflow execution | **Backend-only** | **C** | API exists, no UI | `POST /api/victor/workflows/execute` unconnected to mock `studio/workflows.tsx` |
| `vic.memory.update` (via `CapabilityInvoker`) | Partial / bypass | **B** | Only via `tool-orchestrator` | Missing adapter in `BUILTIN_ADAPTERS` (`BIG-02`) |
| `vic.conversation.read/create`, `vic.device.status`, `vic.search.prepare` | Disconnected from LLM | **B** | Not exposed in `TOOL_SPECS` | Registered + adapted, omitted from LLM tool list |
| `vic.terminal.execute`, `vic.system.reboot` | **Not implemented** | **E** | No | Registered L3 with zero executors (`BIG-03`) |

---

## 2. Device & Companion Capabilities

| Capability | Status | Autonomy | Notes |
|---|---|---|---|
| Android floating 3D wolf overlay | Operational w/ limitations | **B** | Verified in Phase 4 report; chat view missing WebGL watchdog |
| Android offline wake word (Vosk) | Operational w/ bug | **B** | Stuck paused after barge-in (`CRIT-06`); `en-IN` only |
| Android notification listener + reply | Fully operational | **B / C** | Buffers 25 notifications + `RemoteInput` reply |
| Android device actions (24 `DEVICE_EXECUTION_CAPABILITIES`) | Operational w/ drift | **B / C** | `/api/victor/tools` only knows 9 of 24 (`BIG-04`) |
| Windows Agent local CLI (`file.*`, `shell.exec`) | Operational w/ security bugs | **A / C** | Symlink escape, `node -e` bypass, self-approve in `serve` |
| Windows Agent remote cloud dispatch | **Not implemented** | **E** | Local loopback `127.0.0.1:47822` only |
| Native Rust Desktop Companion (`apps/desktop-companion`) | Standalone / disconnected | **A** | Offline sprite pet (`127.0.0.1:47821`); zero backend link |
| Electron Desktop Pet (`apps/desktop`) | **Broken** | **E** | Cannot build/start (`noEmit: true`); mocked cockpit |
| Power Packs (`victor/packs`) | Operational | **A / B** | Installed packs tracked in `user_studio_state` |
| Device pairing (`POST /api/devices/pair`) | Operational w/ security gap | **A** | No claim rate limit; Android bypasses via direct PostgREST |
| Cross-device realtime sync (`/api/victor/sync`) | **Backend-only** | **E** | Endpoint has zero frontend/Android callers |
