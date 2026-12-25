import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  AuthorityEngine,
  BUILTIN_ADAPTERS,
  BUILTIN_CAPABILITIES,
  CapabilityInvoker,
  CapabilityRegistry,
  ModelRouter,
  ProductivityManager,
} from '@victor/core';
import type { CapabilityId, IdentityContext, OwnerId } from '@victor/shared';
import {
  executeRegisteredSkill,
  normalizeDueDateToIST,
} from '../src/lib/victor/skill-engine';
import { runToolOrchestratedChat } from '../src/lib/victor/tool-orchestrator';

function createInMemorySupabase() {
  const tables: Record<string, any[]> = {
    productivity_items: [],
    pending_approvals: [],
    audit_log: [],
    execution_records: [],
  };
  let seq = 1;

  const client: any = {
    tables,
    from(table: string) {
      if (!tables[table]) tables[table] = [];
      let filters: Array<(r: any) => boolean> = [];
      let op: 'select' | 'insert' | 'update' | 'delete' = 'select';
      let payload: any = null;
      let wantSingle = false;
      let wantMaybeSingle = false;

      const exec = () => {
        const rows = tables[table];
        if (op === 'insert') {
          const list = Array.isArray(payload) ? payload : [payload];
          const inserted = list.map((item) => ({
            id: item.id || `row-${seq++}`,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            ...item,
          }));
          rows.push(...inserted);
          return { data: wantSingle || wantMaybeSingle ? inserted[0] : inserted, error: null, count: inserted.length };
        }
        const matched = rows.filter((r) => filters.every((fn) => fn(r)));
        if (op === 'update') {
          const updated = matched.map((r) => Object.assign(r, payload, { updated_at: new Date().toISOString() }));
          return { data: wantSingle || wantMaybeSingle ? (updated[0] ?? null) : updated, error: null, count: updated.length };
        }
        if (op === 'delete') {
          tables[table] = rows.filter((r) => !filters.every((fn) => fn(r)));
          return { data: matched, error: null, count: matched.length };
        }
        return { data: wantSingle || wantMaybeSingle ? (matched[0] ?? null) : [...matched], error: null, count: matched.length };
      };

      const q: any = {
        select() { return q; },
        insert(p: any) { op = 'insert'; payload = p; return q; },
        update(p: any) { op = 'update'; payload = p; return q; },
        delete() { op = 'delete'; return q; },
        eq(k: string, v: any) { filters.push((r) => r[k] === v); return q; },
        is(k: string, v: any) { filters.push((r) => (v === null ? r[k] == null : r[k] === v)); return q; },
        gt(k: string, v: any) { filters.push((r) => r[k] > v); return q; },
        order() { return q; },
        limit() { return q; },
        async single() { wantSingle = true; return exec(); },
        async maybeSingle() { wantMaybeSingle = true; return exec(); },
        then(resolve: any, reject: any) { return Promise.resolve(exec()).then(resolve, reject); },
      };
      return q;
    },
  };
  return client;
}

function makeRegistryAndEngine(supabase: any) {
  const registry = new CapabilityRegistry(BUILTIN_CAPABILITIES);
  for (const adapter of BUILTIN_ADAPTERS) {
    registry.registerAdapter(adapter);
  }
  const authorityEngine = new AuthorityEngine(registry, supabase);
  const invoker = new CapabilityInvoker(registry, authorityEngine);
  return { registry, authorityEngine, invoker };
}

function makeIdentity(ownerId: string): IdentityContext {
  return {
    ownerId: ownerId as OwnerId,
    actorType: 'owner',
    scopes: ['*'],
    roles: ['owner'],
    authMethod: 'session_jwt',
    correlationId: `corr-${ownerId}`,
    issuedAt: new Date().toISOString(),
  };
}

