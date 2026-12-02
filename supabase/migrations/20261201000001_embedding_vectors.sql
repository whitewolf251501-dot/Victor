-- Migration 20261201000001_embedding_vectors.sql
-- Adds vector embedding float array storage to knowledge_chunks and memories
-- Uses double precision[] so semantic cosine retrieval works across all Postgres/Supabase deployments

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'knowledge_chunks' AND column_name = 'embedding'
    ) THEN
        ALTER TABLE public.knowledge_chunks ADD COLUMN embedding double precision[];
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'memories' AND column_name = 'embedding'
    ) THEN
        ALTER TABLE public.memories ADD COLUMN embedding double precision[];
    END IF;
END $$;
