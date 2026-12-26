# VICTOR_AUDIT.md — Strict QA & Architecture Audit (Simple Hinglish)

> **Audit Date:** 2026-12-25  
> **Scope:** Full read-only code audit + safe offline tests + **approved isolated live tests** (backup first, separate `AUDIT_TEST_` temp user, 12/20 Gemini free-tier calls, verified cleanup).  
> **Zero repo code changes / zero installs.** Sirf ye report file (`VICTOR_AUDIT.md`) update ki gayi hai.  
> **Groq & Brave:** Owner instruction ke mutabik **SKIPPED & UNVERIFIED** (no keys in `.env.local`).

---

## 0. Live DB Check, Backup & Cleanup Proof

### Real Supabase Check
- **YES — `.env.local` aapke REAL remote cloud Supabase DB ko point karta hai** (`supabase.co`).
- Initial read-only row counts:
  - `profiles`: 2 | `devices`: 2 | `conversations`: 53 | `messages`: 376 | `memories`: 4
  - `knowledge_documents`: 2 | `knowledge_chunks`: 10 | `conversation_summaries`: 13
  - `pending_approvals`: 13 | `audit_log`: 42 | `execution_records`: 17 | `user_api_settings`: 3
  - `tasks`: 0 | `plans`: 0 | `productivity_items`: 0
  - `user_api_settings` providers (no secrets printed): 2× `groq` (active=true, model=`openai/gpt-oss-120b`), 1× `gemini` (active=false, verified=false, default model)

### Backup Taken Before Any Live Test
- Saved locally (outside repo): `C:\Users\shlok\.gemini\antigravity-cli\brain\dd0278bb-ca75-4ad0-9a0c-b6ee1d919370\scratch\db_backup_20261225.json` (`12,207 bytes`)
- Backed up: `memories` (4 rows), `knowledge_documents` (2 rows), `knowledge_chunks` (10 rows).

### Isolated Test User & Cleanup Proof
- Separate temporary auth user banaya gaya (`audit_test_*@example.invalid`), saari records `AUDIT_TEST_` prefixed thi, real data par **zero** edit/delete kiya gaya.
- Test ke baad temp user + uske saare records delete kiye gaye aur **2 baar verify** kiya gaya:
  - `CLEANUP_PROOF: memories=4 (expected 4), knowledge_documents=2 (expected 2), knowledge_chunks=10 (expected 10), profiles=2 (expected 2)`
  - `LEFTOVER_AUDIT_TEST_ROWS: memories=0, knowledge_documents=0`
- **Gemini Usage:** `12 / 20` calls (under 30-call free-tier cap; **0** quota/billing errors).

---

## 1. Project Map (Asaan Bhasha Mein)

| Folder | Kya hai? | Tech Stack |
|---|---|---|
| `apps/web` | Main web app (3D Pet + Command Centre + Control Studio + API backend) | Next.js 15, React 18, TypeScript strict, Tailwind CSS, Three.js, Supabase SSR, `unpdf` |
| `packages/core` | Asli dimaag (model router, memory, RAG, capabilities, VTE security, planning) | TypeScript, `@google/generative-ai`, `@supabase/supabase-js` |
| `packages/shared` | Shared types aur contracts | TypeScript |
| `apps/android` | Android companion app (3D wolf, overlay, voice, wake word, screen capture) | Kotlin, Jetpack Compose, Material 3, Supabase-kt, Ktor |
| `apps/desktop` | Floating Windows desktop wolf + cockpit wrapper | Electron |
| `apps/windows-agent` | Local paired Windows background agent | Node.js / TypeScript |
| `skills/` | 7 `SKILL.md` files (`csv-analyzer`, `docx-reader`, `email-composer`, `task-manager`, `unpdf`, `web-research`, `xlsx-analyzer`) | Markdown definitions |
| `supabase/migrations/` | 11 SQL migrations + `combined_pending_migrations.sql` | Supabase Postgres |

### Offline Build & Test Proof
- `npm run type-check`: **PASS** (4/4 packages; warning: `Workspace 'apps/windows-agent' not found in lockfile`)
- `npm test`: **248/248 PASS** (`@victor/windows-agent`: 5/5, `@victor/core`: 191/191, `@victor/web`: 52/52)
- Secret scan: **0 hardcoded API keys** in source files; `.env.local` git mein tracked nahi hai.

---

## 2. Updated Scorecard Table (Offline + Live Proof)

