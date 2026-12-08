-- Migration 20261208000001_productivity_mvp.sql
-- Phase 3 Daily MVP: Unified Productivity Items (Tasks, Reminders, Events, Projects, Notes, Routines)

CREATE TABLE IF NOT EXISTS public.productivity_items (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    kind text NOT NULL DEFAULT 'task' CHECK (kind IN ('task', 'reminder', 'event', 'note', 'routine', 'project')),
    title text NOT NULL,
    notes text DEFAULT '',
    state text NOT NULL DEFAULT 'planned' CHECK (state IN (
        'planned', 'awaiting_approval', 'authorized', 'running',
        'completed', 'failed', 'partially_completed', 'cancelled', 'blocked'
    )),
    priority text NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'critical')),
    due_at timestamptz,
    start_at timestamptz,
    end_at timestamptz,
    project_tag text,
    recurrence text NOT NULL DEFAULT 'none' CHECK (recurrence IN ('none', 'daily', 'weekdays', 'weekly')),
    streak_count integer NOT NULL DEFAULT 0,
    completed_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.productivity_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Productivity items viewable by owner"
    ON public.productivity_items FOR SELECT
    USING (owner_id = auth.uid());

CREATE POLICY "Productivity items insertable by owner"
    ON public.productivity_items FOR INSERT
    WITH CHECK (owner_id = auth.uid());

CREATE POLICY "Productivity items updatable by owner"
    ON public.productivity_items FOR UPDATE
    USING (owner_id = auth.uid())
    WITH CHECK (owner_id = auth.uid());

CREATE POLICY "Productivity items deletable by owner"
    ON public.productivity_items FOR DELETE
    USING (owner_id = auth.uid());

CREATE INDEX IF NOT EXISTS idx_productivity_owner_kind
    ON public.productivity_items (owner_id, kind, state);

CREATE INDEX IF NOT EXISTS idx_productivity_owner_due
    ON public.productivity_items (owner_id, due_at);

CREATE TRIGGER trigger_productivity_items_updated_at
    BEFORE UPDATE ON public.productivity_items
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();
