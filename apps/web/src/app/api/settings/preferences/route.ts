import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { authenticateRequest } from '@/lib/victor/gateway-core';
import {
  CONFIG_SCHEMA_VERSION,
  normalizePreferencesContract,
  type ControlStudioConfigSnapshot,
  type VictorPreferencesContract,
} from '@victor/shared';

export type VictorUserPreferences = VictorPreferencesContract;

function buildSnapshot(
  prefs: VictorPreferencesContract,
  activeProvider: string | null
): ControlStudioConfigSnapshot {
  return {
    schemaVersion: CONFIG_SCHEMA_VERSION,
    experienceMode: prefs.experienceMode,
    preferences: prefs,
    capabilities: {
      activeProvider,
      autoExtractMemories: true,
      streamingEnabled: true,
    },
    updatedAt: prefs.personality.updatedAt,
  };
}

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { user, error: authError } = await authenticateRequest(request, supabase);

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const stored = (user.user_metadata?.victor_preferences ?? {}) as Partial<VictorPreferencesContract>;
    const normalized = normalizePreferencesContract(stored, stored);

    const { data: activeKey } = await supabase
      .from('user_api_settings')
      .select('provider')
      .eq('owner_id', user.id)
      .eq('is_active', true)
      .maybeSingle();

    return NextResponse.json({
      preferences: normalized,
      snapshot: buildSnapshot(normalized, activeKey?.provider ?? null),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { user, error: authError } = await authenticateRequest(request, supabase);

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = (await request.json().catch(() => ({}))) as Partial<VictorPreferencesContract>;
    const existing = (user.user_metadata?.victor_preferences ?? {}) as Partial<VictorPreferencesContract>;
    const nextPrefs = normalizePreferencesContract(body, existing);

    const { error: updateErr } = await supabase.auth.updateUser({
      data: { victor_preferences: nextPrefs },
    });

    if (updateErr) {
      return NextResponse.json({ error: updateErr.message }, { status: 500 });
    }

    const { data: activeSetting } = await supabase
      .from('user_api_settings')
      .select('provider')
      .eq('owner_id', user.id)
      .eq('is_active', true)
      .neq('provider', 'brave')
      .maybeSingle();

    return NextResponse.json({
      saved: true,
      preferences: nextPrefs,
      snapshot: buildSnapshot(nextPrefs, activeSetting?.provider ?? null),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
