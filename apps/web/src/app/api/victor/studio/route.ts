import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { authenticateRequest } from '@/lib/victor/gateway-core';
import {
  DEFAULT_STUDIO_STATE,
  normalizeStudioState,
  type VictorStudioState,
} from '@/lib/victor/studio-config';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { user, error: authError } = await authenticateRequest(request, supabase);

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const stored = (user.user_metadata?.victor_studio ?? null) as Partial<VictorStudioState> | null;
    const studio = normalizeStudioState(stored, DEFAULT_STUDIO_STATE);
    return NextResponse.json({ studio });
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

    const body = (await request.json().catch(() => ({}))) as Partial<VictorStudioState>;
    const existing = (user.user_metadata?.victor_studio ?? DEFAULT_STUDIO_STATE) as Partial<VictorStudioState>;
    const nextStudio = normalizeStudioState(body, existing);

    const { error: updateErr } = await supabase.auth.updateUser({
      data: { victor_studio: nextStudio },
    });
    if (updateErr) {
      return NextResponse.json({ error: updateErr.message }, { status: 500 });
    }

    return NextResponse.json({ saved: true, studio: nextStudio });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