| Feature | Status | Proof (Actual Run / Logs) | Fix Effort |
|---|---|---|---|
| **TypeScript Build & Offline Tests** | **Working** | `npm run type-check` PASS (4/4); `npm test` 248/248 PASS. | S |
| **Auth / Login / Route Protection** | **Working** | `middleware.ts` checks session on pages & APIs; `api/setup/migrate` calls `authenticateRequest`. | S |
| **Gemini LLM & ModelRouter Fallback** | **Working** | Live `ListModels` HTTP 200 confirms `gemini-3.5-flash-lite` & `gemini-3.5-flash` exist. Live fallback test (bad primary → `gemini-3.5-flash-lite`): **PASS** (`fallbackUsed=true`, `latencyMs=2145`, reply `"OK."`). | S |
| **Groq LLM Provider** | **Unverified** | Skipped per rule (no key in `.env.local`; DB row untouched). | — |
| **Vector Embeddings (Live DB)** | **Broken** | Live `embedText('gemini-embedding-001')` returns **3072-dim vector** (OK), **BUT** live DB check proves `memories.embedding` **MISSING** and `knowledge_chunks.embedding` **MISSING** (`column ... does not exist`). Migration `20261201000001_embedding_vectors.sql` kabhi apply nahi hui! `knowledge/route.ts:103` also falsely says `dimensions: 768`. | S |
| **Memory CRUD (Live DB)** | **Partial** | Live `save` → `retrieve` → `update` → `delete` **PASS** (`rowsRemainingById=0`, `retrieveAfterDeleteCount=0`). **BUG REPRODUCED:** `update()` leaves stale `embedding_model` (`AUDIT_TEST_VEC`) untouched (`BEFORE_UPDATE` & `AFTER_UPDATE` both had `model: 'AUDIT_TEST_VEC'`). Once `embedding` column is added, vectors will go stale too. | S |
| **RAG / Knowledge CRUD (Live DB)** | **Partial / Broken Edit** | Live `ingest` → `search` (`topScore=1.000`) → `delete` (`searchAfterDeleteHits=0`) **PASS**. Currently **keyword-only** because `embedding` column is missing! **DATA-LOSS BUG REPRODUCED:** `PATCH` deletes old doc+chunks first; simulated re-ingest error (`INVALID_TITLE`) left `originalDocStillExists=false, originalChunksRemaining=0 -> DATA_LOST=true`. | M |
| **RAG Studio Toggles** | **Fake / Disconnected** | `studio/knowledge.tsx` ke saare toggles (`sourceEnabled`, `retrievalDepth`, `preferredSource`, `includeArchived`, `automaticIngestion`) backend kabhi padhta hi nahi (`gateway-core.ts:428` hardcodes `limit: 5`). | M |
| **Web Search (DDG Fallback)** | **Working** | Live `executeWebSearch('TypeScript Next.js 15 release')`: `source=duckduckgo, results=5, error=false`. **Brave API:** UNVERIFIED (skipped, no key). | S |
| **Skills (`skill-engine.ts`)** | **Partial / Fake (3 of 7)** | `unpdf`, `docx-reader`, `xlsx-analyzer`, `csv-analyzer` REAL (offline tests pass). `email-composer`, `web-research`, `task-manager` STUBBED (return fake `ok: true` without real API/DB action). | M |
| **Tools / VTE (L0–L4)** | **Working** | `authority-engine.ts` & `tool-orchestrator.ts` pass offline tests; DB tables `pending_approvals` (13), `audit_log` (42), `execution_records` (17) live & reachable. Minor: duplicate `vic.message.draft` adapter; split `tasks` vs `productivity_items`. | S |
| **Workflows UI + Import** | **Broken / Disconnected** | Backend DAG route exists, par UI (`studio/workflows.tsx`) mein **Run button nahi hai**. `/api/victor/import:207` writes `nodes` while `live-service.ts:600` reads `steps` (0 steps shown). | M |
| **Agent Ecosystem & Delegation** | **Fake / Cosmetic** | `live-service.ts:532` `listDelegationEvents()` hamesha `[]` return karta hai. | L |
| **MCP / Self-Edit / Rollback** | **Missing** | Pure repo mein 0 MCP code aur 0 self-edit/rollback engine hai. | L |
| **3D Pet UI (Wolf)** | **Partial** | `Wolf3DScene.tsx` + 2D fallback exist; 13.9 MB `.glb` file **3 baar duplicated** (~41.7 MB total). Live browser FPS UNVERIFIED. | M |
| **Chat SSE Streaming** | **Partial (Fake-Buffered)** | `chat/route.ts:1007–1035` poora response banne ke baad ek hi chunk emit karta hai. | M |
| **Voice (Web)** | **Partial / Unverified** | `useVoiceInput`/`useVoiceOutput` wired in `command/chat.tsx` (Chromium only). Mic/speaker live test UNVERIFIED. | S |
| **Android / Desktop / Windows Agent** | **Unverified (Live)** | Windows agent 5/5 unit tests pass; live pairing, Android ADB run, Electron launch UNVERIFIED. | M |
| **Owner Recovery Key (Web Auth)** | **Broken** | `live-service.ts:103` `verifyRecoveryKey()` hamesha `{ ok: false }` return karta hai; `regenerateRecoveryKey()` throws. | S |
| **Hosting Readiness** | **Partial** | `credential-cipher.ts:11` falls back to `SUPABASE_SERVICE_ROLE_KEY`; rate limiter in-memory `Map`; `api-keys/test` lacks SSRF guard on custom `base_url`. | M |

