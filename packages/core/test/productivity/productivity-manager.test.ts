import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { ProductivityItemContract } from '@victor/shared';
import {
  ProductivityManager,
  advanceRoutineDueDate,
  buildProductivityBrief,
  computeProgressMetrics,
  decodeTaskRow,
  detectScheduleConflict,
  encodeLegacyTaskDescription,
} from '../../src/productivity/productivity-manager';

function createFallbackTasksSupabase() {
  const rows: Array<Record<string, any>> = [
    {
      id: 'task-legacy-1',
      owner_id: 'owner-1',
      description: 'Legacy plain task from earlier workflow',
      state: 'planned',
      created_at: '2026-12-06T09:00:00.000Z',
      updated_at: '2026-12-06T09:00:00.000Z',
    },
  ];
  let idCounter = 1;

  const client = {
    from: (table: string) => {
      if (table === 'productivity_items') {
        const missingErr = {
          code: '42P01',
          message: 'relation "public.productivity_items" does not exist',
        };
        const missingChain: any = {
          select: () => missingChain,
          eq: () => missingChain,
          order: () => missingChain,
          limit: async () => ({ data: null, error: missingErr }),
          maybeSingle: async () => ({ data: null, error: missingErr }),
          single: async () => ({ data: null, error: missingErr }),
          insert: () => missingChain,
          update: () => missingChain,
          delete: () => ({ eq: () => ({ eq: async () => ({ error: missingErr }) }) }),
        };
        return missingChain;
      }

      // Fallback 'tasks' table simulator with multi-.eq() tracking
      return {
        select: () => {
          const filters: Array<[string, string]> = [];
          const chain: any = {
            eq: (col: string, val: string) => {
              filters.push([col, val]);
              return chain;
            },
            order: () => chain,
            limit: async () => ({
              data: rows.filter((r) => filters.every(([c, v]) => r[c] === v)),
              error: null,
            }),
            maybeSingle: async () => {
              const match = rows.find((r) => filters.every(([c, v]) => r[c] === v));
              return { data: match ?? null, error: null };
            },
          };
          return chain;
        },
        insert: (payload: Record<string, any>) => ({
          select: () => ({
            single: async () => {
              const row = {
                id: `task-gen-${idCounter++}`,
                owner_id: payload.owner_id,
                description: payload.description,
                state: payload.state ?? 'planned',
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
              };
              rows.push(row);
              return { data: row, error: null };
            },
          }),
        }),
        update: (patch: Record<string, any>) => ({
          eq: (_col: string, id: string) => ({
            eq: (_col2: string, ownerId: string) => {
              const applyPatch = () => {
                const target = rows.find((r) => r.id === id && r.owner_id === ownerId);
                if (!target) return null;
                Object.assign(target, patch, { updated_at: new Date().toISOString() });
                return target;
              };
              return {
                select: () => ({
                  single: async () => {
                    const updated = applyPatch();
                    return { data: updated, error: updated ? null : { message: 'Not found' } };
                  },
                }),
                then: (resolve: (val: any) => void) => {
                  applyPatch();
                  resolve({ error: null });
                },
              };
            },
          }),
        }),
      };
    },
  };

  return client as unknown as SupabaseClient;
}

