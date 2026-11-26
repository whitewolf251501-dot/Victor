import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { cookies, headers } from 'next/headers';

/**
 * Creates a server-side Supabase client for Server Components,
 * Server Actions, and Route Handlers.
 * Uses only the public anon key with user session cookies or Bearer token.
 * Never exposes the service role key.
 */
export async function createClient(customUrl?: string, customAnonKey?: string) {
  const cookieStore = await cookies();
  let authHeader: string | null = null;
  try {
    const headerStore = await headers();
    authHeader = headerStore.get('authorization');
  } catch {
    // headers() might not be available in all contexts
  }

  const token = authHeader?.startsWith('Bearer ') ? authHeader.substring(7) : undefined;
  const supabaseUrl = customUrl || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = customAnonKey || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    return createServerClient(
      supabaseUrl || 'https://placeholder.supabase.co',
      supabaseAnonKey || 'placeholder',
      {
        cookies: {
          getAll() {
            return cookieStore.getAll();
          },
          setAll() {},
        },
      }
    );
  }

  const client = createServerClient(supabaseUrl, supabaseAnonKey, {
    global: {
      headers: authHeader ? { Authorization: authHeader } : undefined,
    },
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        } catch {
          // Handled gracefully when invoked from a Server Component
        }
      },
    },
  });

  if (token) {
    const originalGetUser = client.auth.getUser.bind(client.auth);
    client.auth.getUser = async (jwt?: string) => {
      return originalGetUser(jwt || token);
    };
  }

  return client;
}
