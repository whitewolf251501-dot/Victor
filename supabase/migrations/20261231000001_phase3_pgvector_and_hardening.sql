-- Phase 3 Additive Hardening Migration (Prepared for owner review; NOT auto-applied)
-- Covers:
--   SEC-11: Explicit WITH CHECK on user_api_settings RLS policy
--   RED-09: Drop 5 redundant indexes duplicating UNIQUE constraints
--   MF-01:  Soft-delete deleted_at columns for memories & productivity_items
--   MK-01:  Optional pgvector extension + vector(768) columns & HNSW indexes (when supported)

-- 1. SEC-11: Explicit WITH CHECK on user_api_settings
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = 'user_api_settings'
  ) THEN
    DROP POLICY IF EXISTS owner_only_api_settings ON public.user_api_settings;
    DROP POLICY IF EXISTS "Users can manage own api settings" ON public.user_api_settings;
    DROP POLICY IF EXISTS user_api_settings_owner_all ON public.user_api_settings;
    CREATE POLICY user_api_settings_owner_all
      ON public.user_api_settings
      FOR ALL
      USING (owner_id = auth.uid())
      WITH CHECK (owner_id = auth.uid());
  END IF;
END $$;

-- 2. RED-09: Drop redundant indexes duplicating UNIQUE constraints
DROP INDEX IF EXISTS public.idx_pending_approvals_token;
DROP INDEX IF EXISTS public.idx_idempotency_owner_key;
DROP INDEX IF EXISTS public.idx_execution_records_execution_id;
DROP INDEX IF EXISTS public.idx_pairing_code;
DROP INDEX IF EXISTS public.idx_device_sessions_token;

-- 3. MF-01: Additive soft-delete support (30-day recovery window)
ALTER TABLE IF EXISTS public.memories
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz NULL;

ALTER TABLE IF EXISTS public.productivity_items
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz NULL;

CREATE INDEX IF NOT EXISTS idx_memories_owner_active
  ON public.memories (owner_id, updated_at DESC)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_productivity_owner_active
  ON public.productivity_items (owner_id, updated_at DESC)
  WHERE deleted_at IS NULL;

-- 4. MK-01: Enable pgvector safely (only succeeds when pgvector is available on Supabase plan)
CREATE EXTENSION IF NOT EXISTS vector;

ALTER TABLE IF EXISTS public.memories
  ADD COLUMN IF NOT EXISTS embedding_vec vector(768);

ALTER TABLE IF EXISTS public.knowledge_chunks
  ADD COLUMN IF NOT EXISTS embedding_vec vector(768);

CREATE INDEX IF NOT EXISTS idx_memories_embedding_hnsw
  ON public.memories USING hnsw (embedding_vec vector_cosine_ops);

CREATE INDEX IF NOT EXISTS idx_knowledge_chunks_embedding_hnsw
  ON public.knowledge_chunks USING hnsw (embedding_vec vector_cosine_ops);