describe('P1 Step 1: Real task-manager skill & L3 delete approval across ALL paths', () => {
  it('interprets bare due dates in Asia/Kolkata (IST)', () => {
    const d1 = normalizeDueDateToIST('2026-12-26');
    assert.equal(d1.error, undefined);
    assert.equal(d1.iso, '2026-12-26T18:29:00.000Z'); // 23:59 IST = 18:29 UTC
    assert.ok(d1.ist?.endsWith('IST'));

    const d2 = normalizeDueDateToIST('2026-12-26 09:30');
    assert.equal(d2.iso, '2026-12-26T04:00:00.000Z'); // 09:30 IST = 04:00 UTC

    const bad = normalizeDueDateToIST('not-a-date');
    assert.ok(bad.error);
  });

  it('supports create, list, update, complete with verified DB read-back and strict owner isolation', async () => {
    const sb = createInMemorySupabase();
    const { authorityEngine } = makeRegistryAndEngine(sb);
    const pmA = new ProductivityManager(sb, 'owner-A');
    const pmB = new ProductivityManager(sb, 'owner-B');

    const created = await executeRegisteredSkill({
      skillName: 'task-manager',
      action: 'create',
      title: 'Prepare demo deck',
      priority: 'high',
      dueAt: '2026-12-26',
      supabase: sb,
      ownerId: 'owner-A',
      productivityManager: pmA,
      authorityEngine,
    });
    assert.equal(created.ok, true);
    assert.equal(created.output?.verified, true);
    const taskId = String(created.output?.id);

    // Owner B cannot see, update, complete, or delete Owner A's task
    const listB = await executeRegisteredSkill({
      skillName: 'task-manager',
      action: 'list',
      supabase: sb,
      ownerId: 'owner-B',
      productivityManager: pmB,
      authorityEngine,
    });
    assert.equal(listB.output?.count, 0);

    const updateB = await executeRegisteredSkill({
      skillName: 'task-manager',
      action: 'update',
      taskId,
      notes: 'hijack',
      supabase: sb,
      ownerId: 'owner-B',
      productivityManager: pmB,
      authorityEngine,
    });
    assert.equal(updateB.ok, false);

    const completeB = await executeRegisteredSkill({
      skillName: 'task-manager',
      action: 'complete',
      taskId,
      supabase: sb,
      ownerId: 'owner-B',
      productivityManager: pmB,
      authorityEngine,
    });
    assert.equal(completeB.ok, false);

    const deleteB = await executeRegisteredSkill({
      skillName: 'task-manager',
      action: 'delete',
      taskId,
      supabase: sb,
      ownerId: 'owner-B',
      productivityManager: pmB,
      authorityEngine,
    });
    assert.equal(deleteB.ok, false);
    assert.equal(sb.tables.productivity_items.length, 1);

    // Owner A updates and completes their own task
    const updatedA = await executeRegisteredSkill({
      skillName: 'task-manager',
      action: 'update',
      taskId,
      notes: 'Add metrics slide',
      supabase: sb,
      ownerId: 'owner-A',
      productivityManager: pmA,
      authorityEngine,
    });
    assert.equal(updatedA.ok, true);
    assert.equal(updatedA.output?.verified, true);

    const completedA = await executeRegisteredSkill({
      skillName: 'task-manager',
      action: 'complete',
      taskId,
      supabase: sb,
      ownerId: 'owner-A',
      productivityManager: pmA,
      authorityEngine,
    });
    assert.equal(completedA.ok, true);
    assert.equal(completedA.output?.state, 'completed');
  });

  it('refuses to guess when multiple tasks match a title', async () => {
    const sb = createInMemorySupabase();
    const { authorityEngine } = makeRegistryAndEngine(sb);
    const pm = new ProductivityManager(sb, 'owner-A');

    await executeRegisteredSkill({ skillName: 'task-manager', action: 'create', title: 'Buy milk morning', supabase: sb, ownerId: 'owner-A', productivityManager: pm, authorityEngine });
    await executeRegisteredSkill({ skillName: 'task-manager', action: 'create', title: 'Buy milk evening', supabase: sb, ownerId: 'owner-A', productivityManager: pm, authorityEngine });

    const amb = await executeRegisteredSkill({
      skillName: 'task-manager',
      action: 'complete',
      title: 'Buy milk',
      supabase: sb,
      ownerId: 'owner-A',
      productivityManager: pm,
      authorityEngine,
    });
    assert.equal(amb.ok, false);
    assert.equal(amb.status, 'ambiguous');
    assert.equal((amb.output?.candidates as any[]).length, 2);
  });

  it('blocks task delete without owner approval on ALL paths (skill, adapter, vic_task_delete, vic_skill_execute)', async () => {
    const sb = createInMemorySupabase();
    const { registry, authorityEngine, invoker } = makeRegistryAndEngine(sb);
    const pm = new ProductivityManager(sb, 'owner-A');
    const idCtx = makeIdentity('owner-A');

    const created = await executeRegisteredSkill({
      skillName: 'task-manager',
      action: 'create',
      title: 'Critical launch task',
      supabase: sb,
      ownerId: 'owner-A',
      productivityManager: pm,
      authorityEngine,
    });
    const taskId = String(created.output?.id);

    // Path 1: Direct executeRegisteredSkill (Studio execute_skill path) without token & with forged token
    const skillNoToken = await executeRegisteredSkill({
      skillName: 'task-manager',
      action: 'delete',
      taskId,
      supabase: sb,
      ownerId: 'owner-A',
      productivityManager: pm,
      authorityEngine,
    });
    assert.equal(skillNoToken.ok, false);
    assert.equal(skillNoToken.status, 'approval_required');
    assert.ok(skillNoToken.approvalToken);
    assert.equal(sb.tables.productivity_items.length, 1);

    const skillForged = await executeRegisteredSkill({
      skillName: 'task-manager',
      action: 'delete',
      taskId,
      approvalToken: 'fake-model-token',
      supabase: sb,
      ownerId: 'owner-A',
      productivityManager: pm,
      authorityEngine,
    });
    assert.equal(skillForged.ok, false);
    assert.equal(skillForged.status, 'approval_required');
    assert.equal(sb.tables.productivity_items.length, 1);

    // Path 2: Adapter via CapabilityInvoker (L3 enforced)
    const adapterBlocked = await invoker.invoke(
      { capabilityId: 'vic.task.delete' as CapabilityId, params: { taskId, title: 'Critical launch task' } },
      idCtx
    );
    assert.equal(adapterBlocked.success, false);
    assert.equal(adapterBlocked.state, 'approval_required');
    assert.equal(sb.tables.productivity_items.length, 1);

    // Path 3: Chat tool vic_task_delete (cannot self-approve)
    const fakeProviderDeleteTool: any = {
      getModelName: () => 'fake-llm',
      isAvailable: async () => true,
      generateResponse: async () => '',
      generateWithTools: async () => ({
        content: '',
        toolCalls: [{ id: 'tc1', name: 'vic_task_delete', args: { taskId } }],
      }),
    };
    const chatDelRes = await runToolOrchestratedChat({
      modelRouter: new ModelRouter({ primary: fakeProviderDeleteTool }),
      messages: [],
      systemPrompt: 'test',
      ownerId: 'owner-A',
      deviceId: null,
      conversationId: 'c1',
      identityContext: idCtx,
      authorityEngine,
      capabilityInvoker: invoker,
      registry,
      supabase: sb,
      productivityManager: pm,
    });
    assert.equal(chatDelRes.outcomeType, 'approval_required');
    assert.equal(sb.tables.productivity_items.length, 1);

    // Path 4: Chat tool vic_skill_execute(task-manager, delete)
    const fakeProviderSkillTool: any = {
      getModelName: () => 'fake-llm',
      isAvailable: async () => true,
      generateResponse: async () => '',
      generateWithTools: async () => ({
        content: '',
        toolCalls: [{ id: 'tc2', name: 'vic_skill_execute', args: { skillName: 'task-manager', action: 'delete', taskId } }],
      }),
    };
    const skillChatRes = await runToolOrchestratedChat({
      modelRouter: new ModelRouter({ primary: fakeProviderSkillTool }),
      messages: [],
      systemPrompt: 'test',
      ownerId: 'owner-A',
      deviceId: null,
      conversationId: 'c1',
      identityContext: idCtx,
      authorityEngine,
      capabilityInvoker: invoker,
      registry,
      supabase: sb,
      productivityManager: pm,
    });
    assert.equal(skillChatRes.outcomeType, 'approval_required');
    assert.equal(sb.tables.productivity_items.length, 1);

    // After explicit owner confirmation of the token, delete succeeds & read-back confirms 0 rows!
    const confirmed = await authorityEngine.confirmApproval(
      skillNoToken.approvalToken!,
      'owner-A',
      { taskId, title: 'Critical launch task' }
    );
    assert.equal(confirmed, true);

    const skillApproved = await executeRegisteredSkill({
      skillName: 'task-manager',
      action: 'delete',
      taskId,
      approvalToken: skillNoToken.approvalToken,
      supabase: sb,
      ownerId: 'owner-A',
      productivityManager: pm,
      authorityEngine,
    });
    assert.equal(skillApproved.ok, true);
    assert.equal(skillApproved.output?.verified, true);
    assert.equal(sb.tables.productivity_items.length, 0);
  });
});
