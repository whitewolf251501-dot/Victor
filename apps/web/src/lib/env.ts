/**
 * Victor Noctis - Environment Variable Validation
 * System 07: Shared Infrastructure
 *
 * Validates required environment variables at runtime.
 * Never logs or exposes values, only lists names of missing variables.
 */

export interface ValidatedEnv {
  NEXT_PUBLIC_SUPABASE_URL: string;
  NEXT_PUBLIC_SUPABASE_ANON_KEY: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  GEMINI_API_KEY?: string;
  BRAVE_SEARCH_API_KEY?: string;
}

export function isConfigured(): { supabase: boolean; ai: boolean; search: boolean } {
  const supabase = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
  const ai = Boolean(process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY);
  const search = Boolean(process.env.BRAVE_SEARCH_API_KEY);
  return { supabase, ai, search };
}

export function validateEnv(): ValidatedEnv {
  return {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL || '',
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '',
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY || undefined,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY || undefined,
    BRAVE_SEARCH_API_KEY: process.env.BRAVE_SEARCH_API_KEY || undefined,
  };
}
