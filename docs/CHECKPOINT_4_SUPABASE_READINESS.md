# CHECKPOINT 4 — SUPABASE READINESS REPORT

**Mode:** Strictly Read-Only. Zero migrations executed. Zero secrets printed.

## 1. Environment & Connectivity
- `.env.local` variable names verified `[SET]`: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`.
- Not set in `.env.local`: `GROQ_API_KEY`, `OPENAI_API_KEY`, `BRAVE_SEARCH_API_KEY`, `RESEND_API_KEY`, `DATABASE_URL`, `SUPABASE_DB_URL`.
- Root OpenAPI `/rest/v1/` returned `HTTP 401` (normal when anon schema introspection is disabled on Supabase).

## 2. Live Table Presence Verification (`GET /rest/v1/<table>?select=count&limit=0`)
All **14/14** probed tables exist in the live Supabase project (`HTTP 200`):

| Table | HTTP Status | Result |
|---|---:|---|
| `profiles` | `200` | EXISTS |
| `devices` | `200` | EXISTS |
| `memories` | `200` | EXISTS |
| `knowledge_documents` | `200` | EXISTS |
| `knowledge_chunks` | `200` | EXISTS |
| `pending_approvals` | `200` | EXISTS |
| `idempotency_records` | `200` | EXISTS |
| `execution_records` | `200` | EXISTS |
| `device_pairing_requests` | `200` | EXISTS |
| `device_sessions` | `200` | EXISTS |
| `plans` | `200` | EXISTS |
| `user_api_settings` | `200` | EXISTS |
| `productivity_items` | `200` | EXISTS |
| `user_studio_state` | `200` | EXISTS |

## 3. `pgvector` Availability & Pending Migration Review
- **Status:** **UNVERIFIED** (`pgvector` cannot be queried safely via anon REST; requires Supabase SQL Editor or `DATABASE_URL`).
- **Pending SQL:** `supabase/migrations/20261231000001_phase3_pgvector_and_hardening.sql` (59 lines)
  1. `SEC-11`: Drops old policy on `user_api_settings` and recreates with explicit `USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid())`. **Safe & idempotent.**
  2. `RED-09`: Drops 5 redundant indexes duplicating `UNIQUE` constraints (`DROP INDEX IF EXISTS`). **Safe.**
  3. `MF-01`: Adds nullable `deleted_at timestamptz NULL` + partial active indexes on `memories` and `productivity_items`. **Additive & safe.**
  4. `MK-01`: `CREATE EXTENSION IF NOT EXISTS vector;`, adds `embedding_vec vector(768)` + HNSW indexes on `memories` and `knowledge_chunks`. **Fails only if `pgvector` extension is unavailable on plan.**
- **Note:** `supabase/migrations/combined_pending_migrations.sql` has 0 code references and should be archived to `supabase/archive/` to prevent accidental duplicate execution.

## 4. Safe Backup & Owner Migration Procedure
1. Create a manual snapshot/backup in Supabase Dashboard (**Database → Backups**) or `pg_dump`.
2. In **SQL Editor**, run: `SELECT * FROM pg_available_extensions WHERE name = 'vector';`
3. If `vector` is available, execute `supabase/migrations/20261231000001_phase3_pgvector_and_hardening.sql`.
4. Verify with `SELECT tablename, policyname, with_check FROM pg_policies WHERE tablename = 'user_api_settings';` and check `\d+ public.memories`.
5. **Do not** run `combined_pending_migrations.sql`.
