# CHECKPOINT 5 — SUPABASE MIGRATION EXECUTION PLAN

**Status:** **PROPOSED — NOT EXECUTED** (awaiting owner approval).  
**Target File:** `supabase/migrations/20261231000001_phase3_pgvector_and_hardening.sql` (59 lines)

## 1. SQL Safety & Impact Review
| Block | SQL Operation | Risk | Data-Loss Risk | Rollback SQL |
|---|---|---|---|---|
| **1 (`SEC-11`)** | Drop & recreate `user_api_settings_owner_all` RLS policy with explicit `WITH CHECK (owner_id = auth.uid())` | Low | **None** | Recreate prior `FOR ALL USING (owner_id = auth.uid())` policy |
| **2 (`RED-09`)** | `DROP INDEX IF EXISTS` on 5 indexes duplicating `UNIQUE` constraints (`idx_pending_approvals_token`, `idx_idempotency_owner_key`, `idx_execution_records_execution_id`, `idx_pairing_code`, `idx_device_sessions_token`) | Low | **None** (unique constraint indexes remain intact) | Recreate B-tree indexes if ever needed |
| **3 (`MF-01`)** | `ALTER TABLE ... ADD COLUMN IF NOT EXISTS deleted_at timestamptz NULL` + partial indexes on `memories` and `productivity_items` | Low | **None** (additive nullable column) | `DROP INDEX IF EXISTS idx_memories_owner_active, idx_productivity_owner_active; ALTER TABLE ... DROP COLUMN IF EXISTS deleted_at;` |
| **4 (`MK-01`)** | `CREATE EXTENSION IF NOT EXISTS vector;`, add `embedding_vec vector(768)` + HNSW indexes on `memories` and `knowledge_chunks` | **Medium** (fails if `pgvector` unavailable on plan; HNSW build uses CPU/RAM briefly on large tables) | **None** (does NOT drop existing `embedding double precision[]`) | `DROP INDEX IF EXISTS idx_memories_embedding_hnsw, idx_knowledge_chunks_embedding_hnsw; ALTER TABLE ... DROP COLUMN IF EXISTS embedding_vec;` |

## 2. Pre-Execution Checklist (Owner Executes in Supabase)
1. **Backup first:** Trigger manual backup in Supabase Dashboard (**Database → Backups**) or `pg_dump --schema-only` + `--data-only` before running SQL.
2. **Check `pgvector` availability:**
   ```sql
   SELECT name, default_version, installed_version
   FROM pg_available_extensions
   WHERE name = 'vector';
   ```
3. **Verify current row counts** (baseline):
   ```sql
   SELECT 'memories' AS tbl, count(*) FROM public.memories
   UNION ALL SELECT 'knowledge_chunks', count(*) FROM public.knowledge_chunks
   UNION ALL SELECT 'productivity_items', count(*) FROM public.productivity_items;
   ```
4. **Execute migration:** Run `supabase/migrations/20261231000001_phase3_pgvector_and_hardening.sql` inside a single SQL Editor run. **Do NOT run `combined_pending_migrations.sql`.**
5. **Post-execution verification:**
   ```sql
   SELECT tablename, policyname, qual, with_check
   FROM pg_policies
   WHERE tablename = 'user_api_settings';

   SELECT column_name, data_type
   FROM information_schema.columns
   WHERE table_name IN ('memories', 'knowledge_chunks', 'productivity_items')
     AND column_name IN ('deleted_at', 'embedding_vec');
   ```
6. **Confirm row counts unchanged** against Step 3.
