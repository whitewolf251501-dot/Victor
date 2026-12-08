'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { StudioShell, HudCard, HudMetricTile } from '@/components/control-studio/StudioShell';
import type {
  ExperienceMode,
  ProductivityBriefSummary,
  ProductivityItemContract,
  ProductivityItemKind,
  ProductivityPriority,
  RecurrenceFrequency,
} from '@victor/shared';

type ActiveTab =
  | 'overview'
  | 'task'
  | 'reminder'
  | 'event'
  | 'project'
  | 'note'
  | 'routine'
  | 'plans';

interface PlanRow {
  id: string;
  goal: string;
  state: string;
  created_at: string;
}

const PRIORITY_STYLES: Record<ProductivityPriority, string> = {
  critical: 'bg-red-500/15 border-red-500/40 text-red-300',
  high: 'bg-amber-500/15 border-amber-500/40 text-amber-300',
  medium: 'bg-sky-500/15 border-sky-500/40 text-sky-300',
  low: 'bg-slate-700/30 border-slate-600/40 text-slate-300',
};

export default function ProductivityHubPage() {
  const [items, setItems] = useState<ProductivityItemContract[]>([]);
  const [plans, setPlans] = useState<PlanRow[]>([]);
  const [brief, setBrief] = useState<ProductivityBriefSummary | null>(null);
  const [briefPeriod, setBriefPeriod] = useState<'daily' | 'weekly'>('daily');
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [experienceMode, setExperienceMode] = useState<ExperienceMode>('simple');
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Quick capture / creation form state
  const [formKind, setFormKind] = useState<ProductivityItemKind>('task');
  const [formTitle, setFormTitle] = useState('');
  const [formPriority, setFormPriority] = useState<ProductivityPriority>('medium');
  const [formProjectTag, setFormProjectTag] = useState('');
  const [formDueAt, setFormDueAt] = useState('');
  const [formRecurrence, setFormRecurrence] = useState<RecurrenceFrequency>('daily');
  const [formNotes, setFormNotes] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const loadWorkspace = useCallback(async () => {
    setIsLoading(true);
    try {
      const [tasksRes, summaryRes, plansRes, prefsRes] = await Promise.all([
        fetch('/api/tasks'),
        fetch(`/api/productivity/summary?period=${briefPeriod}`),
        fetch('/api/plans'),
        fetch('/api/settings/preferences'),
      ]);

      if (tasksRes.ok) {
        const d = await tasksRes.json();
        setItems(d.items ?? []);
      }
      if (summaryRes.ok) {
        const s = await summaryRes.json();
        setBrief(s.brief ?? null);
      }
      if (plansRes.ok) {
        const p = await plansRes.json();
        setPlans(p.plans ?? []);
      }
      if (prefsRes.ok) {
        const pr = await prefsRes.json();
        if (pr.preferences?.experienceMode) {
          setExperienceMode(pr.preferences.experienceMode);
        }
      }
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Failed to load productivity hub.');
    } finally {
      setIsLoading(false);
    }
  }, [briefPeriod]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const handleCreateItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim() || isSubmitting) return;

    setIsSubmitting(true);
    setNotice(null);
    try {
      const payload: Record<string, unknown> = {
        kind: formKind,
        title: formTitle.trim(),
        notes: formNotes.trim() || undefined,
        priority: formPriority,
        projectTag: formProjectTag.trim() || undefined,
        recurrence: formKind === 'routine' ? formRecurrence : 'none',
      };
      if (formDueAt) {
        const iso = new Date(formDueAt).toISOString();
        if (formKind === 'event') payload.startAt = iso;
        else payload.dueAt = iso;
      }

      const res = await fetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save item');

      setFormTitle('');
      setFormNotes('');
      setFormDueAt('');
      if (data.conflictWarning) {
        setNotice(`Saved with notice: ${data.conflictWarning}`);
      } else {
        setNotice(`Recorded ${formKind}: ${data.item?.title || 'saved'}`);
      }
      await loadWorkspace();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleItemState = async (item: ProductivityItemContract) => {
    const nextState = item.state === 'completed' ? 'planned' : 'completed';
    const res = await fetch('/api/tasks', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: item.id, state: nextState }),
    });
    if (res.ok) {
      await loadWorkspace();
    }
  };

  const handlePromoteNote = async (item: ProductivityItemContract) => {
    const res = await fetch('/api/tasks', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: item.id, kind: 'task' }),
    });
    if (res.ok) {
      setNotice(`Promoted note "${item.title}" to active task.`);
      await loadWorkspace();
    }
  };

  const handleDeleteItem = async (id: string) => {
    const res = await fetch(`/api/tasks?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (res.ok) {
      await loadWorkspace();
    }
  };

  const handleGenerateFocusPlan = async () => {
    setIsSubmitting(true);
    try {
      const res = await fetch('/api/productivity/summary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ period: briefPeriod }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Plan creation failed');
      setNotice(`Generated & persisted ${briefPeriod} focus plan.`);
      await loadWorkspace();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Plan creation failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePlanStateChange = async (planId: string, state: string) => {
    const res = await fetch('/api/plans', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: planId, state }),
    });
    if (res.ok) {
      await loadWorkspace();
    }
  };

  const filteredItems = useMemo(() => {
    let list = items;
    if (activeTab !== 'overview' && activeTab !== 'plans') {
      list = list.filter((i) => i.kind === activeTab);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (i) =>
          i.title.toLowerCase().includes(q) ||
          (i.notes || '').toLowerCase().includes(q) ||
          (i.projectTag || '').toLowerCase().includes(q)
      );
    }
    return list;
  }, [items, activeTab, searchQuery]);

  const metrics = brief?.metrics;

  return (
    <StudioShell
      title="COMMAND PRODUCTIVITY HUB"
      subtitle="Unified Tasks, Reminders, Schedules, Projects, Quick Notes, Routines & Daily Briefings"
      badge="DAILY MVP"
      mode={experienceMode}
      actions={
        <>
          <div className="flex rounded-lg border border-[#1b2a40] bg-[#0a121e] p-0.5 text-[11px] font-mono">
            <button
              type="button"
              onClick={() => setBriefPeriod('daily')}
              className={`px-2.5 py-1 rounded ${
                briefPeriod === 'daily' ? 'bg-[#20caff] text-black font-bold' : 'text-slate-400'
              }`}
            >
              Daily
            </button>
            <button
              type="button"
              onClick={() => setBriefPeriod('weekly')}
              className={`px-2.5 py-1 rounded ${
                briefPeriod === 'weekly' ? 'bg-[#20caff] text-black font-bold' : 'text-slate-400'
              }`}
            >
              Weekly
            </button>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={handleGenerateFocusPlan}
            className="px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-black text-xs font-mono font-bold"
          >
            + Generate Focus Plan
          </button>
        </>
      }
    >
      {/* Metrics Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <HudMetricTile
          label="Task Completion"
          value={metrics ? `${metrics.completionRatePct}% (${metrics.completedTasks}/${metrics.totalTasks})` : '—'}
          accent="emerald"
        />
        <HudMetricTile
          label="Due / Overdue Reminders"
          value={metrics ? `${metrics.dueSoonReminders} soon · ${metrics.overdueReminders} late` : '—'}
          accent={metrics && metrics.overdueReminders > 0 ? 'amber' : 'cyan'}
        />
        <HudMetricTile
          label="Active Projects & Events"
          value={metrics ? `${metrics.activeProjects} proj · ${metrics.upcomingEvents} ev` : '—'}
          accent="purple"
        />
        <HudMetricTile
          label="Top Routine Streak"
          value={metrics ? `${metrics.bestRoutineStreak} cycles (${metrics.activeRoutines} active)` : '—'}
          accent="cyan"
        />
      </div>

      {notice && (
        <div className="px-3.5 py-2 rounded-lg bg-sky-500/10 border border-sky-500/30 text-sky-200 text-xs font-mono flex items-center justify-between">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="text-slate-400 hover:text-white">
            ✕
          </button>
        </div>
      )}

      {/* Quick Capture / Unified Creation Form */}
      <HudCard title="Quick Capture & Scheduling" subtitle="Create tasks, timed reminders, calendar events, projects, notes, or daily routines">
        <form onSubmit={handleCreateItem} className="grid grid-cols-1 md:grid-cols-12 gap-2.5 text-xs font-mono">
          <select
            value={formKind}
            onChange={(e) => setFormKind(e.target.value as ProductivityItemKind)}
            className="md:col-span-2 bg-[#070b12] border border-[#1b2a40] rounded-lg px-2.5 py-2 text-white focus:border-[#20caff] outline-none"
          >
            <option value="task">Task</option>
            <option value="reminder">Reminder</option>
            <option value="event">Calendar Event</option>
            <option value="project">Project</option>
            <option value="note">Quick Note</option>
            <option value="routine">Routine</option>
          </select>

          <input
            type="text"
            value={formTitle}
            onChange={(e) => setFormTitle(e.target.value)}
            placeholder={`Add ${formKind} title...`}
            className="md:col-span-4 bg-[#070b12] border border-[#1b2a40] rounded-lg px-3 py-2 text-white placeholder-slate-500 focus:border-[#20caff] outline-none"
          />

          <select
            value={formPriority}
            onChange={(e) => setFormPriority(e.target.value as ProductivityPriority)}
            className="md:col-span-2 bg-[#070b12] border border-[#1b2a40] rounded-lg px-2.5 py-2 text-white focus:border-[#20caff] outline-none"
          >
            <option value="low">Low Priority</option>
            <option value="medium">Medium Priority</option>
            <option value="high">High Priority</option>
            <option value="critical">Critical</option>
          </select>

          <input
            type="text"
            value={formProjectTag}
            onChange={(e) => setFormProjectTag(e.target.value)}
            placeholder="Project tag"
            className="md:col-span-2 bg-[#070b12] border border-[#1b2a40] rounded-lg px-2.5 py-2 text-white placeholder-slate-500 focus:border-[#20caff] outline-none"
          />

          <button
            type="submit"
            disabled={isSubmitting || !formTitle.trim()}
            className="md:col-span-2 px-3 py-2 rounded-lg bg-[#20caff] hover:bg-[#38d4ff] disabled:opacity-40 text-black font-bold"
          >
            {isSubmitting ? 'Saving...' : '+ Add Item'}
          </button>

          {(formKind === 'reminder' || formKind === 'event' || formKind === 'task' || formKind === 'routine') && (
            <input
              type="datetime-local"
              value={formDueAt}
              onChange={(e) => setFormDueAt(e.target.value)}
              className="md:col-span-4 bg-[#070b12] border border-[#1b2a40] rounded-lg px-2.5 py-1.5 text-slate-200 focus:border-[#20caff] outline-none"
            />
          )}

          {formKind === 'routine' && (
            <select
              value={formRecurrence}
              onChange={(e) => setFormRecurrence(e.target.value as RecurrenceFrequency)}
              className="md:col-span-3 bg-[#070b12] border border-[#1b2a40] rounded-lg px-2.5 py-1.5 text-white focus:border-[#20caff] outline-none"
            >
              <option value="daily">Repeats Daily</option>
              <option value="weekdays">Repeats Weekdays</option>
              <option value="weekly">Repeats Weekly</option>
            </select>
          )}

          <input
            type="text"
            value={formNotes}
            onChange={(e) => setFormNotes(e.target.value)}
            placeholder="Optional notes or details..."
            className="md:col-span-5 bg-[#070b12] border border-[#1b2a40] rounded-lg px-3 py-1.5 text-white placeholder-slate-500 focus:border-[#20caff] outline-none"
          />
        </form>
      </HudCard>

      {/* Navigation Tabs + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5 font-mono text-xs">
          {(
            [
              ['overview', 'Daily/Weekly Brief'],
              ['task', 'Tasks'],
              ['reminder', 'Reminders'],
              ['event', 'Calendar'],
              ['project', 'Projects'],
              ['note', 'Notes'],
              ['routine', 'Routines'],
              ['plans', 'Saved Plans'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`px-3 py-1.5 rounded-lg border transition-colors ${
                activeTab === id
                  ? 'bg-[#20caff]/15 border-[#20caff]/60 text-[#20caff] font-bold'
                  : 'bg-[#0a121e] border-[#1b2a40] text-slate-400 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search productivity workspace..."
          className="bg-[#0a121e] border border-[#1b2a40] rounded-lg px-3 py-1.5 text-xs font-mono text-white placeholder-slate-500 focus:border-[#20caff] outline-none w-full sm:w-64"
        />
      </div>

      {/* Overview Brief Section */}
      {activeTab === 'overview' && brief && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <HudCard
            title={`${brief.period === 'weekly' ? 'Weekly' : 'Daily'} Operational Highlights`}
            subtitle={`Window: ${new Date(brief.periodStart).toLocaleDateString()} – ${new Date(brief.periodEnd).toLocaleDateString()}`}
          >
            {brief.highlights.length === 0 ? (
              <p className="text-xs font-mono text-slate-400">
                No open blockers detected. Add tasks, reminders, or routines above to track progress.
              </p>
            ) : (
              <ul className="space-y-2 text-xs font-mono text-slate-200">
                {brief.highlights.map((h, i) => (
                  <li key={i} className="p-2.5 rounded bg-[#070b12] border border-[#1b2a40]">
                    • {h}
                  </li>
                ))}
              </ul>
            )}
          </HudCard>

          <HudCard title="Upcoming Reminders & Agenda" subtitle="Pending alerts and scheduled blocks">
            {brief.dueReminders.length === 0 && brief.scheduledEvents.length === 0 ? (
              <p className="text-xs font-mono text-slate-400">No upcoming reminders or calendar events.</p>
            ) : (
              <div className="space-y-2 text-xs font-mono">
                {brief.dueReminders.map((r) => (
                  <div
                    key={r.id}
                    className="p-2.5 rounded bg-amber-500/10 border border-amber-500/30 flex items-center justify-between gap-2"
                  >
                    <span className="text-amber-200 truncate">⏰ {r.title}</span>
                    <span className="text-[10px] text-amber-300 shrink-0">
                      {r.dueAt ? new Date(r.dueAt).toLocaleString() : 'Anytime'}
                    </span>
                  </div>
                ))}
                {brief.scheduledEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="p-2.5 rounded bg-purple-500/10 border border-purple-500/30 flex items-center justify-between gap-2"
                  >
                    <span className="text-purple-200 truncate">📅 {ev.title}</span>
                    <span className="text-[10px] text-purple-300 shrink-0">
                      {ev.startAt ? new Date(ev.startAt).toLocaleString() : ''}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </HudCard>
        </div>
      )}

      {/* Saved Plans View */}
      {activeTab === 'plans' ? (
        <HudCard title="Persisted Focus Plans" subtitle="Backed by Supabase /api/plans">
          {plans.length === 0 ? (
            <p className="text-xs font-mono text-slate-400">
              No plans created yet. Use &quot;+ Generate Focus Plan&quot; to create one.
            </p>
          ) : (
            <div className="space-y-2.5">
              {plans.map((p) => (
                <div
                  key={p.id}
                  className="p-3 rounded-lg bg-[#070b12] border border-[#1b2a40] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div>
                    <div className="text-xs font-mono text-white">{p.goal}</div>
                    <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                      State: {p.state.toUpperCase()} · {new Date(p.created_at).toLocaleString()}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 text-[11px] font-mono">
                    {p.state !== 'completed' && (
                      <button
                        type="button"
                        onClick={() => handlePlanStateChange(p.id, 'completed')}
                        className="px-2.5 py-1 rounded bg-emerald-500/15 border border-emerald-500/40 text-emerald-300"
                      >
                        Complete
                      </button>
                    )}
                    {p.state !== 'cancelled' && p.state !== 'completed' && (
                      <button
                        type="button"
                        onClick={() => handlePlanStateChange(p.id, 'cancelled')}
                        className="px-2.5 py-1 rounded bg-red-500/10 border border-red-500/30 text-red-300"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </HudCard>
      ) : (
        <HudCard
          title={activeTab === 'overview' ? 'All Active Workspace Items' : `${activeTab.toUpperCase()} LIST`}
          subtitle={`${filteredItems.length} item(s) matched`}
        >
          {isLoading ? (
            <p className="text-xs font-mono text-slate-400">Synchronizing workspace items...</p>
          ) : filteredItems.length === 0 ? (
            <p className="text-xs font-mono text-slate-400">No matching items in this view.</p>
          ) : (
            <div className="space-y-2">
              {filteredItems.map((item) => {
                const isDone = item.state === 'completed';
                const timestamp = item.startAt || item.dueAt;
                return (
                  <div
                    key={item.id}
                    className={`p-3 rounded-lg border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                      isDone
                        ? 'bg-[#070b12]/60 border-[#1b2a40]/50 opacity-75'
                        : 'bg-[#070b12] border-[#1b2a40]'
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-1.5 py-0.5 rounded bg-slate-800 text-[10px] font-mono uppercase text-slate-300">
                          {item.kind}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded border text-[10px] font-mono uppercase ${PRIORITY_STYLES[item.priority]}`}
                        >
                          {item.priority}
                        </span>
                        {item.projectTag && (
                          <span className="px-1.5 py-0.5 rounded bg-purple-500/15 border border-purple-500/30 text-[10px] font-mono text-purple-300">
                            #{item.projectTag}
                          </span>
                        )}
                        {item.kind === 'routine' && (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-mono text-emerald-300">
                            🔥 Streak {item.streakCount} ({item.recurrence})
                          </span>
                        )}
                      </div>
                      <p className={`text-sm font-sans ${isDone ? 'line-through text-slate-400' : 'text-white'}`}>
                        {item.title}
                      </p>
                      {item.notes && <p className="text-xs font-mono text-slate-400">{item.notes}</p>}
                      {timestamp && (
                        <p className="text-[10px] font-mono text-sky-300">
                          Target: {new Date(timestamp).toLocaleString()}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0 text-[11px] font-mono">
                      {item.kind === 'routine' ? (
                        <button
                          type="button"
                          onClick={() => handleToggleItemState(item)}
                          className="px-2.5 py-1 rounded bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 font-bold"
                        >
                          Log Cycle (+1)
                        </button>
                      ) : item.kind === 'note' ? (
                        <button
                          type="button"
                          onClick={() => handlePromoteNote(item)}
                          className="px-2.5 py-1 rounded bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/40 text-sky-300"
                        >
                          Promote to Task
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleToggleItemState(item)}
                          className={`px-2.5 py-1 rounded border ${
                            isDone
                              ? 'bg-slate-800 border-slate-600 text-slate-300'
                              : 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/40 text-emerald-300'
                          }`}
                        >
                          {isDone ? 'Reopen' : 'Complete'}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleDeleteItem(item.id)}
                        className="px-2.5 py-1 rounded bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-300"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </HudCard>
      )}
    </StudioShell>
  );
}
