import fs from 'node:fs';
import path from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { extractText } from 'unpdf';
import {
  parseUploadedDocument,
  ProductivityManager,
  type AuthorityEngine,
} from '@victor/core';
import type { CapabilityId, OwnerId, ProductivityPriority, TaskState } from '@victor/shared';
import { parseSkillMarkdown, type ParsedSkillDefinition } from './skill-parser';
import { extractDocText, extractDocxText, extractPdfText, extractXlsxText } from './zip-bundle';

export const IST_TIMEZONE = 'Asia/Kolkata';

/**
 * Normalizes a due date string into UTC ISO using Asia/Kolkata (+05:30)
 * when no timezone offset is supplied, and returns a readable IST string.
 */
export function normalizeDueDateToIST(raw?: string | null): { iso?: string; ist?: string; error?: string } {
  if (!raw || !raw.trim()) return {};
  const trimmed = raw.trim();

  let dateObj: Date;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    dateObj = new Date(`${trimmed}T23:59:00+05:30`);
  } else if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2})?$/.test(trimmed)) {
    const normalized = trimmed.replace(' ', 'T');
    dateObj = new Date(`${normalized}+05:30`);
  } else {
    dateObj = new Date(trimmed);
  }

  if (Number.isNaN(dateObj.getTime())) {
    return { error: `Invalid due date '${trimmed}'. Use YYYY-MM-DD, YYYY-MM-DD HH:mm (IST), or ISO-8601.` };
  }

  const ist = new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIMEZONE,
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(dateObj);

  return { iso: dateObj.toISOString(), ist: `${ist} IST` };
}

export interface DiscoveredSkill extends ParsedSkillDefinition {
  id: string;
  source: string;
  enabled: boolean;
}

export type TaskManagerAction = 'create' | 'list' | 'update' | 'complete' | 'delete';

export interface SkillExecutionRequest {
  skillName: string;
  filename?: string;
  mimeType?: string;
  bytes?: Uint8Array;
  query?: string;
  recipient?: string;
  subject?: string;
  body?: string;
  title?: string;
  action?: TaskManagerAction | string;
  taskId?: string;
  notes?: string;
  priority?: string;
  dueAt?: string | null;
  state?: string;
  projectTag?: string | null;
  approvalToken?: string;
  customSkills?: Partial<DiscoveredSkill>[];
  supabase?: SupabaseClient;
  ownerId?: string;
  productivityManager?: ProductivityManager;
  authorityEngine?: AuthorityEngine;
}

export interface SkillExecutionResult {
  ok: boolean;
  skill: string;
  version: string;
  status: 'completed' | 'approval_required' | 'ambiguous' | 'error' | 'blocked';
  output?: Record<string, unknown>;
  error?: string;
  approvalToken?: string;
  durationMs: number;
}

function findSkillsDirectory(): string | null {
  const candidates = [
    path.join(process.cwd(), 'skills'),
    path.join(process.cwd(), '..', '..', 'skills'),
    path.join(process.cwd(), '..', 'skills'),
  ];
  return candidates.find((d) => fs.existsSync(d)) ?? null;
}

/**
 * Discovers and parses all SKILL.md definitions from the repository's skills/ directory.
 */
export function discoverRepoSkills(): DiscoveredSkill[] {
  const dir = findSkillsDirectory();
  if (!dir) return [];

  const skills: DiscoveredSkill[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const skillFile = path.join(dir, entry.name, 'SKILL.md');
    if (!fs.existsSync(skillFile)) continue;
    const raw = fs.readFileSync(skillFile, 'utf-8');
    const parsed = parseSkillMarkdown(raw, entry.name);
    skills.push({
      id: `skill-${parsed.name}`,
      source: `skills/${entry.name}/SKILL.md`,
      enabled: true,
      ...parsed,
    });
  }
  return skills;
}

/**
 * Resolves a registered skill by name (matching repo SKILL.md files or user-uploaded customSkills).
 */
