import type { SupabaseClient, User } from '@supabase/supabase-js';
import {
  DEFAULT_STUDIO_STATE,
  normalizeStudioState,
  type VictorStudioState,
} from './studio-config';

/**
 * Loads Victor Control Studio state from the dedicated `user_studio_state` table
 * (never bloating the auth JWT cookie). Falls back to legacy `user_metadata.victor_studio`
 * during transition so existing owner data is never lost.
 */
export async function loadStudioState(
  supabase: SupabaseClient,
  user: { id: string; user_metadata?: Record<string, any> }
): Promise<VictorStudioState> {
  try {
    const { data, error } = await supabase
      .from('user_studio_state')
      .select('state')
      .eq('owner_id', user.id)
      .maybeSingle();

    if (!error && data?.state && typeof data.state === 'object') {
      return normalizeStudioState(data.state as Partial<VictorStudioState>, DEFAULT_STUDIO_STATE);
    }
  } catch {
    // Fall back to legacy metadata below if table is not yet migrated
  }

  const legacy = (user.user_metadata?.victor_studio ?? null) as Partial<VictorStudioState> | null;
  return normalizeStudioState(legacy, DEFAULT_STUDIO_STATE);
}

/**
 * Persists Victor Control Studio state into `user_studio_state` Postgres table
 * so `auth.users.user_metadata` and JWT cookies stay small (preventing HTTP 431).
 */
export async function saveStudioState(
  supabase: SupabaseClient,
  ownerId: string,
  nextStudio: VictorStudioState
): Promise<{ error: string | null }> {
  const { error } = await supabase.from('user_studio_state').upsert(
    {
      owner_id: ownerId,
      state: nextStudio,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'owner_id' }
  );

  if (error) {
    return { error: error.message };
  }
  return { error: null };
}
