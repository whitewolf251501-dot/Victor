-- Migration 20261225000001_user_studio_state.sql
-- Moves Victor Control Studio state out of auth.users.user_metadata (JWT cookie)
-- into a dedicated owner-scoped Postgres table to prevent HTTP 431 oversized headers.

CREATE TABLE IF NOT EXISTS public.user_studio_state (
    owner_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    state jsonb NOT NULL DEFAULT '{}'::jsonb,
    updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.user_studio_state ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own studio state" ON public.user_studio_state;
CREATE POLICY "Users can view own studio state"
    ON public.user_studio_state FOR SELECT
    USING (auth.uid() = owner_id);

DROP POLICY IF EXISTS "Users can insert own studio state" ON public.user_studio_state;
CREATE POLICY "Users can insert own studio state"
    ON public.user_studio_state FOR INSERT
    WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "Users can update own studio state" ON public.user_studio_state;
CREATE POLICY "Users can update own studio state"
    ON public.user_studio_state FOR UPDATE
    USING (auth.uid() = owner_id)
    WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "Users can delete own studio state" ON public.user_studio_state;
CREATE POLICY "Users can delete own studio state"
    ON public.user_studio_state FOR DELETE
    USING (auth.uid() = owner_id);

NOTIFY pgrst, 'reload schema';
