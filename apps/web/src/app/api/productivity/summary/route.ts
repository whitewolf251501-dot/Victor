import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { authenticateRequest } from '@/lib/victor/gateway-core';
import { ProductivityManager, buildProductivityBrief } from '@victor/core';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { user, error: authError } = await authenticateRequest(request, supabase);

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const period = searchParams.get('period') === 'weekly' ? 'weekly' : 'daily';

    const manager = new ProductivityManager(supabase, user.id);
    const items = await manager.listItems();
    const brief = buildProductivityBrief(items, period);

    const nowMs = Date.now();
    const notifications = brief.dueReminders.slice(0, 10).map((r) => {
      const dueMs = r.dueAt ? new Date(r.dueAt).getTime() : NaN;
      const isOverdue = !Number.isNaN(dueMs) && dueMs < nowMs;
      return {
        id: r.id,
        title: r.title,
        dueAt: r.dueAt,
        severity: isOverdue ? 'overdue' : 'upcoming',
        projectTag: r.projectTag,
      };
    });

    return NextResponse.json({ brief, notifications });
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

    const body = (await request.json().catch(() => ({}))) as {
      period?: 'daily' | 'weekly';
    };
    const period = body.period === 'weekly' ? 'weekly' : 'daily';

    const manager = new ProductivityManager(supabase, user.id);
    const items = await manager.listItems();
    const brief = buildProductivityBrief(items, period);

    const focusTitles = brief.focusItems.map((i) => i.title);
    const goalText =
      focusTitles.length > 0
        ? `${period === 'weekly' ? 'Weekly' : 'Daily'} Focus Plan: ${focusTitles.join(' | ')}`
        : `${period === 'weekly' ? 'Weekly' : 'Daily'} Review — All tasks clear.`;

    const { data: taskRow, error: taskErr } = await supabase
      .from('tasks')
      .insert({
        owner_id: user.id,
        description: goalText,
        state: 'planned',
      })
      .select('id')
      .single();

    if (taskErr || !taskRow) {
      return NextResponse.json({ error: taskErr?.message || 'Failed to save focus task' }, { status: 500 });
    }

    const { data: planRow, error: planErr } = await supabase
      .from('plans')
      .insert({
        task_id: taskRow.id,
        owner_id: user.id,
        goal: goalText,
        state: 'validated',
      })
      .select()
      .single();

    if (planErr || !planRow) {
      return NextResponse.json({ error: planErr?.message || 'Failed to save focus plan' }, { status: 500 });
    }

    return NextResponse.json({ plan: planRow, brief }, { status: 201 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
