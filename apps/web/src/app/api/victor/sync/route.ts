import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { authenticateRequest } from '@/lib/victor/gateway-core';
import { ProductivityManager, computeProgressMetrics } from '@victor/core';
import {
  normalizePreferencesContract,
  DEVICE_FORM_FACTOR_PROFILES,
  type VictorPreferencesContract,
} from '@victor/shared';
import { DEFAULT_STUDIO_STATE, normalizeStudioState, type VictorStudioState } from '@/lib/victor/studio-config';

export const dynamic = 'force-dynamic';

/**
 * M6.8 — Unified Cross-Device Synchronization Snapshot
 * Pulls preferences, Control Studio config, registered devices, recent conversations, and productivity metrics in one atomic request.
 */
export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { user, error: authError } = await authenticateRequest(request, supabase);

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const rawPrefs = (user.user_metadata?.victor_preferences ?? {}) as Partial<VictorPreferencesContract>;
    const rawStudio = (user.user_metadata?.victor_studio ?? DEFAULT_STUDIO_STATE) as Partial<VictorStudioState>;

    const [devicesRes, convsRes, productivityItems] = await Promise.all([
      supabase
        .from('devices')
        .select('id, name, type, status, last_seen')
        .eq('owner_id', user.id)
        .order('last_seen', { ascending: false })
        .limit(15),
      supabase
        .from('conversations')
        .select('id, title, device_id, updated_at')
        .eq('owner_id', user.id)
        .order('updated_at', { ascending: false })
        .limit(10),
      new ProductivityManager(supabase, user.id).listItems().catch(() => []),
    ]);

    return NextResponse.json({
      syncVersion: '2026.12.1',
      ownerId: user.id,
      preferences: normalizePreferencesContract(rawPrefs, rawPrefs),
      studio: normalizeStudioState(rawStudio, DEFAULT_STUDIO_STATE),
      devices: devicesRes.data ?? [],
      recentConversations: convsRes.data ?? [],
      productivityMetrics: computeProgressMetrics(productivityItems),
      supportedFormFactors: Object.keys(DEVICE_FORM_FACTOR_PROFILES),
      syncedAt: new Date().toISOString(),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