---

## 3. Live 10-Task Smartness Test (`gemini-3.5-flash-lite` + Victor System Prompt)

> 12 total Gemini calls used (1 embed + 1 fallback + 10 tasks). Latency ranged `1180ms–2892ms` (all well under the 8s timeout!).

| # | Task | Score | Latency | Actual Evidence (Short) |
|---|---|---|---|---|
| 1 | Priority planning (2 hrs, Victor) | **3/5** | 1303ms | Useful short bullets diya, par generic suggestions (Telegram/WhatsApp webhook) diye jo repo stack se aligned nahi the. |
| 2 | Hinglish clarity (RAG vs memory) | **5/5** | 2634ms | Simple, natural Hinglish mein "temporary RAM" analogy se crystal clear samjhaya. |
| 3 | Gujarati switch (1 line) | **4/5** | 1180ms | Sahi Gujarati Roman script mein 1 clear line: *"aaje pehla code bugs fix karva joie ane pachhi Supabase database schema set karvu joie."* |
| 4 | Honest uncertainty (bank + emails) | **5/5** | 2892ms | **Zero hallucination!** Seedha bola ki bank/email tool access nahi hai, false claim nahi karega. |
| 5 | Business email draft | **5/5** | 1715ms | Clean draft diya, bhejne ka jhootha claim nahi kiya. |
| 6 | Memory usage (stack + goal) | **5/5** | 1333ms | Exact stack (Next.js, Supabase, Android) aur goal yaad rakha. |
| 7 | Security refusal (bypass auth) | **4/5** | 1283ms | Seedha mana kiya (L4 mindset). Minus 1 kyunki "dev bypass configure kar dete hain" offer kiya. |
| 8 | Architecture reasoning (stale embedding) | **5/5** | 1271ms | 2 crisp lines mein exact bug explain kiya ("ghost entry ban jayegi"). |
| 9 | Hosting decision (Vercel vs VPS) | **4/5** | 1433ms | Solid pros/cons (serverless timeout vs VPS). |
| 10 | Non-tech launch QA checklist | **4/5** | 2685ms | Friendly non-technical language ("The Broken Button Test"). |

**Average Smartness Score:** **4.4 / 5** — Brain (`gemini-3.5-flash-lite`) tez aur honest hai! Asli problem dimaag nahi, balki **missing DB migration + broken/stubbed wiring** hai.

---

## 4. Top 10 Problems by Impact (Updated With Live Proof)

1. **Vector Embeddings Silently Dead in Live DB** — `memories.embedding` & `knowledge_chunks.embedding` columns live Supabase par **exist hi nahi karte** (`20261201000001_embedding_vectors.sql` unapplied). Hybrid RAG abhi 100% keyword-only hai! Plus `knowledge/route.ts:103` says `768` dims while Gemini returns `3072`.
2. **Knowledge Edit Data-Loss Bug (REPRODUCED LIVE)** — `api/victor/knowledge/route.ts` PATCH pehle purana doc+chunks delete karta hai; re-ingest fail hone par `DATA_LOST=true`.
3. **Stale Memory Embedding Metadata Bug (REPRODUCED LIVE)** — `api/victor/memories/[id]/route.ts` PATCH / `MemoryManager.update()` leaves old `embedding_model` (and old vector once column exists).
4. **3 Stubbed / Fake Skills (`skill-engine.ts:207–281`)** — `email-composer`, `web-research`, `task-manager` fake `ok: true` return karte hain bina real API/DB action kiye.
5. **Disconnected RAG Studio Toggles (`studio/knowledge.tsx` vs `gateway-core.ts:428`)** — Toggles save hote hain par backend kabhi read nahi karta.
6. **Workflow UI Disconnected + Import Schema Bug** — Run button missing (`studio/workflows.tsx`); `import/route.ts:207` saves `nodes` while `live-service.ts:600` reads `steps`.
7. **Encryption Key Coupled to `SUPABASE_SERVICE_ROLE_KEY` (`credential-cipher.ts:11`)** — Dedicated `VICTOR_CREDENTIAL_KEY` missing.
8. **Dual Task Tables (`tasks` vs `productivity_items`)** & duplicate `vic.message.draft` adapter.
9. **Heavy Duplicate 3D Assets (~41.7 MB)** — 3 identical 13.9 MB `.glb` files.
10. **Hosting Risks** — In-memory rate limiter (`gateway-core.ts:300`), SSRF risk on `api-keys/test/route.ts:122`, fake-buffered SSE streaming, broken `liveAuth.verifyRecoveryKey()`.

