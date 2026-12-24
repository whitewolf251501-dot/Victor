import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { authenticateRequest } from '@/lib/victor/gateway-core';
import {
  DEFAULT_STUDIO_STATE,
  normalizeStudioState,
  type VictorStudioState,
} from '@/lib/victor/studio-config';
import { discoverRepoSkills, executeRegisteredSkill } from '@/lib/victor/skill-engine';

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
    const repoSkills = discoverRepoSkills();
    return NextResponse.json({ studio, repoSkills });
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

    const body = (await request.json().catch(() => ({}))) as Partial<VictorStudioState> & {
      action?: string;
      skillName?: string;
      input?: Record<string, unknown>;
    };
    const existing = (user.user_metadata?.victor_studio ?? DEFAULT_STUDIO_STATE) as Partial<VictorStudioState>;

    if (body.action === 'execute_skill' && body.skillName) {
      const customSkills = Array.isArray((existing.uiSettings as any)?.customSkills)
        ? ((existing.uiSettings as any).customSkills as any[])
        : [];
      const result = await executeRegisteredSkill({
        skillName: String(body.skillName),
        query: typeof body.input?.query === 'string' ? body.input.query : undefined,
        recipient: typeof body.input?.recipient === 'string' ? body.input.recipient : undefined,
        subject: typeof body.input?.subject === 'string' ? body.input.subject : undefined,
        body: typeof body.input?.body === 'string' ? body.input.body : undefined,
        title: typeof body.input?.title === 'string' ? body.input.title : undefined,
        approvalToken: typeof body.input?.approvalToken === 'string' ? body.input.approvalToken : undefined,
        customSkills,
      });
      return NextResponse.json({ execution: result }, { status: result.ok ? 200 : result.status === 'approval_required' ? 403 : 400 });
    }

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
