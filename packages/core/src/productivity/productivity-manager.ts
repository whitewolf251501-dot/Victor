import type { SupabaseClient } from '@supabase/supabase-js';
import {
  normalizeProjectTag,
  type ProductivityBriefSummary,
  type ProductivityItemContract,
  type ProductivityItemKind,
  type ProductivityPriority,
  type ProductivityProgressMetrics,
  type RecurrenceFrequency,
  type TaskState,
} from '@victor/shared';

const PROD_PREFIX = '[VIC_PROD_V1]';

const PRIORITY_RANK: Record<ProductivityPriority, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
};

export interface CreateProductivityItemInput {
  kind?: ProductivityItemKind;
  title: string;
  notes?: string;
  priority?: ProductivityPriority;
  dueAt?: string;
  startAt?: string;
  endAt?: string;
  projectTag?: string;
  recurrence?: RecurrenceFrequency;
}

export interface UpdateProductivityItemInput {
  title?: string;
  notes?: string;
  state?: TaskState;
  priority?: ProductivityPriority;
  dueAt?: string | null;
  startAt?: string | null;
  endAt?: string | null;
  projectTag?: string | null;
  recurrence?: RecurrenceFrequency;
  streakCount?: number;
  completedAt?: string | null;
  kind?: ProductivityItemKind;
}

function isMissingTableError(error: { message?: string; code?: string } | null | undefined): boolean {
  if (!error) return false;
  const msg = (error.message ?? '').toLowerCase();
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    msg.includes('productivity_items') &&
      (msg.includes('does not exist') || msg.includes('schema cache') || msg.includes('not found'))
  );
}

interface LegacyEncodedMeta {
  kind: ProductivityItemKind;
  title: string;
  notes?: string;
  priority: ProductivityPriority;
  dueAt?: string;
  startAt?: string;
  endAt?: string;
  projectTag?: string;
  recurrence: RecurrenceFrequency;
  streakCount: number;
  completedAt?: string;
}

export function encodeLegacyTaskDescription(meta: LegacyEncodedMeta): string {
  return `${PROD_PREFIX}${JSON.stringify(meta)}`;
}

