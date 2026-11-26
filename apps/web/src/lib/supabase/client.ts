import { createBrowserClient } from '@supabase/ssr';

/**
 * Creates a browser-side Supabase client.
 * Uses only public environment variables.
 */
export function createClient(customUrl?: string, customAnonKey?: string) {
  const supabaseUrl = customUrl || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = customAnonKey || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    return createBrowserClient(
      supabaseUrl || 'https://placeholder.supabase.co',
      supabaseAnonKey || 'placeholder'
    );
  }

  return createBrowserClient(supabaseUrl, supabaseAnonKey);
}
