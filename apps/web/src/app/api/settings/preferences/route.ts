import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { authenticateRequest } from '@/lib/victor/gateway-core';

export interface VictorUserPreferences {
  voiceRate: number;
  voicePitch: number;
  voiceLanguage: string;
  wakeWordEnabled: boolean;
  companionScale: number;
}

const DEFAULT_PREFS: VictorUserPreferences = {
  voiceRate: 0.9,
  voicePitch: 0.85,
  voiceLanguage: 'en-IN',
  wakeWordEnabled: false,
  companionScale: 1.0,
};

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { user, error: authError } = await authenticateRequest(request, supabase);

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const stored = (user.user_metadata?.victor_preferences ?? {}) as Partial<VictorUserPreferences>;
    return NextResponse.json({
      preferences: {
        ...DEFAULT_PREFS,
        ...stored,
      },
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

    const body = (await request.json().catch(() => ({}))) as Partial<VictorUserPreferences>;
    const existing = (user.user_metadata?.victor_preferences ?? {}) as Partial<VictorUserPreferences>;

    const nextPrefs: VictorUserPreferences = {
      voiceRate:
        typeof body.voiceRate === 'number'
          ? Math.min(2.0, Math.max(0.5, body.voiceRate))
          : existing.voiceRate ?? DEFAULT_PREFS.voiceRate,
      voicePitch:
        typeof body.voicePitch === 'number'
          ? Math.min(2.0, Math.max(0.5, body.voicePitch))
          : existing.voicePitch ?? DEFAULT_PREFS.voicePitch,
      voiceLanguage:
        typeof body.voiceLanguage === 'string' && body.voiceLanguage.trim()
          ? body.voiceLanguage.trim()
          : existing.voiceLanguage ?? DEFAULT_PREFS.voiceLanguage,
      wakeWordEnabled:
        typeof body.wakeWordEnabled === 'boolean'
          ? body.wakeWordEnabled
          : existing.wakeWordEnabled ?? DEFAULT_PREFS.wakeWordEnabled,
      companionScale:
        typeof body.companionScale === 'number'
          ? Math.min(1.8, Math.max(0.6, body.companionScale))
          : existing.companionScale ?? DEFAULT_PREFS.companionScale,
    };

    const { error: updateErr } = await supabase.auth.updateUser({
      data: { victor_preferences: nextPrefs },
    });

    if (updateErr) {
      return NextResponse.json({ error: updateErr.message }, { status: 500 });
    }

    return NextResponse.json({
      saved: true,
      preferences: nextPrefs,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