export function resolveRegisteredSkill(
  skillName: string,
  customSkills: Partial<DiscoveredSkill>[] = []
): DiscoveredSkill | null {
  const target = skillName.trim().toLowerCase();
  const repoSkills = discoverRepoSkills();
  const customNormalized: DiscoveredSkill[] = customSkills.map((s, idx) => ({
    id: String(s.id || `custom-${idx}`),
    name: String(s.name || ''),
    version: String(s.version || '1.0.0'),
    description: String(s.description || ''),
    triggers: Array.isArray(s.triggers) ? s.triggers : [],
    inputs: Array.isArray(s.inputs) ? s.inputs : [],
    tools: Array.isArray(s.tools) ? s.tools : [],
    permissions: Array.isArray(s.permissions) ? s.permissions : [],
    outputFormat: String(s.outputFormat || 'text'),
    failureHandling: String(s.failureHandling || ''),
    hasTestCases: Boolean(s.hasTestCases),
    instructions: String(s.instructions || ''),
    source: String(s.source || 'custom'),
    enabled: s.enabled !== false,
  }));

  return (
    customNormalized.find((s) => s.name.toLowerCase() === target || s.id.toLowerCase() === target) ??
    repoSkills.find((s) => s.name.toLowerCase() === target || s.id.toLowerCase() === target) ??
    null
  );
}

/**
 * Executes a registered skill with real input validation, permission/approval enforcement,
 * and genuine underlying parser/provider execution (never fabricating success).
 */
