import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/admin';
import {
  AuthorityEngine,
  BUILTIN_CAPABILITIES,
  CapabilityRegistry,
  ProductivityManager,
} from '@victor/core';
import { authenticateRequest } from '@/lib/victor/gateway-core';
import {
  normalizeStudioState,
  type VictorStudioState,
} from '@/lib/victor/studio-config';
import { loadStudioState, saveStudioState } from '@/lib/victor/studio-store';
import { discoverRepoSkills, executeRegisteredSkill } from '@/lib/victor/skill-engine';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { user, error: authError } = await authenticateRequest(request, supabase);

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const studio = await loadStudioState(supabase, user);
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
    const existing = await loadStudioState(supabase, user);

    if (body.action === 'execute_skill' && body.skillName) {
      const customSkills = Array.isArray((existing.uiSettings as any)?.customSkills)
        ? ((existing.uiSettings as any).customSkills as any[])
        : [];
      const registry = new CapabilityRegistry(BUILTIN_CAPABILITIES);
      const vteClient = createServiceClient() ?? supabase;
      const authorityEngine = new AuthorityEngine(registry, vteClient);
      const productivityManager = new ProductivityManager(supabase, user.id);

      const result = await executeRegisteredSkill({
        skillName: String(body.skillName),
        action: typeof body.input?.action === 'string' ? body.input.action : undefined,
        taskId: typeof body.input?.taskId === 'string' ? body.input.taskId : undefined,
        query: typeof body.input?.query === 'string' ? body.input.query : undefined,
        notes: typeof body.input?.notes === 'string' ? body.input.notes : undefined,
        priority: typeof body.input?.priority === 'string' ? body.input.priority : undefined,
        dueAt: typeof body.input?.dueAt === 'string' ? body.input.dueAt : undefined,
        state: typeof body.input?.state === 'string' ? body.input.state : undefined,
        projectTag: typeof body.input?.projectTag === 'string' ? body.input.projectTag : undefined,
        recipient: typeof body.input?.recipient === 'string' ? body.input.recipient : undefined,
        subject: typeof body.input?.subject === 'string' ? body.input.subject : undefined,
        body: typeof body.input?.body === 'string' ? body.input.body : undefined,
        title: typeof body.input?.title === 'string' ? body.input.title : undefined,
        approvalToken: typeof body.input?.approvalToken === 'string' ? body.input.approvalToken : undefined,
        customSkills,
        supabase,
        ownerId: user.id,
        productivityManager,
        authorityEngine,
      });
      const statusCode = result.ok
        ? 200
        : result.status === 'approval_required'
          ? 403
          : result.status === 'ambiguous'
            ? 409
            : 400;
      return NextResponse.json({ execution: result }, { status: statusCode });
    }

    const nextStudio = normalizeStudioState(body, existing);

    const { error: updateErr } = await saveStudioState(supabase, user.id, nextStudio);
    if (updateErr) {
      return NextResponse.json({ error: updateErr }, { status: 500 });
    }

    return NextResponse.json({ saved: true, studio: nextStudio });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