describe('Phase 3 Daily MVP: ProductivityManager, Routines, Calendar & Briefs', () => {
  it('M3.1/M3.7/M3.8 gracefully falls back to tasks table when productivity_items migration is not applied', async () => {
    const mockDb = createFallbackTasksSupabase();
    const manager = new ProductivityManager(mockDb, 'owner-1');

    const initial = await manager.listItems();
    assert.equal(initial.length, 1);
    assert.equal(initial[0].kind, 'task');
    assert.equal(initial[0].title, 'Legacy plain task from earlier workflow');

    const routine = await manager.createItem({
      kind: 'routine',
      title: 'Morning Wolf Briefing',
      recurrence: 'daily',
      projectTag: 'daily-ops',
    });
    assert.equal(routine.kind, 'routine');
    assert.equal(routine.projectTag, 'daily-ops');

    const completedCycle = await manager.updateItem(routine.id, { state: 'completed' });
    assert.equal(completedCycle.streakCount, 1);
    assert.equal(completedCycle.state, 'planned');
    assert.ok(completedCycle.dueAt);

    await manager.deleteItem('task-legacy-1');
    const afterDelete = await manager.listItems();
    assert.equal(afterDelete.some((i) => i.id === 'task-legacy-1'), false);
  });

  it('M3.8 advanceRoutineDueDate skips weekends cleanly for weekday routines', () => {
    // 2026-12-11 is a Friday (UTC day 5) -> next weekday should be Monday 2026-12-14
    const friday = new Date('2026-12-11T09:00:00.000Z');
    const nextIso = advanceRoutineDueDate('weekdays', friday);
    assert.ok(nextIso);
    const nextDate = new Date(nextIso!);
    assert.equal(nextDate.getUTCDay(), 1);
  });

  it('M3.3 detectScheduleConflict flags overlapping calendar events accurately', () => {
    const items: ProductivityItemContract[] = [
      {
        id: 'ev-1',
        ownerId: 'o1',
        kind: 'event',
        title: 'Architecture Sync',
        state: 'planned',
        priority: 'high',
        startAt: '2026-12-08T10:00:00.000Z',
        endAt: '2026-12-08T11:00:00.000Z',
        recurrence: 'none',
        streakCount: 0,
        createdAt: '2026-12-07T00:00:00.000Z',
        updatedAt: '2026-12-07T00:00:00.000Z',
      },
    ];

    const overlap = detectScheduleConflict(
      items,
      '2026-12-08T10:30:00.000Z',
      '2026-12-08T11:30:00.000Z'
    );
    assert.equal(overlap?.id, 'ev-1');

    const clear = detectScheduleConflict(
      items,
      '2026-12-08T11:00:00.000Z',
      '2026-12-08T12:00:00.000Z'
    );
    assert.equal(clear, null);
  });

  it('M3.2/M3.6/M3.9/M3.10 computes accurate progress metrics and daily/weekly briefs', () => {
    const now = new Date('2026-12-07T12:00:00.000Z');
    const items: ProductivityItemContract[] = [
      {
        id: 't1',
        ownerId: 'o1',
        kind: 'task',
        title: 'Ship Daily MVP',
        state: 'completed',
        priority: 'critical',
        projectTag: 'victor-mvp',
        recurrence: 'none',
        streakCount: 0,
        createdAt: '2026-12-07T08:00:00.000Z',
        updatedAt: '2026-12-07T10:00:00.000Z',
      },
      {
        id: 't2',
        ownerId: 'o1',
        kind: 'task',
        title: 'Verify Android build',
        state: 'planned',
        priority: 'high',
        projectTag: 'victor-mvp',
        recurrence: 'none',
        streakCount: 0,
        createdAt: '2026-12-07T08:30:00.000Z',
        updatedAt: '2026-12-07T08:30:00.000Z',
      },
      {
        id: 'r1',
        ownerId: 'o1',
        kind: 'reminder',
        title: 'Submit tax filing',
        state: 'planned',
        priority: 'high',
        dueAt: '2026-12-07T10:00:00.000Z', // overdue
        recurrence: 'none',
        streakCount: 0,
        createdAt: '2026-12-07T07:00:00.000Z',
        updatedAt: '2026-12-07T07:00:00.000Z',
      },
      {
        id: 'p1',
        ownerId: 'o1',
        kind: 'project',
        title: 'Victor MVP',
        projectTag: 'victor-mvp',
        state: 'planned',
        priority: 'high',
        recurrence: 'none',
        streakCount: 0,
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-07T00:00:00.000Z',
      },
      {
        id: 'rt1',
        ownerId: 'o1',
        kind: 'routine',
        title: 'Evening review',
        state: 'planned',
        priority: 'medium',
        recurrence: 'daily',
        streakCount: 5,
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-07T00:00:00.000Z',
      },
    ];

    const metrics = computeProgressMetrics(items, now);
    assert.equal(metrics.totalTasks, 2);
    assert.equal(metrics.completedTasks, 1);
    assert.equal(metrics.completionRatePct, 50);
    assert.equal(metrics.overdueReminders, 1);
    assert.equal(metrics.bestRoutineStreak, 5);

    const brief = buildProductivityBrief(items, 'daily', now);
    assert.equal(brief.focusItems[0].id, 't2');
    assert.equal(brief.activeProjects[0].openCount, 1);
    assert.equal(brief.activeProjects[0].completedCount, 1);
    assert.ok(brief.highlights.some((h) => h.includes('overdue reminder')));
  });

  it('encodeLegacyTaskDescription & decodeTaskRow round-trip structured items losslessly', () => {
    const encoded = encodeLegacyTaskDescription({
      kind: 'note',
      title: 'Architecture Decision',
      notes: 'Preserve existing Supabase RLS policies.',
      priority: 'medium',
      projectTag: 'victor',
      recurrence: 'none',
      streakCount: 0,
    });
    const decoded = decodeTaskRow({
      id: 'id-1',
      owner_id: 'o-1',
      description: encoded,
      state: 'planned',
      created_at: '2026-12-07T00:00:00.000Z',
      updated_at: '2026-12-07T00:00:00.000Z',
    });
    assert.equal(decoded.kind, 'note');
    assert.equal(decoded.title, 'Architecture Decision');
    assert.equal(decoded.notes, 'Preserve existing Supabase RLS policies.');
    assert.equal(decoded.projectTag, 'victor');
  });
});