export async function executeRegisteredSkill(req: SkillExecutionRequest): Promise<SkillExecutionResult> {
  const startedAt = Date.now();
  const skill = resolveRegisteredSkill(req.skillName, req.customSkills);
  if (!skill) {
    return {
      ok: false,
      skill: req.skillName,
      version: '0.0.0',
      status: 'error',
      error: `Skill '${req.skillName}' is not registered.`,
      durationMs: Date.now() - startedAt,
    };
  }
  if (!skill.enabled) {
    return {
      ok: false,
      skill: skill.name,
      version: skill.version,
      status: 'blocked',
      error: `Skill '${skill.name}' is currently disabled.`,
      durationMs: Date.now() - startedAt,
    };
  }

  const name = skill.name.toLowerCase();

  try {
    if (name === 'unpdf') {
      if (!req.bytes || req.bytes.length === 0) {
        return { ok: false, skill: skill.name, version: skill.version, status: 'error', error: 'PDF bytes are required.', durationMs: Date.now() - startedAt };
      }
      let text = '';
      try {
        const res = await extractText(req.bytes, { mergePages: true });
        text = (typeof res.text === 'string' ? res.text : '').trim();
      } catch {
        text = extractPdfText(req.bytes);
      }
      if (!text || text.length < 10) {
        return { ok: false, skill: skill.name, version: skill.version, status: 'error', error: 'Could not extract text from this PDF (it may be a scanned image-only PDF).', durationMs: Date.now() - startedAt };
      }
      return {
        ok: true,
        skill: skill.name,
        version: skill.version,
        status: 'completed',
        output: { text, charCount: text.length, mimeType: 'application/pdf' },
        durationMs: Date.now() - startedAt,
      };
    }

    if (name === 'docx-reader') {
      if (!req.bytes || req.bytes.length === 0) {
        return { ok: false, skill: skill.name, version: skill.version, status: 'error', error: 'DOCX/DOC bytes are required.', durationMs: Date.now() - startedAt };
      }
      const isDoc = (req.filename || '').toLowerCase().endsWith('.doc');
      const text = isDoc ? extractDocText(req.bytes) : extractDocxText(req.bytes);
      if (!text) {
        return { ok: false, skill: skill.name, version: skill.version, status: 'error', error: 'No readable text found in document.', durationMs: Date.now() - startedAt };
      }
      return {
        ok: true,
        skill: skill.name,
        version: skill.version,
        status: 'completed',
        output: {
          text,
          charCount: text.length,
          mimeType: isDoc ? 'application/msword' : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        },
        durationMs: Date.now() - startedAt,
      };
    }

    if (name === 'xlsx-analyzer') {
      if (!req.bytes || req.bytes.length === 0) {
        return { ok: false, skill: skill.name, version: skill.version, status: 'error', error: 'XLSX bytes are required.', durationMs: Date.now() - startedAt };
      }
      const text = extractXlsxText(req.bytes);
      if (!text) {
        return { ok: false, skill: skill.name, version: skill.version, status: 'error', error: 'No readable cells found in .xlsx file.', durationMs: Date.now() - startedAt };
      }
      return {
        ok: true,
        skill: skill.name,
        version: skill.version,
        status: 'completed',
        output: { text, charCount: text.length, mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
        durationMs: Date.now() - startedAt,
      };
    }

    if (name === 'csv-analyzer') {
      if (!req.bytes || req.bytes.length === 0) {
        return { ok: false, skill: skill.name, version: skill.version, status: 'error', error: 'CSV bytes are required.', durationMs: Date.now() - startedAt };
      }
      const parsed = await parseUploadedDocument({
        filename: req.filename || 'data.csv',
        mimeType: 'text/csv',
        bytes: req.bytes,
      });
      return {
        ok: true,
        skill: skill.name,
        version: skill.version,
        status: 'completed',
        output: { text: parsed.content, charCount: parsed.content.length, mimeType: 'text/csv' },
        durationMs: Date.now() - startedAt,
      };
    }

    if (name === 'email-composer') {
      if (!req.recipient || !req.subject) {
        return { ok: false, skill: skill.name, version: skill.version, status: 'error', error: 'Recipient and subject are required.', durationMs: Date.now() - startedAt };
      }
      if (!req.approvalToken || !req.approvalToken.trim()) {
        return {
          ok: false,
          skill: skill.name,
          version: skill.version,
          status: 'approval_required',
          error: 'L3 approval token is required before sending external email.',
          output: { recipient: req.recipient, subject: req.subject, drafted: true },
          durationMs: Date.now() - startedAt,
        };
      }
      const resendKey = process.env.RESEND_API_KEY?.trim();
      if (!resendKey) {
        return {
          ok: false,
          skill: skill.name,
          version: skill.version,
          status: 'blocked',
          error: 'Email delivery unavailable: RESEND_API_KEY is not configured.',
          durationMs: Date.now() - startedAt,
        };
      }
      return {
        ok: false,
        skill: skill.name,
        version: skill.version,
        status: 'blocked',
        error:
          'Direct email sending is disabled in skill-engine to prevent unverified completions. Use vic.email.send through AuthorityEngine/CapabilityInvoker for receipt-verified delivery.',
        output: { recipient: req.recipient, subject: req.subject, drafted: true },
        durationMs: Date.now() - startedAt,
      };
    }

    if (name === 'web-research') {
      if (!req.query || !req.query.trim()) {
        return { ok: false, skill: skill.name, version: skill.version, status: 'error', error: 'Search query is required.', durationMs: Date.now() - startedAt };
      }
      const braveKey = process.env.BRAVE_SEARCH_API_KEY?.trim();
      if (!braveKey) {
        return {
          ok: false,
          skill: skill.name,
          version: skill.version,
          status: 'blocked',
          error: 'Web search provider key (BRAVE_SEARCH_API_KEY) is not configured.',
          durationMs: Date.now() - startedAt,
        };
      }
      const searchUrl = `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(req.query.trim())}&count=5`;
      const res = await fetch(searchUrl, {
        headers: {
          Accept: 'application/json',
          'X-Subscription-Token': braveKey,
        },
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) {
        return {
          ok: false,
          skill: skill.name,
          version: skill.version,
          status: 'error',
          error: `Brave Search API failed with HTTP ${res.status}.`,
          durationMs: Date.now() - startedAt,
        };
      }
      const payload = (await res.json()) as {
        web?: { results?: Array<{ title?: string; url?: string; description?: string }> };
      };
      const results = (payload.web?.results ?? []).slice(0, 5).map((r) => ({
        title: r.title ?? '',
        url: r.url ?? '',
        description: r.description ?? '',
      }));
      return {
        ok: true,
        skill: skill.name,
        version: skill.version,
        status: 'completed',
        output: { query: req.query.trim(), provider: 'brave', resultCount: results.length, results },
        durationMs: Date.now() - startedAt,
      };
    }

    if (name === 'task-manager') {
      const actionRaw = String(req.action || 'create').trim().toLowerCase();
      const action = (['create', 'list', 'update', 'complete', 'delete'].includes(actionRaw)
        ? actionRaw
        : '') as TaskManagerAction | '';
      if (!action) {
        return {
          ok: false,
          skill: skill.name,
          version: skill.version,
          status: 'error',
          error: `Unsupported task-manager action '${actionRaw}'. Use create, list, update, complete, or delete.`,
          durationMs: Date.now() - startedAt,
        };
      }

      if (!req.supabase || !req.ownerId) {
        return {
          ok: false,
          skill: skill.name,
          version: skill.version,
          status: 'error',
          error: 'Real authenticated database context (supabase + ownerId) is required for task-manager.',
          durationMs: Date.now() - startedAt,
        };
      }

      const supabase = req.supabase;
      const ownerId = req.ownerId;
      const pm = req.productivityManager ?? new ProductivityManager(supabase, ownerId);

      // Helper: resolve a single task strictly scoped to ownerId; NEVER guess when >1 match.
      const resolveOwnedTask = async (
        targetId?: string,
        targetTitle?: string
      ): Promise<
        | { ok: true; item: { id: string; title: string; state: string } }
        | { ok: false; status: 'error' | 'ambiguous'; error: string; candidates?: Array<{ id: string; title: string; state: string }> }
      > => {
        const cleanId = targetId?.trim();
        if (cleanId) {
          const { data: row, error: fetchErr } = await supabase
            .from('productivity_items')
            .select('id, owner_id, title, state')
            .eq('id', cleanId)
            .eq('owner_id', ownerId)
            .maybeSingle();
          if (fetchErr) {
            return { ok: false, status: 'error', error: `Database error: ${fetchErr.message}` };
          }
          if (!row) {
            return { ok: false, status: 'error', error: `Task '${cleanId}' not found or not owned by requester.` };
          }
          return { ok: true, item: { id: row.id, title: row.title, state: row.state } };
        }

        const q = (targetTitle ?? req.query ?? '').trim().toLowerCase();
        if (!q) {
          return { ok: false, status: 'error', error: 'Specify a taskId or task title.' };
        }
        const all = await pm.listItems({ kind: 'task', includeCancelled: false });
        const exactMatches = all.filter((i) => i.title.trim().toLowerCase() === q);
        const matches = exactMatches.length > 0 ? exactMatches : all.filter((i) => i.title.toLowerCase().includes(q));

        if (matches.length === 0) {
          return { ok: false, status: 'error', error: `No task found matching '${targetTitle ?? req.query}'.` };
        }
        if (matches.length > 1) {
          return {
            ok: false,
            status: 'ambiguous',
            error: `Multiple tasks match '${targetTitle ?? req.query}'. Ask the owner which one they mean.`,
            candidates: matches.map((m) => ({ id: m.id, title: m.title, state: m.state })),
          };
        }
        return { ok: true, item: { id: matches[0].id, title: matches[0].title, state: matches[0].state } };
      };

      const normalizePriority = (p?: string): ProductivityPriority =>
        p === 'low' || p === 'high' ? p : 'medium';

      if (action === 'list') {
        const items = await pm.listItems({
          kind: 'task',
          projectTag: req.projectTag ?? undefined,
        });
        return {
          ok: true,
          skill: skill.name,
          version: skill.version,
          status: 'completed',
          output: {
            action: 'list',
            verified: true,
            timezone: IST_TIMEZONE,
            count: items.length,
            tasks: items.map((i) => ({
              id: i.id,
              title: i.title,
              notes: i.notes,
              state: i.state,
              priority: i.priority,
              dueAt: i.dueAt ?? null,
              dueAtIst: i.dueAt ? normalizeDueDateToIST(i.dueAt).ist ?? null : null,
              projectTag: i.projectTag ?? null,
            })),
          },
          durationMs: Date.now() - startedAt,
        };
      }

      if (action === 'create') {
        if (!req.title || !req.title.trim()) {
          return { ok: false, skill: skill.name, version: skill.version, status: 'error', error: 'Task title is required.', durationMs: Date.now() - startedAt };
        }
        const dueParsed = normalizeDueDateToIST(req.dueAt);
        if (dueParsed.error) {
          return { ok: false, skill: skill.name, version: skill.version, status: 'error', error: dueParsed.error, durationMs: Date.now() - startedAt };
        }
        const created = await pm.createItem({
          kind: 'task',
          title: req.title.trim(),
          notes: req.notes?.trim() ?? '',
          priority: normalizePriority(req.priority),
          dueAt: dueParsed.iso,
          projectTag: req.projectTag ?? undefined,
        });
        const { data: verified, error: verifyErr } = await supabase
          .from('productivity_items')
          .select('id, owner_id, title, state, due_at')
          .eq('id', created.id)
          .eq('owner_id', ownerId)
          .maybeSingle();
        if (verifyErr || !verified || verified.id !== created.id) {
          return {
            ok: false,
            skill: skill.name,
            version: skill.version,
            status: 'error',
            error: `Task creation could not be verified: ${verifyErr?.message ?? 'row missing on read-back'}`,
            durationMs: Date.now() - startedAt,
          };
        }
        return {
          ok: true,
          skill: skill.name,
          version: skill.version,
          status: 'completed',
          output: {
            action: 'create',
            verified: true,
            id: verified.id,
            title: verified.title,
            state: verified.state,
            priority: created.priority,
            dueAt: verified.due_at ?? null,
            dueAtIst: dueParsed.ist ?? null,
            timezone: IST_TIMEZONE,
          },
          durationMs: Date.now() - startedAt,
        };
      }

      if (action === 'update' || action === 'complete') {
        const resolved = await resolveOwnedTask(req.taskId, action === 'complete' ? (req.title ?? req.query) : (req.query ?? req.title));
        if (!resolved.ok) {
          return {
            ok: false,
            skill: skill.name,
            version: skill.version,
            status: resolved.status,
            error: resolved.error,
            output: resolved.candidates ? { candidates: resolved.candidates } : undefined,
            durationMs: Date.now() - startedAt,
          };
        }

        const dueParsed = req.dueAt !== undefined && req.dueAt !== null
          ? normalizeDueDateToIST(req.dueAt)
          : { iso: undefined, ist: undefined, error: undefined };
        if (dueParsed.error) {
          return { ok: false, skill: skill.name, version: skill.version, status: 'error', error: dueParsed.error, durationMs: Date.now() - startedAt };
        }

        const patch: {
          title?: string;
          notes?: string;
          priority?: ProductivityPriority;
          dueAt?: string | null;
          state?: TaskState;
          projectTag?: string | null;
        } = {};
        if (action === 'complete') {
          patch.state = 'completed';
        } else {
          if (req.title?.trim() && req.taskId?.trim()) patch.title = req.title.trim();
          if (req.notes !== undefined) patch.notes = req.notes;
          if (req.priority) patch.priority = normalizePriority(req.priority);
          if (req.dueAt === null) patch.dueAt = null;
          else if (dueParsed.iso) patch.dueAt = dueParsed.iso;
          if (req.state && ['planned', 'in_progress', 'completed', 'cancelled'].includes(req.state)) {
            patch.state = req.state as TaskState;
          }
          if (req.projectTag !== undefined) patch.projectTag = req.projectTag;
        }

        const updated = await pm.updateItem(resolved.item.id, patch);
        const { data: verified, error: verifyErr } = await supabase
          .from('productivity_items')
          .select('id, owner_id, title, state, due_at')
          .eq('id', updated.id)
          .eq('owner_id', ownerId)
          .maybeSingle();
        if (verifyErr || !verified || verified.id !== updated.id || (action === 'complete' && verified.state !== 'completed')) {
          return {
            ok: false,
            skill: skill.name,
            version: skill.version,
            status: 'error',
            error: `Task update could not be verified: ${verifyErr?.message ?? 'state mismatch on read-back'}`,
            durationMs: Date.now() - startedAt,
          };
        }
        return {
          ok: true,
          skill: skill.name,
          version: skill.version,
          status: 'completed',
          output: {
            action,
            verified: true,
            id: verified.id,
            title: verified.title,
            state: verified.state,
            dueAt: verified.due_at ?? null,
            dueAtIst: verified.due_at ? normalizeDueDateToIST(verified.due_at).ist ?? null : null,
            timezone: IST_TIMEZONE,
          },
          durationMs: Date.now() - startedAt,
        };
      }

      if (action === 'delete') {
        const resolved = await resolveOwnedTask(req.taskId, req.title ?? req.query);
        if (!resolved.ok) {
          return {
            ok: false,
            skill: skill.name,
            version: skill.version,
            status: resolved.status,
            error: resolved.error,
            output: resolved.candidates ? { candidates: resolved.candidates } : undefined,
            durationMs: Date.now() - startedAt,
          };
        }

        // L3 DELETE GATE: ALWAYS require owner approval verified & consumed by AuthorityEngine.
        if (!req.authorityEngine) {
          return {
            ok: false,
            skill: skill.name,
            version: skill.version,
            status: 'approval_required',
            error: 'L3 owner approval via AuthorityEngine is required before deleting a task.',
            output: { taskId: resolved.item.id, title: resolved.item.title },
            durationMs: Date.now() - startedAt,
          };
        }

        const deleteParams = { taskId: resolved.item.id, title: resolved.item.title };
        if (!req.approvalToken || !req.approvalToken.trim()) {
          const evalRes = await req.authorityEngine.evaluateOperation({
            capabilityId: 'vic.task.delete' as CapabilityId,
            params: deleteParams,
            ownerId,
          });
          return {
            ok: false,
            skill: skill.name,
            version: skill.version,
            status: 'approval_required',
            approvalToken: evalRes.approvalToken,
            error: 'Explicit owner approval is required before deleting this task.',
            output: { taskId: resolved.item.id, title: resolved.item.title },
            durationMs: Date.now() - startedAt,
          };
        }

        const consumed = await req.authorityEngine.getApprovalManager().consumeApproval(
          req.approvalToken.trim(),
          ownerId as OwnerId,
          deleteParams
        );
        if (!consumed.success) {
          return {
            ok: false,
            skill: skill.name,
            version: skill.version,
            status: 'approval_required',
            error: `Task delete denied: ${consumed.reason || 'Approval token is unconfirmed, expired, or invalid.'}`,
            output: { taskId: resolved.item.id, title: resolved.item.title },
            durationMs: Date.now() - startedAt,
          };
        }

        await pm.deleteItem(resolved.item.id);
        const { data: afterDelete } = await supabase
          .from('productivity_items')
          .select('id')
          .eq('id', resolved.item.id)
          .eq('owner_id', ownerId)
          .maybeSingle();
        if (afterDelete) {
          return {
            ok: false,
            skill: skill.name,
            version: skill.version,
            status: 'error',
            error: `Task '${resolved.item.id}' delete verification failed: row still exists.`,
            durationMs: Date.now() - startedAt,
          };
        }

        return {
          ok: true,
          skill: skill.name,
          version: skill.version,
          status: 'completed',
          output: {
            action: 'delete',
            deleted: true,
            verified: true,
            id: resolved.item.id,
            title: resolved.item.title,
          },
          durationMs: Date.now() - startedAt,
        };
      }
    }

    return {
      ok: true,
      skill: skill.name,
      version: skill.version,
      status: 'completed',
      output: { instructions: skill.instructions.slice(0, 500) },
      durationMs: Date.now() - startedAt,
    };
  } catch (err: unknown) {
    return {
      ok: false,
      skill: skill.name,
      version: skill.version,
      status: 'error',
      error: err instanceof Error ? err.message : 'Skill execution failed.',
      durationMs: Date.now() - startedAt,
    };
  }
}
