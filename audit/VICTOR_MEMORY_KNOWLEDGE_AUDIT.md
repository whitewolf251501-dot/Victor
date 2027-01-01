# VICTOR MEMORY, KNOWLEDGE & RAG AUDIT

## 1. Memory Pipeline End-to-End Audit

| Stage | Current Implementation | Exact File | Verdict |
|---|---|---|---|
| **Creation (explicit)** | `remember ...` regex parsed in chat | `chat/route.ts:897` | Operational |
| **Creation (manual UI/API)** | `POST /api/victor/memories` | `memories/route.ts:190` | Operational |
| **Extraction (auto)** | Regex patterns only; **fire-and-forget** (no `await`, broken `Promise.race`) | `memory-extractor.ts:44-160`, `chat/route.ts:1277,1428` | **Broken on serverless** / Low recall |
| **Classification** | Hardcoded regex categories & confidence | `memory-extractor.ts` | Brittle (no LLM classification) |
| **Storage** | Postgres `memories` + `embedding double precision[]` | `supabase/migrations/` | **No `pgvector`!** |
| **Retrieval** | Fetches **ALL** owner memories with **NO `.limit()`**; JS cosine + keyword | `memory-retriever.ts:65-68` | **Scales poorly / OOM risk** |
| **Update** | Direct DB update + read-back verify; clears embedding without re-embedding on chat `correct` | `memory-manager.ts:242`, `chat/route.ts:959` | **Partial (stale null embedding)** |
| **Deletion** | Chat `forget X` **hard-deletes immediately** (bypasses L3); no undo | `chat/route.ts:911` | **Policy bypass & irreversible** |
| **Deduplication** | Substring/exact match (30 days); manual Jaccard ≥ 0.78 consolidate | `memory-manager.ts:390`, `memory-consolidator.ts` | Partial (never scheduled) |
| **Pruning / Retention** | `pruneExpiredMemories()` exists but has **0 callers** | `memory-manager.ts:436` | **Not wired** |
| **Conversation Summary** | Regex-only `ConversationSummarizer` at 16+ messages | `conversation-summarizer.ts`, `gateway-core.ts:575` | Brittle (no LLM summary) |
| **Context-Window Budget** | `gateway-core.ts:454` **double-counts `combinedContext`** in `ContextAssembler` | `gateway-core.ts:454` | **Bug (wastes ~50% memory budget)** |
| **Cross-Device Sync** | Backed by Supabase Postgres `memories`/`conversations`/`messages` | `apps/web`, `apps/android` | Works when auth active (no realtime push) |

### 8-Point Memory Capability Verification
1. **Remember from previous conversations:** **Partial** — explicit `remember` works; auto-extraction is regex-only and unawaited on serverless.
2. **Retrieve relevant info accurately:** **Partial** — keyword + JS cosine work for small datasets (<200 chunks), embeddings skipped when `wordCount <= 4` (`gateway-core.ts:398`).
3. **Distinguish facts from assumptions:** **Partial** — `provenance` column (`user_stated` vs `inferred`) exists, no UI conflict resolution or re-verification.
4. **Update outdated info:** **Partial** — `correct` updates row and verifies DB write, but leaves `embedding = null` in chat path.
5. **Avoid contradictory memories:** **Weak** — substring dedup only; semantic contradictions are not detected automatically.
6. **Retrieve without unnecessary context injection:** **Partial** — greeting fast-path skips RAG (streaming only!), but `ContextAssembler` double-counts memories.
7. **Maintain continuity after restarting:** **Yes** — persisted in Supabase Postgres (except `working-memory.ts` ephemeral regex state).
8. **Preserve context across devices:** **Partial** — DB-backed, so reload shows updates; zero live realtime push or `/api/victor/sync` caller.

---

## 2. Knowledge & RAG Audit

| Feature | Current Reality | Status |
|---|---|---|
| **File Upload** | `txt/md/json/csv/code` via `/api/victor/knowledge` (max 1.5 MB); `pdf/docx/doc/xlsx/zip` via `/api/victor/import` (sequential loop up to 60 files) | Operational with perf limit |
| **Document Parsing** | `unpdf` (PDF), `zip-bundle` (DOCX/XLSX), `document-parser.ts` (text/csv/json) | Operational |
| **Chunking** | Fixed 500-char window, 100-char overlap (`knowledge-ingestor.ts:46`) | Operational (basic; no semantic split) |
| **Embeddings** | `gemini-embedding-001` (768-dim, L2-normalized) OR `text-embedding-3-small` (unnormalized!). Silent `null` if no key. | Operational with limitation |
| **Vector Storage** | `double precision[]` column in Postgres — **zero `pgvector`, zero HNSW/IVFFlat index** | **Architectural gap** |
| **Retrieval** | Fetches `limit(200)` chunks into JS (`hybrid-retriever.ts:127`) — **silent miss beyond 200 chunks** | **Critical scale flaw** |
| **Reranking** | Linear sum (`0.4*kw + 0.6*vec + 0.25 docMetaBonus`) only — no cross-encoder | **Not implemented** |
| **Citations / Attribution** | `HybridRetriever.toCitations()` returns title, sourceUri, chunkIndex, score, excerpt | Operational |
| **Document Update** | `PATCH /api/victor/knowledge` ingests replacement atomically before deleting old | Operational |
| **Document Deletion** | `DELETE /api/victor/knowledge` scoped by `owner_id` (ignores chunk delete error at line 343) | Operational (minor bug) |
| **Retrieval Permissions** | Strict `owner_id` scoping via RLS + API check | Operational |

---

## 3. Manual vs. Autonomous Classification (A–E)

*Legend: **A** = Manual by user · **B** = Auto by Victor · **C** = Auto with user approval · **D** = External infra required · **E** = Not implemented*

| Operation | Class | Safe to Automate? | Gap / Prerequisite |
|---|---|---|---|
| Explicit `remember` / save memory | **B** | Yes | — |
| Manual memory CRUD (UI) | **A** | — | Fix empty Proposed panel |
| Auto memory extraction from chat | **B** | Yes (with provenance `inferred`) | Fix `await`/`waitUntil`, add optional LLM extractor |
| Memory consolidation / dedup | **A** (currently) | **Yes (safe as B/C)** | Schedule weekly; keep merge reversible |
| Memory deletion (explicit `forget`) | **B** (currently bypasses L3) | **C** (unless soft-delete) | Add 30-day soft-delete / undo bin |
| Memory pruning (`pruneExpiredMemories`) | **E** | Yes (soft-archive) | Wire cron/maintenance task |
| Embedding generation & refresh | **D** | Yes | Needs Gemini/OpenAI key + re-embed on chat `correct` |
| RAG document upload / update / delete | **A** | C for delete | Add confirmation dialog on web delete |
| RAG chunking & vector search | **B / D** | Yes | Migrate to `pgvector` + SQL RPC |
| RAG reranking | **E** | Yes | Optional lightweight reranker once `pgvector` exists |
| Conversation summary checkpoint | **B** | Yes | Upgrade from regex to fast LLM summary |