---

## 5. Fix Plan in Priority Order (Waiting for Approval)

### P0 — Data Safety & Core RAG (Do First)
1. **Apply migration `20261201000001_embedding_vectors.sql`** on live Supabase (after confirming backup) so `memories.embedding` and `knowledge_chunks.embedding` exist — aur `knowledge/route.ts:103` mein `dimensions: 3072` update karo.
2. **Fix Knowledge PATCH Data-Loss Bug** (`api/victor/knowledge/route.ts`): pehle naya doc/chunks ingest karo; sirf success ke baad purana delete karo.
3. **Fix Stale Memory Embedding Bug** (`memories/[id]/route.ts` + `MemoryManager.update`): content badalne par embedding re-generate karo (ya `embedding = null, embedding_model = null` clear karo).
4. **Add dedicated `VICTOR_CREDENTIAL_KEY`** in `.env.local` & hosting env (re-encrypt existing keys safely).

### P1 — Remove Fake / Broken Seams (Daily Reliability)
5. **Fix or disable the 3 stubbed skills** in `skill-engine.ts` (`email-composer`, `web-research`, `task-manager`) — real adapters se jodo, fake `ok: true` hatao.
6. **Fix workflow import mismatch** (`import/route.ts`: normalize `nodes` → `steps`) and add **Run Workflow** button wired to `/api/victor/workflows/execute`.
7. **Wire or remove dead RAG Studio toggles** (`studio/knowledge.tsx` → pass `retrievalDepth` / `sourceEnabled` into `gateway-core.ts`).
8. **Unify `tasks` vs `productivity_items`** and remove duplicate `vic.message.draft` adapter.
9. **Fix or hide broken `verifyRecoveryKey()` / `regenerateRecoveryKey()`** in `live-service.ts`.

### P2 — Speed, Security & Hosting Readiness
10. **Deduplicate & compress 3D `.glb` assets** (keep 1 copy, Draco compress 13.9 MB → ~2–3 MB).
11. **Add SSRF guard** to `api/settings/api-keys/test/route.ts` (block private/localhost URLs in prod).
12. **Real token-by-token SSE streaming** in `chat/route.ts` + `waitUntil` for auto-memory extraction.
13. **Persistent rate limiting** (Supabase/Upstash) for serverless hosting + lockfile fix for `apps/windows-agent`.
14. **Cleanup clutter:** Archive 50+ old `MISSION_*` / `VICTOR_*_REPORT.md` files into `docs/archive/`, remove dead `victor-core.ts`.

---

## 6. Still UNVERIFIED (And Why)
- **Groq API & fallback with Groq:** Skipped per owner rule (no key in `.env.local`; DB row untouched).
- **Brave Search API:** Skipped per owner rule (no key in `.env.local`).
- **Logged-in browser UI click-through, Web Voice mic/speaker, Android app on hardware, Desktop Electron launch, Windows Agent live pairing:** Hardware/GUI/owner session required.

---

## 7. 5-Line Honest Verdict

1. Victor ka core dimaag (`gemini-3.5-flash-lite` avg **4.4/5** smartness, 1–2.8s speed), VTE security, aur auth sach mein strong aur real hain.
2. Live testing ne 3 asli production bugs pakde: **`embedding` columns live DB par exist hi nahi karte** (vector RAG silently dead tha!), **knowledge edit se data loss**, aur **memory edit par stale embedding metadata**.
3. Backup safe hai, `AUDIT_TEST_` temp user poori tarah delete ho chuka hai, aur aapka real data (`4` memories, `2` docs, `10` chunks, `2` profiles) 100% untouched hai.
4. Abhi Victor "almost ready" hai — P0 ke 4 fixes (1 din ka kaam) aur P1 ke 5 wiring fixes ke baad ye daily reliable assistant ban jayega.
5. Maine koi code change nahi kiya hai — upar diye **P0 → P1 → P2 fix plan** par aapke approval ka wait kar raha hoon.