export function decodeTaskRow(row: Record<string, any>): ProductivityItemContract {
  const rawDesc = typeof row.description === 'string' ? row.description : '';
  if (rawDesc.startsWith(PROD_PREFIX)) {
    try {
      const parsed = JSON.parse(rawDesc.slice(PROD_PREFIX.length)) as Partial<LegacyEncodedMeta>;
      return {
        id: String(row.id),
        ownerId: String(row.owner_id),
        kind: parsed.kind ?? 'task',
        title: parsed.title || 'Untitled',
        notes: parsed.notes,
        state: (row.state as TaskState) ?? 'planned',
        priority: parsed.priority ?? 'medium',
        dueAt: parsed.dueAt,
        startAt: parsed.startAt,
        endAt: parsed.endAt,
        projectTag: parsed.projectTag,
        recurrence: parsed.recurrence ?? 'none',
        streakCount: typeof parsed.streakCount === 'number' ? parsed.streakCount : 0,
        completedAt: parsed.completedAt,
        createdAt: String(row.created_at),
        updatedAt: String(row.updated_at),
      };
    } catch {
      // Fall through to plain task representation
    }
  }

  return {
    id: String(row.id),
    ownerId: String(row.owner_id),
    kind: 'task',
    title: rawDesc || 'Task',
    state: (row.state as TaskState) ?? 'planned',
    priority: 'medium',
    recurrence: 'none',
    streakCount: 0,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapNativeRow(row: Record<string, any>): ProductivityItemContract {
  return {
    id: String(row.id),
    ownerId: String(row.owner_id),
    kind: (row.kind as ProductivityItemKind) ?? 'task',
    title: String(row.title ?? 'Untitled'),
    notes: row.notes || undefined,
    state: (row.state as TaskState) ?? 'planned',
    priority: (row.priority as ProductivityPriority) ?? 'medium',
    dueAt: row.due_at ?? undefined,
    startAt: row.start_at ?? undefined,
    endAt: row.end_at ?? undefined,
    projectTag: row.project_tag ?? undefined,
    recurrence: (row.recurrence as RecurrenceFrequency) ?? 'none',
    streakCount: typeof row.streak_count === 'number' ? row.streak_count : 0,
    completedAt: row.completed_at ?? undefined,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function advanceRoutineDueDate(
  recurrence: RecurrenceFrequency,
  fromDate: Date = new Date()
): string | undefined {
  if (recurrence === 'none') return undefined;
  const next = new Date(fromDate.getTime());
  if (recurrence === 'daily') {
    next.setUTCDate(next.getUTCDate() + 1);
  } else if (recurrence === 'weekly') {
    next.setUTCDate(next.getUTCDate() + 7);
  } else if (recurrence === 'weekdays') {
    do {
      next.setUTCDate(next.getUTCDate() + 1);
    } while (next.getUTCDay() === 0 || next.getUTCDay() === 6);
  }
  return next.toISOString();
}

export function detectScheduleConflict(
  items: ProductivityItemContract[],
  startAtIso: string,
  endAtIso?: string,
  excludeId?: string
): ProductivityItemContract | null {
  const start = new Date(startAtIso).getTime();
  if (Number.isNaN(start)) return null;
  const end = endAtIso ? new Date(endAtIso).getTime() : start + 60 * 60 * 1000;
  const safeEnd = Number.isNaN(end) || end <= start ? start + 60 * 60 * 1000 : end;

  for (const item of items) {
    if (excludeId && item.id === excludeId) continue;
    if (item.kind !== 'event' || item.state === 'cancelled' || !item.startAt) continue;
    const itemStart = new Date(item.startAt).getTime();
    if (Number.isNaN(itemStart)) continue;
    const itemEndRaw = item.endAt ? new Date(item.endAt).getTime() : itemStart + 60 * 60 * 1000;
    const itemEnd = Number.isNaN(itemEndRaw) || itemEndRaw <= itemStart ? itemStart + 60 * 60 * 1000 : itemEndRaw;
    if (start < itemEnd && safeEnd > itemStart) {
      return item;
    }
  }
  return null;
}

export function computeProgressMetrics(
  items: ProductivityItemContract[],
  now: Date = new Date()
): ProductivityProgressMetrics {
  const activeItems = items.filter((i) => i.state !== 'cancelled');
  const tasks = activeItems.filter((i) => i.kind === 'task');
  const completedTasks = tasks.filter((t) => t.state === 'completed').length;
  const openTasks = tasks.length - completedTasks;
  const completionRatePct = tasks.length > 0 ? Math.round((completedTasks / tasks.length) * 100) : 0;

  const nowMs = now.getTime();
  const next24hMs = nowMs + 24 * 60 * 60 * 1000;

  const reminders = activeItems.filter((i) => i.kind === 'reminder' && i.state !== 'completed');
  let overdueReminders = 0;
  let dueSoonReminders = 0;
  for (const rem of reminders) {
    if (!rem.dueAt) continue;
    const dueMs = new Date(rem.dueAt).getTime();
    if (Number.isNaN(dueMs)) continue;
    if (dueMs < nowMs) overdueReminders++;
    else if (dueMs <= next24hMs) dueSoonReminders++;
  }

  const upcomingEvents = activeItems.filter((i) => {
    if (i.kind !== 'event' || i.state === 'completed' || !i.startAt) return false;
    const s = new Date(i.startAt).getTime();
    return !Number.isNaN(s) && s >= nowMs;
  }).length;

  const projects = activeItems.filter((i) => i.kind === 'project' && i.state !== 'completed');
  const notes = activeItems.filter((i) => i.kind === 'note');
  const routines = activeItems.filter((i) => i.kind === 'routine');
  const bestRoutineStreak = routines.reduce((max, r) => Math.max(max, r.streakCount), 0);

  return {
    totalTasks: tasks.length,
    completedTasks,
    openTasks,
    completionRatePct,
    overdueReminders,
    dueSoonReminders,
    upcomingEvents,
    activeProjects: projects.length,
    notesCount: notes.length,
    activeRoutines: routines.length,
    bestRoutineStreak,
  };
}

export function buildProductivityBrief(
  items: ProductivityItemContract[],
  period: 'daily' | 'weekly',
  now: Date = new Date()
): ProductivityBriefSummary {
  const periodStart = new Date(now);
  periodStart.setUTCHours(0, 0, 0, 0);
  const periodEnd = new Date(periodStart);
  periodEnd.setUTCDate(periodEnd.getUTCDate() + (period === 'weekly' ? 7 : 1));

  const active = items.filter((i) => i.state !== 'cancelled');
  const metrics = computeProgressMetrics(active, now);

  const focusItems = active
    .filter((i) => i.kind === 'task' && i.state !== 'completed')
    .sort((a, b) => {
      const pDiff = PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority];
      if (pDiff !== 0) return pDiff;
      const aDue = a.dueAt ? new Date(a.dueAt).getTime() : Number.MAX_SAFE_INTEGER;
      const bDue = b.dueAt ? new Date(b.dueAt).getTime() : Number.MAX_SAFE_INTEGER;
      return aDue - bDue;
    })
    .slice(0, period === 'weekly' ? 8 : 5);

  const horizonMs = periodEnd.getTime();
  const dueReminders = active
    .filter((i) => {
      if (i.kind !== 'reminder' || i.state === 'completed') return false;
      if (!i.dueAt) return true;
      const t = new Date(i.dueAt).getTime();
      return Number.isNaN(t) || t <= horizonMs;
    })
    .sort((a, b) => {
      const ta = a.dueAt ? new Date(a.dueAt).getTime() : Number.MAX_SAFE_INTEGER;
      const tb = b.dueAt ? new Date(b.dueAt).getTime() : Number.MAX_SAFE_INTEGER;
      return ta - tb;
    });

  const scheduledEvents = active
    .filter((i) => {
      if (i.kind !== 'event' || i.state === 'completed' || !i.startAt) return false;
      const t = new Date(i.startAt).getTime();
      return !Number.isNaN(t) && t >= periodStart.getTime() && t <= horizonMs;
    })
    .sort((a, b) => new Date(a.startAt!).getTime() - new Date(b.startAt!).getTime());

  const projectItems = active.filter((i) => i.kind === 'project');
  const activeProjects = projectItems.map((proj) => {
    const tag = proj.projectTag || normalizeProjectTag(proj.title);
    const linked = active.filter(
      (i) => i.kind === 'task' && i.projectTag && normalizeProjectTag(i.projectTag) === tag
    );
    return {
      tag,
      title: proj.title,
      openCount: linked.filter((l) => l.state !== 'completed').length,
      completedCount: linked.filter((l) => l.state === 'completed').length,
    };
  });

  const highlights: string[] = [];
  if (metrics.overdueReminders > 0) {
    highlights.push(`${metrics.overdueReminders} overdue reminder(s) require immediate attention.`);
  }
  if (focusItems.length > 0) {
    highlights.push(`Top priority focus: ${focusItems[0].title} (${focusItems[0].priority.toUpperCase()}).`);
  }
  if (metrics.totalTasks > 0) {
    highlights.push(
      `Task execution progress: ${metrics.completedTasks}/${metrics.totalTasks} completed (${metrics.completionRatePct}%).`
    );
  }
  if (metrics.bestRoutineStreak > 0) {
    highlights.push(`Top active routine streak: ${metrics.bestRoutineStreak} cycle(s).`);
  }

  return {
    period,
    periodStart: periodStart.toISOString(),
    periodEnd: periodEnd.toISOString(),
    metrics,
    focusItems,
    dueReminders,
    scheduledEvents,
    activeProjects,
    highlights,
    generatedAt: now.toISOString(),
  };
}

export class ProductivityManager {
  constructor(
    private readonly supabase: SupabaseClient,
    private readonly ownerId: string
  ) {}

  public async listItems(filters?: {
    kind?: ProductivityItemKind;
    projectTag?: string;
    includeCancelled?: boolean;
  }): Promise<ProductivityItemContract[]> {
    const { data, error } = await this.supabase
      .from('productivity_items')
      .select('*')
      .eq('owner_id', this.ownerId)
      .order('created_at', { ascending: false })
      .limit(200);

    let items: ProductivityItemContract[];
    if (error && isMissingTableError(error)) {
      const fallback = await this.supabase
        .from('tasks')
        .select('id, owner_id, description, state, created_at, updated_at')
        .eq('owner_id', this.ownerId)
        .order('created_at', { ascending: false })
        .limit(200);
      if (fallback.error) {
        throw new Error(fallback.error.message);
      }
      items = (fallback.data ?? []).map((row) => decodeTaskRow(row));
    } else if (error) {
      throw new Error(error.message);
    } else {
      items = (data ?? []).map((row) => mapNativeRow(row));
    }

    if (!filters?.includeCancelled) {
      items = items.filter((i) => i.state !== 'cancelled');
    }
    if (filters?.kind) {
      items = items.filter((i) => i.kind === filters.kind);
    }
    if (filters?.projectTag) {
      const target = normalizeProjectTag(filters.projectTag);
      items = items.filter((i) => i.projectTag && normalizeProjectTag(i.projectTag) === target);
    }
    return items;
  }

  public async createItem(input: CreateProductivityItemInput): Promise<ProductivityItemContract> {
    const kind: ProductivityItemKind = input.kind ?? 'task';
    const title = input.title.trim();
    if (!title) {
      throw new Error('Title cannot be empty.');
    }

    const projectTag = input.projectTag?.trim()
      ? normalizeProjectTag(input.projectTag)
      : kind === 'project'
      ? normalizeProjectTag(title)
      : undefined;

    const payload = {
      owner_id: this.ownerId,
      kind,
      title,
      notes: input.notes?.trim() || '',
      state: 'planned' as TaskState,
      priority: input.priority ?? 'medium',
      due_at: input.dueAt || null,
      start_at: input.startAt || null,
      end_at: input.endAt || null,
      project_tag: projectTag || null,
      recurrence: input.recurrence ?? (kind === 'routine' ? 'daily' : 'none'),
      streak_count: 0,
    };

    const { data, error } = await this.supabase
      .from('productivity_items')
      .insert(payload)
      .select()
      .single();

    if (error && isMissingTableError(error)) {
      const encoded = encodeLegacyTaskDescription({
        kind,
        title,
        notes: payload.notes || undefined,
        priority: payload.priority,
        dueAt: payload.due_at ?? undefined,
        startAt: payload.start_at ?? undefined,
        endAt: payload.end_at ?? undefined,
        projectTag,
        recurrence: payload.recurrence,
        streakCount: 0,
      });
      const fallback = await this.supabase
        .from('tasks')
        .insert({
          owner_id: this.ownerId,
          description: encoded,
          state: 'planned',
        })
        .select('id, owner_id, description, state, created_at, updated_at')
        .single();
      if (fallback.error || !fallback.data) {
        throw new Error(fallback.error?.message || 'Failed to create item');
      }
      return decodeTaskRow(fallback.data);
    }

    if (error || !data) {
      throw new Error(error?.message || 'Failed to create productivity item');
    }
    return mapNativeRow(data);
  }

  public async updateItem(
    id: string,
    patch: UpdateProductivityItemInput
  ): Promise<ProductivityItemContract> {
    const { data: existingNative, error: fetchErr } = await this.supabase
      .from('productivity_items')
      .select('*')
      .eq('id', id)
      .eq('owner_id', this.ownerId)
      .maybeSingle();

    if (fetchErr && isMissingTableError(fetchErr)) {
      const { data: taskRow, error: taskFetchErr } = await this.supabase
        .from('tasks')
        .select('id, owner_id, description, state, created_at, updated_at')
        .eq('id', id)
        .eq('owner_id', this.ownerId)
        .maybeSingle();
      if (taskFetchErr || !taskRow) {
        throw new Error(taskFetchErr?.message || 'Item not found');
      }

      const current = decodeTaskRow(taskRow);
      const nextState = patch.state ?? current.state;
      let nextStreak = patch.streakCount ?? current.streakCount;
      let nextDueAt = patch.dueAt === null ? undefined : patch.dueAt ?? current.dueAt;
      let finalState = nextState;

      if (current.kind === 'routine' && patch.state === 'completed') {
        nextStreak = current.streakCount + 1;
        nextDueAt = advanceRoutineDueDate(patch.recurrence ?? current.recurrence, new Date());
        finalState = 'planned';
      }

      const nextEncoded = encodeLegacyTaskDescription({
        kind: patch.kind ?? current.kind,
        title: patch.title?.trim() || current.title,
        notes: patch.notes === undefined ? current.notes : patch.notes,
        priority: patch.priority ?? current.priority,
        dueAt: nextDueAt,
        startAt: patch.startAt === null ? undefined : patch.startAt ?? current.startAt,
        endAt: patch.endAt === null ? undefined : patch.endAt ?? current.endAt,
        projectTag:
          patch.projectTag === null
            ? undefined
            : patch.projectTag
            ? normalizeProjectTag(patch.projectTag)
            : current.projectTag,
        recurrence: patch.recurrence ?? current.recurrence,
        streakCount: nextStreak,
        completedAt:
          finalState === 'completed' ? patch.completedAt ?? new Date().toISOString() : undefined,
      });

      const { data: updatedTask, error: updTaskErr } = await this.supabase
        .from('tasks')
        .update({ description: nextEncoded, state: finalState })
        .eq('id', id)
        .eq('owner_id', this.ownerId)
        .select('id, owner_id, description, state, created_at, updated_at')
        .single();
      if (updTaskErr || !updatedTask) {
        throw new Error(updTaskErr?.message || 'Failed to update item');
      }
      return decodeTaskRow(updatedTask);
    }

    if (fetchErr || !existingNative) {
      throw new Error(fetchErr?.message || 'Productivity item not found');
    }

    const current = mapNativeRow(existingNative);
    const updates: Record<string, unknown> = {};
    if (patch.title !== undefined) updates.title = patch.title.trim();
    if (patch.notes !== undefined) updates.notes = patch.notes;
    if (patch.kind !== undefined) updates.kind = patch.kind;
    if (patch.priority !== undefined) updates.priority = patch.priority;
    if (patch.dueAt !== undefined) updates.due_at = patch.dueAt;
    if (patch.startAt !== undefined) updates.start_at = patch.startAt;
    if (patch.endAt !== undefined) updates.end_at = patch.endAt;
    if (patch.projectTag !== undefined) {
      updates.project_tag = patch.projectTag ? normalizeProjectTag(patch.projectTag) : null;
    }
    if (patch.recurrence !== undefined) updates.recurrence = patch.recurrence;

    if (current.kind === 'routine' && patch.state === 'completed') {
      updates.streak_count = current.streakCount + 1;
      updates.due_at = advanceRoutineDueDate(patch.recurrence ?? current.recurrence, new Date()) ?? null;
      updates.state = 'planned';
      updates.completed_at = new Date().toISOString();
    } else if (patch.state !== undefined) {
      updates.state = patch.state;
      updates.completed_at = patch.state === 'completed' ? patch.completedAt ?? new Date().toISOString() : null;
    }
    if (patch.streakCount !== undefined) updates.streak_count = patch.streakCount;

    const { data: updated, error: updErr } = await this.supabase
      .from('productivity_items')
      .update(updates)
      .eq('id', id)
      .eq('owner_id', this.ownerId)
      .select()
      .single();

    if (updErr || !updated) {
      throw new Error(updErr?.message || 'Failed to update productivity item');
    }
    return mapNativeRow(updated);
  }

  public async deleteItem(id: string): Promise<boolean> {
    const { error } = await this.supabase
      .from('productivity_items')
      .delete()
      .eq('id', id)
      .eq('owner_id', this.ownerId);

    if (error && isMissingTableError(error)) {
      const { error: cancelErr } = await this.supabase
        .from('tasks')
        .update({ state: 'cancelled' })
        .eq('id', id)
        .eq('owner_id', this.ownerId);
      if (cancelErr) throw new Error(cancelErr.message);
      return true;
    }

    if (error) {
      throw new Error(error.message);
    }
    return true;
  }
}
