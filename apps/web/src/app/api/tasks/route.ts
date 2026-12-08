import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { authenticateRequest } from '@/lib/victor/gateway-core';
import {
  ProductivityManager,
  computeProgressMetrics,
  detectScheduleConflict,
} from '@victor/core';
import type {
  ProductivityItemKind,
  ProductivityPriority,
  RecurrenceFrequency,
  TaskState,
} from '@victor/shared';

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { user, error: authError } = await authenticateRequest(request, supabase);

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const kindParam = searchParams.get('kind') as ProductivityItemKind | null;
    const projectParam = searchParams.get('project') || undefined;

    const manager = new ProductivityManager(supabase, user.id);
    const items = await manager.listItems({
      kind: kindParam || undefined,
      projectTag: projectParam,
    });
    const metrics = computeProgressMetrics(items);

    return NextResponse.json({
      items,
      metrics,
      // Backward-compatible legacy shape
      tasks: items.map((i) => ({
        id: i.id,
        owner_id: i.ownerId,
        description: i.title,
        state: i.state,
        created_at: i.createdAt,
        updated_at: i.updatedAt,
      })),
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

    const body = (await request.json().catch(() => ({}))) as {
      kind?: ProductivityItemKind;
      title?: string;
      description?: string;
      notes?: string;
      priority?: ProductivityPriority;
      dueAt?: string;
      startAt?: string;
      endAt?: string;
      projectTag?: string;
      recurrence?: RecurrenceFrequency;
    };

    const resolvedTitle = (body.title ?? body.description ?? '').trim();
    if (!resolvedTitle) {
      return NextResponse.json({ error: 'Title is required.' }, { status: 400 });
    }

    const manager = new ProductivityManager(supabase, user.id);
    let conflictWarning: string | undefined;
    if (body.kind === 'event' && body.startAt) {
      const existing = await manager.listItems({ kind: 'event' });
      const conflict = detectScheduleConflict(existing, body.startAt, body.endAt);
      if (conflict) {
        conflictWarning = `Overlaps with existing event: ${conflict.title}`;
      }
    }

    const item = await manager.createItem({
      kind: body.kind,
      title: resolvedTitle,
      notes: body.notes,
      priority: body.priority,
      dueAt: body.dueAt,
      startAt: body.startAt,
      endAt: body.endAt,
      projectTag: body.projectTag,
      recurrence: body.recurrence,
    });

    return NextResponse.json(
      {
        item,
        conflictWarning,
        task: {
          id: item.id,
          owner_id: item.ownerId,
          description: item.title,
          state: item.state,
          created_at: item.createdAt,
          updated_at: item.updatedAt,
        },
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { user, error: authError } = await authenticateRequest(request, supabase);

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = (await request.json().catch(() => ({}))) as {
      id?: string;
      title?: string;
      notes?: string;
      state?: TaskState;
      priority?: ProductivityPriority;
      dueAt?: string | null;
      startAt?: string | null;
      endAt?: string | null;
      projectTag?: string | null;
      recurrence?: RecurrenceFrequency;
      kind?: ProductivityItemKind;
    };

    if (!body.id) {
      return NextResponse.json({ error: 'Item id is required.' }, { status: 400 });
    }

    const manager = new ProductivityManager(supabase, user.id);
    const updated = await manager.updateItem(body.id, {
      title: body.title,
      notes: body.notes,
      state: body.state,
      priority: body.priority,
      dueAt: body.dueAt,
      startAt: body.startAt,
      endAt: body.endAt,
      projectTag: body.projectTag,
      recurrence: body.recurrence,
      kind: body.kind,
    });

    return NextResponse.json({ item: updated });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { user, error: authError } = await authenticateRequest(request, supabase);

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    let id = searchParams.get('id');
    if (!id) {
      const body = (await request.json().catch(() => ({}))) as { id?: string };
      id = body.id ?? null;
    }

    if (!id) {
      return NextResponse.json({ error: 'Item id is required.' }, { status: 400 });
    }

    const manager = new ProductivityManager(supabase, user.id);
    await manager.deleteItem(id);
    return NextResponse.json({ deleted: true, id });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
