-- Migration: 20261101000002_vte_pending_approvals.sql
-- Description: Victor Trust and Execution Engine (VTE) Schema (Pending Approvals and Audit Log)

-- 1. Pending Approvals Table
CREATE TABLE IF NOT EXISTS public.pending_approvals (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    capability_id text NOT NULL,
    params jsonb DEFAULT '{}'::jsonb,
    token text NOT NULL UNIQUE,
    expires_at timestamptz NOT NULL,
    confirmed_at timestamptz,
    denied_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.pending_approvals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Pending approvals are viewable by owner"
    ON public.pending_approvals FOR SELECT
    USING (owner_id = auth.uid());

CREATE POLICY "Pending approvals can be inserted by owner"
    ON public.pending_approvals FOR INSERT
    WITH CHECK (owner_id = auth.uid());

CREATE POLICY "Pending approvals can be updated by owner"
    ON public.pending_approvals FOR UPDATE
    USING (owner_id = auth.uid())
    WITH CHECK (owner_id = auth.uid());

CREATE POLICY "Pending approvals can be deleted by owner"
    ON public.pending_approvals FOR DELETE
    USING (owner_id = auth.uid());

CREATE INDEX IF NOT EXISTS idx_pending_approvals_token ON public.pending_approvals (token);
CREATE INDEX IF NOT EXISTS idx_pending_approvals_owner_expires ON public.pending_approvals (owner_id, expires_at);

-- 2. Audit Log Table
CREATE TABLE IF NOT EXISTS public.audit_log (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    capability_id text,
    authority_level integer,
    authorized boolean NOT NULL,
    reason text,
    device_id uuid REFERENCES public.devices(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;

-- Owner can read their own audit log, no insert/update/delete from client
CREATE POLICY "Audit logs are viewable by owner"
    ON public.audit_log FOR SELECT
    USING (owner_id = auth.uid());

CREATE INDEX IF NOT EXISTS idx_audit_log_owner_created ON public.audit_log (owner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_log_capability ON public.audit_log (capability_id);

-- Migration: 20261101000003_vte_hardening.sql
-- Description: VTE Hardening - Payload Hashes, Single-Use Consumption, Idempotency Store, and Execution Tracking

-- 1. Extend pending_approvals with payload_hash, consumed_at, and device_id
ALTER TABLE public.pending_approvals
    ADD COLUMN IF NOT EXISTS payload_hash text,
    ADD COLUMN IF NOT EXISTS consumed_at timestamptz,
    ADD COLUMN IF NOT EXISTS device_id uuid REFERENCES public.devices(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_pending_approvals_payload_hash ON public.pending_approvals (payload_hash);

-- 2. Idempotency Records Table
CREATE TABLE IF NOT EXISTS public.idempotency_records (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    idempotency_key text NOT NULL,
    capability_id text NOT NULL,
    payload_hash text NOT NULL,
    execution_id text NOT NULL,
    status text NOT NULL CHECK (status IN ('pending', 'completed', 'failed')),
    result jsonb,
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL,
    CONSTRAINT uq_idempotency_owner_key UNIQUE (owner_id, idempotency_key)
);

ALTER TABLE public.idempotency_records ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Idempotency records are viewable by owner"
    ON public.idempotency_records FOR SELECT
    USING (owner_id = auth.uid());

CREATE POLICY "Idempotency records can be inserted by owner"
    ON public.idempotency_records FOR INSERT
    WITH CHECK (owner_id = auth.uid());

CREATE POLICY "Idempotency records can be updated by owner"
    ON public.idempotency_records FOR UPDATE
    USING (owner_id = auth.uid())
    WITH CHECK (owner_id = auth.uid());

CREATE INDEX IF NOT EXISTS idx_idempotency_owner_key ON public.idempotency_records (owner_id, idempotency_key);
CREATE INDEX IF NOT EXISTS idx_idempotency_expires ON public.idempotency_records (expires_at);

-- 3. Execution Records Table
CREATE TABLE IF NOT EXISTS public.execution_records (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    execution_id text NOT NULL UNIQUE,
    owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    capability_id text NOT NULL,
    state text NOT NULL CHECK (state IN ('requested', 'denied', 'approval_required', 'authorized', 'queued', 'running', 'succeeded', 'failed', 'cancelled', 'timed_out')),
    authorized boolean NOT NULL,
    error text,
    error_code text,
    execution_time_ms integer,
    evidence jsonb,
    created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.execution_records ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Execution records are viewable by owner"
    ON public.execution_records FOR SELECT
    USING (owner_id = auth.uid());

CREATE POLICY "Execution records can be inserted by owner"
    ON public.execution_records FOR INSERT
    WITH CHECK (owner_id = auth.uid());

CREATE INDEX IF NOT EXISTS idx_execution_records_owner_created ON public.execution_records (owner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_execution_records_execution_id ON public.execution_records (execution_id);

-- Migration: 20261101000004_device_pairing_and_revocation.sql
-- Description: System 07 Universal Access Schema (Device Trust, Pairing Handshake, and Session Invalidation)

-- 1. Extend devices table
ALTER TABLE public.devices
    ADD COLUMN IF NOT EXISTS trust_status text NOT NULL DEFAULT 'active' CHECK (trust_status IN ('enrolled', 'paired', 'active', 'offline', 'revoked')),
    ADD COLUMN IF NOT EXISTS revoked_at timestamptz,
    ADD COLUMN IF NOT EXISTS device_secret_hash text;

CREATE INDEX IF NOT EXISTS idx_devices_owner_trust ON public.devices (owner_id, trust_status);
CREATE INDEX IF NOT EXISTS idx_devices_revoked ON public.devices (revoked_at);

-- 2. Device Pairing Requests Table
CREATE TABLE IF NOT EXISTS public.device_pairing_requests (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code text NOT NULL UNIQUE,
    owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    device_type text NOT NULL DEFAULT 'android',
    device_name text NOT NULL,
    expires_at timestamptz NOT NULL,
    claimed_at timestamptz,
    claimed_device_id uuid REFERENCES public.devices(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.device_pairing_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Pairing requests are viewable by owner"
    ON public.device_pairing_requests FOR SELECT
    USING (owner_id = auth.uid());

CREATE POLICY "Pairing requests can be created by owner"
    ON public.device_pairing_requests FOR INSERT
    WITH CHECK (owner_id = auth.uid());

CREATE POLICY "Pairing requests can be updated by owner"
    ON public.device_pairing_requests FOR UPDATE
    USING (owner_id = auth.uid())
    WITH CHECK (owner_id = auth.uid());

CREATE INDEX IF NOT EXISTS idx_pairing_code ON public.device_pairing_requests (code);
CREATE INDEX IF NOT EXISTS idx_pairing_owner_expires ON public.device_pairing_requests (owner_id, expires_at);

-- 3. Device Sessions Table
CREATE TABLE IF NOT EXISTS public.device_sessions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    device_id uuid NOT NULL REFERENCES public.devices(id) ON DELETE CASCADE,
    owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    session_token text NOT NULL UNIQUE,
    last_active timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL,
    is_revoked boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.device_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Device sessions are viewable by owner"
    ON public.device_sessions FOR SELECT
    USING (owner_id = auth.uid());

CREATE POLICY "Device sessions can be inserted by owner"
    ON public.device_sessions FOR INSERT
    WITH CHECK (owner_id = auth.uid());

CREATE POLICY "Device sessions can be updated by owner"
    ON public.device_sessions FOR UPDATE
    USING (owner_id = auth.uid())
    WITH CHECK (owner_id = auth.uid());

CREATE INDEX IF NOT EXISTS idx_device_sessions_token ON public.device_sessions (session_token);
CREATE INDEX IF NOT EXISTS idx_device_sessions_device ON public.device_sessions (device_id);

-- Migration 20261101000005_memory_knowledge_hardening.sql
-- System 02: Memory & Knowledge hardening with Provenance, Knowledge Documents, and RAG Chunks

-- 1. Extend memories table with provenance, confidence, and embedding metadata
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'memories' AND column_name = 'provenance'
    ) THEN
        ALTER TABLE public.memories
            ADD COLUMN provenance text NOT NULL DEFAULT 'user_stated'
            CHECK (provenance IN ('user_stated', 'inferred', 'external_source', 'system'));
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'memories' AND column_name = 'confidence'
    ) THEN
        ALTER TABLE public.memories
            ADD COLUMN confidence double precision NOT NULL DEFAULT 1.0
            CHECK (confidence >= 0.0 AND confidence <= 1.0);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'memories' AND column_name = 'source_ref'
    ) THEN
        ALTER TABLE public.memories ADD COLUMN source_ref text;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'memories' AND column_name = 'embedding_model'
    ) THEN
        ALTER TABLE public.memories ADD COLUMN embedding_model text;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'memories' AND column_name = 'embedding_version'
    ) THEN
        ALTER TABLE public.memories ADD COLUMN embedding_version text;
    END IF;
END $$;

-- 2. Knowledge Documents Table (RAG root records)
CREATE TABLE IF NOT EXISTS public.knowledge_documents (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    title text NOT NULL,
    source_uri text,
    mime_type text NOT NULL DEFAULT 'text/plain',
    content_hash text NOT NULL,
    chunk_count integer NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.knowledge_documents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Knowledge documents are viewable by owner"
    ON public.knowledge_documents FOR SELECT
    USING (owner_id = auth.uid());

CREATE POLICY "Knowledge documents can be inserted by owner"
    ON public.knowledge_documents FOR INSERT
    WITH CHECK (owner_id = auth.uid());

CREATE POLICY "Knowledge documents can be updated by owner"
    ON public.knowledge_documents FOR UPDATE
    USING (owner_id = auth.uid())
    WITH CHECK (owner_id = auth.uid());

CREATE POLICY "Knowledge documents can be deleted by owner"
    ON public.knowledge_documents FOR DELETE
    USING (owner_id = auth.uid());

CREATE INDEX IF NOT EXISTS idx_knowledge_docs_owner_hash
    ON public.knowledge_documents(owner_id, content_hash);

-- 3. Knowledge Chunks Table (RAG sliding window chunks with cascade delete)
CREATE TABLE IF NOT EXISTS public.knowledge_chunks (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id uuid NOT NULL REFERENCES public.knowledge_documents(id) ON DELETE CASCADE,
    owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    chunk_index integer NOT NULL,
    content text NOT NULL,
    token_count integer NOT NULL DEFAULT 0,
    embedding_model text,
    embedding_version text,
    created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.knowledge_chunks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Knowledge chunks are viewable by owner"
    ON public.knowledge_chunks FOR SELECT
    USING (owner_id = auth.uid());

CREATE POLICY "Knowledge chunks can be inserted by owner"
    ON public.knowledge_chunks FOR INSERT
    WITH CHECK (owner_id = auth.uid());

CREATE POLICY "Knowledge chunks can be updated by owner"
    ON public.knowledge_chunks FOR UPDATE
    USING (owner_id = auth.uid())
    WITH CHECK (owner_id = auth.uid());

CREATE POLICY "Knowledge chunks can be deleted by owner"
    ON public.knowledge_chunks FOR DELETE
    USING (owner_id = auth.uid());

CREATE INDEX IF NOT EXISTS idx_knowledge_chunks_document
    ON public.knowledge_chunks(document_id, chunk_index);

CREATE INDEX IF NOT EXISTS idx_knowledge_chunks_owner
    ON public.knowledge_chunks(owner_id);

-- Migration 20261101000006_conversation_context_hardening.sql
-- System 03: Conversation & Context Hardening with Monotonic Sequences and Safe Summaries

-- 1. Extend messages table with sequence numbering for deterministic ordering
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'messages' AND column_name = 'sequence_number'
    ) THEN
        ALTER TABLE public.messages
            ADD COLUMN sequence_number bigint NOT NULL DEFAULT 1;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_messages_conversation_sequence
    ON public.messages(conversation_id, sequence_number ASC);

-- 2. Conversation Summaries Table (Cascading with parent conversation)
CREATE TABLE IF NOT EXISTS public.conversation_summaries (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
    owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    summary text NOT NULL,
    key_decisions text[] NOT NULL DEFAULT '{}',
    open_tasks text[] NOT NULL DEFAULT '{}',
    from_message_id uuid REFERENCES public.messages(id) ON DELETE SET NULL,
    to_message_id uuid REFERENCES public.messages(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.conversation_summaries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Conversation summaries are viewable by owner"
    ON public.conversation_summaries FOR SELECT
    USING (owner_id = auth.uid());

CREATE POLICY "Conversation summaries can be inserted by owner"
    ON public.conversation_summaries FOR INSERT
    WITH CHECK (owner_id = auth.uid());

CREATE POLICY "Conversation summaries can be deleted by owner"
    ON public.conversation_summaries FOR DELETE
    USING (owner_id = auth.uid());

CREATE INDEX IF NOT EXISTS idx_conversation_summaries_conv
    ON public.conversation_summaries(conversation_id, created_at DESC);

-- Migration: 20261101000007_planning_orchestration_hardening.sql
-- Description: System 04 Planning & Orchestration Schema (Plans, Plan Steps, Plan Events)

-- 1. Plans Table
CREATE TABLE IF NOT EXISTS public.plans (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    task_id uuid NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
    owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    goal text NOT NULL,
    state text NOT NULL DEFAULT 'draft' CHECK (state IN (
        'draft', 'validated', 'executing', 'paused', 'completed', 'failed', 'cancelled'
    )),
    error text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    completed_at timestamptz
);

ALTER TABLE public.plans ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Plans viewable by owner"
    ON public.plans FOR SELECT
    USING (owner_id = auth.uid());

CREATE POLICY "Plans insertable by owner"
    ON public.plans FOR INSERT
    WITH CHECK (owner_id = auth.uid());

CREATE POLICY "Plans updatable by owner"
    ON public.plans FOR UPDATE
    USING (owner_id = auth.uid())
    WITH CHECK (owner_id = auth.uid());

CREATE POLICY "Plans deletable by owner"
    ON public.plans FOR DELETE
    USING (owner_id = auth.uid());

CREATE TRIGGER trigger_plans_updated_at
    BEFORE UPDATE ON public.plans
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();

-- 2. Plan Steps Table
CREATE TABLE IF NOT EXISTS public.plan_steps (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    plan_id uuid NOT NULL REFERENCES public.plans(id) ON DELETE CASCADE,
    task_id uuid NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
    owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    name text NOT NULL,
    capability_id text NOT NULL,
    authority_level integer NOT NULL CHECK (authority_level BETWEEN 0 AND 4),
    params jsonb DEFAULT '{}'::jsonb,
    dependencies jsonb DEFAULT '[]'::jsonb,
    state text NOT NULL DEFAULT 'pending' CHECK (state IN (
        'pending', 'ready', 'running', 'waiting_approval', 'completed', 'failed', 'cancelled', 'skipped'
    )),
    idempotency_key text NOT NULL,
    retry_count integer NOT NULL DEFAULT 0,
    max_retries integer NOT NULL DEFAULT 3,
    timeout_ms integer,
    approval_id uuid REFERENCES public.pending_approvals(id) ON DELETE SET NULL,
    result jsonb,
    error text,
    started_at timestamptz,
    completed_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.plan_steps ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Plan steps viewable by owner"
    ON public.plan_steps FOR SELECT
    USING (owner_id = auth.uid());

CREATE POLICY "Plan steps insertable by owner"
    ON public.plan_steps FOR INSERT
    WITH CHECK (owner_id = auth.uid());

CREATE POLICY "Plan steps updatable by owner"
    ON public.plan_steps FOR UPDATE
    USING (owner_id = auth.uid())
    WITH CHECK (owner_id = auth.uid());

CREATE POLICY "Plan steps deletable by owner"
    ON public.plan_steps FOR DELETE
    USING (owner_id = auth.uid());

CREATE TRIGGER trigger_plan_steps_updated_at
    BEFORE UPDATE ON public.plan_steps
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();

-- 3. Plan Events Table (Progress & Audit Trail)
CREATE TABLE IF NOT EXISTS public.plan_events (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    plan_id uuid NOT NULL REFERENCES public.plans(id) ON DELETE CASCADE,
    task_id uuid NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
    owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    step_id uuid REFERENCES public.plan_steps(id) ON DELETE CASCADE,
    type text NOT NULL,
    progress_pct integer NOT NULL CHECK (progress_pct BETWEEN 0 AND 100),
    message text NOT NULL,
    details jsonb DEFAULT '{}'::jsonb,
    created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.plan_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Plan events viewable by owner"
    ON public.plan_events FOR SELECT
    USING (owner_id = auth.uid());

CREATE POLICY "Plan events insertable by owner"
    ON public.plan_events FOR INSERT
    WITH CHECK (owner_id = auth.uid());

-- 4. Indexes
CREATE INDEX IF NOT EXISTS idx_plans_owner_state ON public.plans (owner_id, state);
CREATE INDEX IF NOT EXISTS idx_plans_task_id ON public.plans (task_id);
CREATE INDEX IF NOT EXISTS idx_plan_steps_plan_state ON public.plan_steps (plan_id, state);
CREATE INDEX IF NOT EXISTS idx_plan_steps_idempotency ON public.plan_steps (idempotency_key);
CREATE INDEX IF NOT EXISTS idx_plan_events_plan_created ON public.plan_events (plan_id, created_at);

CREATE TABLE IF NOT EXISTS user_api_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  provider text NOT NULL,
  api_key text NOT NULL,
  base_url text,
  model_override text,
  is_active boolean DEFAULT false,
  is_verified boolean DEFAULT false,
  last_verified_at timestamptz,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  UNIQUE(owner_id, provider)
);
ALTER TABLE user_api_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "owner_only_api_settings" ON user_api_settings
  FOR ALL USING (owner_id = auth.uid());

