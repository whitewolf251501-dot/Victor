import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CapabilityRegistry,
  BUILTIN_CAPABILITIES,
  BUILTIN_ADAPTERS,
  CapabilityInvoker,
  AuthorityEngine,
} from '../../src/index';
import type { IdentityContext, OwnerId } from '@victor/shared';

function createStatefulMockSupabase() {
  const rows: Record<string, any[]> = {
    memories: [],
    conversations: [],
    devices: [{ id: 'dev-1', owner_id: 'owner-m5', name: 'Redmi Note 12 Pro+ 5G', status: 'online', type: 'android', last_seen: new Date().toISOString() }],
    pending_approvals: [],
    audit_log: [],
    execution_records: [],
  };

  return {
    rows,
    from(table: string) {
      const state: { filters: Array<(r: any) => boolean>; pendingUpdate?: any } = { filters: [] };
      const applyFilters = () => rows[table].filter((r) => state.filters.every((fn) => fn(r)));

      const chain: any = {
        select: () => chain,
        insert(payload: any) {
          const item = Array.isArray(payload) ? payload : [payload];
          const inserted = item.map((x, idx) => ({ id: x.id ?? `${table}-${rows[table].length + idx + 1}`, created_at: new Date().toISOString(), ...x }));
          rows[table].push(...inserted);
          return {
            select: () => ({
              single: async () => ({ data: inserted[0], error: null }),
            }),
            then: (res: any) => Promise.resolve({ data: inserted, error: null }).then(res),
          };
        },
        update(patch: any) {
          state.pendingUpdate = patch;
          return chain;
        },
        delete() {
          const delChain: any = {
            eq(col: string, val: any) {
              state.filters.push((r) => r[col] === val);
              return delChain;
            },
            then(res: any) {
              const deleted = applyFilters();
              rows[table] = rows[table].filter((r) => !deleted.includes(r));
              return Promise.resolve({ data: deleted, error: null }).then(res);
            },
          };
          return delChain;
        },
        eq(col: string, val: any) {
          state.filters.push((r) => r[col] === val);
          return chain;
        },
        is(col: string, val: any) {
          state.filters.push((r) => (r[col] ?? null) === val);
          return chain;
        },
        gt(col: string, val: any) {
          state.filters.push((r) => r[col] > val);
          return chain;
        },
        ilike(col: string, pattern: string) {
          const clean = pattern.replace(/%/g, '').toLowerCase();
          state.filters.push((r) => String(r[col] ?? '').toLowerCase().includes(clean));
          return chain;
        },
        order() {
          return chain;
        },
        limit(n: number) {
          const data = applyFilters().slice(0, n);
          return Promise.resolve({ data, error: null });
        },
        maybeSingle: async () => {
          const matched = applyFilters();
          if (state.pendingUpdate) {
            for (const r of matched) Object.assign(r, state.pendingUpdate);
            state.pendingUpdate = undefined;
          }
          return { data: matched[0] ?? null, error: null };
        },
        single: async () => {
          const matched = applyFilters();
          if (state.pendingUpdate) {
            for (const r of matched) Object.assign(r, state.pendingUpdate);
            state.pendingUpdate = undefined;
          }
          return { data: matched[0] ?? null, error: null };
        },
        then(resolve: any) {
          const matched = applyFilters();
          if (state.pendingUpdate) {
            for (const r of matched) Object.assign(r, state.pendingUpdate);
            state.pendingUpdate = undefined;
          }
          return Promise.resolve({ data: matched, error: null }).then(resolve);
        },
      };
      return chain;
    },
  };
}

const ownerCtx: IdentityContext = {
  ownerId: 'owner-m5' as OwnerId,
  actorType: 'owner',
  scopes: ['*'],
  roles: ['owner'],
  authMethod: 'session_jwt',
  correlationId: 'm5-test',
  issuedAt: new Date().toISOString(),
};

describe('Mission 5: Real Builtin Adapters & VTE Supabase Approval Lifecycle', () => {
  it('persists and queries real memories without fabricated success', async () => {
    const db = createStatefulMockSupabase();
    const registry = new CapabilityRegistry(BUILTIN_CAPABILITIES);
    BUILTIN_ADAPTERS.forEach((a) => registry.registerAdapter(a));
    const engine = new AuthorityEngine(registry, db as any);
    const invoker = new CapabilityInvoker(registry, engine);

    const writeRes = await invoker.invoke(
      { capabilityId: 'vic.memory.write', params: { content: 'Prefer dark wolf HUD', category: 'preference', importance: 'high' } },
      ownerCtx
    );
    assert.equal(writeRes.success, true);
    assert.equal(db.rows.memories.length, 1);

    const readRes = await invoker.invoke<any>(
      { capabilityId: 'vic.memory.read', params: { query: 'wolf HUD' } },
      ownerCtx
    );
    assert.equal(readRes.success, true);
    assert.equal(readRes.data.memories.length, 1);
    assert.equal(readRes.data.memories[0].content, 'Prefer dark wolf HUD');
  });

  it('requires L3 approval and consumes single-use token across stateless engine instances', async () => {
    const db = createStatefulMockSupabase();
    db.rows.memories.push({ id: 'mem-to-del', owner_id: 'owner-m5', content: 'Temporary note', category: 'fact', importance: 'low' });

    const l3CapAdapter = {
      capabilityId: 'vic.file.write' as any,
      version: '1.0.0',
      async execute(params: Record<string, unknown>) {
        return {
          data: { written: true, file: params.file },
          evidence: {
            verified: true,
            verificationLevel: 'external_receipt' as const,
            verifier: 'test-fs',
            receipt: { file: params.file },
          },
        };
      },
    };

    // Engine instance 1 (HTTP request 1: evaluates operation -> creates pending approval in DB)
    const registry1 = new CapabilityRegistry(BUILTIN_CAPABILITIES);
    BUILTIN_ADAPTERS.forEach((a) => registry1.registerAdapter(a));
    registry1.registerAdapter(l3CapAdapter);
    const engine1 = new AuthorityEngine(registry1, db as any);
    const invoker1 = new CapabilityInvoker(registry1, engine1);

    const staged = await invoker1.invoke(
      { capabilityId: 'vic.file.write', params: { file: 'briefing.txt', content: 'hello' } },
      ownerCtx
    );
    assert.equal(staged.state, 'approval_required');
    const tokenMatch = /Token:\s*([^)]+)\)/i.exec(staged.error ?? '');
    const approvalToken = tokenMatch?.[1];
    assert.ok(approvalToken);
    assert.equal(db.rows.pending_approvals.length, 1);

    // Engine instance 2 (HTTP request 2: confirms approval then executes & consumes token)
    const registry2 = new CapabilityRegistry(BUILTIN_CAPABILITIES);
    BUILTIN_ADAPTERS.forEach((a) => registry2.registerAdapter(a));
    registry2.registerAdapter(l3CapAdapter);
    const engine2 = new AuthorityEngine(registry2, db as any);
    const invoker2 = new CapabilityInvoker(registry2, engine2);

    const confirmed = await engine2.confirmApproval(approvalToken!, ownerCtx.ownerId, {
      file: 'briefing.txt',
      content: 'hello',
    });
    assert.equal(confirmed, true);

    const executed = await invoker2.invoke(
      {
        capabilityId: 'vic.file.write',
        params: { file: 'briefing.txt', content: 'hello' },
        approvalToken,
      },
      ownerCtx
    );
    assert.equal(executed.success, true);
    assert.ok(db.rows.pending_approvals[0].consumed_at);

    // Also verify real vic.memory.delete enforces L3 approval before deleting from DB
    const memDelStaged = await invoker2.invoke(
      { capabilityId: 'vic.memory.delete', params: { id: 'mem-to-del' } },
      ownerCtx
    );
    assert.equal(memDelStaged.success, false);
    assert.equal(memDelStaged.state, 'approval_required');
    assert.equal(db.rows.memories.length, 1);

    const memDelTokenMatch = /Token:\s*([^)]+)\)/i.exec(memDelStaged.error ?? '');
    const memDelToken = memDelTokenMatch?.[1];
    assert.ok(memDelToken);

    const memDelConfirmed = await engine2.confirmApproval(memDelToken!, ownerCtx.ownerId, { id: 'mem-to-del' });
    assert.equal(memDelConfirmed, true);

    const memDel = await invoker2.invoke(
      { capabilityId: 'vic.memory.delete', params: { id: 'mem-to-del' }, approvalToken: memDelToken },
      ownerCtx
    );
    assert.equal(memDel.success, true);
    assert.equal(db.rows.memories.length, 0);

    // Replay of the same L3 approval token must be rejected
    const replay = await invoker2.invoke(
      {
        capabilityId: 'vic.file.write',
        params: { file: 'briefing.txt', content: 'hello' },
        approvalToken,
      },
      ownerCtx
    );
    assert.equal(replay.success, false);
    assert.equal(replay.state, 'denied');
  });

  it('prevents concurrent race consumption of the same L3 approval token in Supabase', async () => {
    const db = createStatefulMockSupabase();
    const registry = new CapabilityRegistry(BUILTIN_CAPABILITIES);
    const engine = new AuthorityEngine(registry, db as any);
    const manager = engine.getApprovalManager();

    const binding = await manager.createApproval({
      ownerId: ownerCtx.ownerId,
      capabilityId: 'vic.file.write' as any,
      params: { file: 'race.txt', content: 'data' },
      authorityLevel: 3,
      riskClassification: 'consequential',
    });

    // Simulate two concurrent stateless instances attempting to consume the same token
    const managerA = new AuthorityEngine(registry, db as any).getApprovalManager();
    const managerB = new AuthorityEngine(registry, db as any).getApprovalManager();

    const [resA, resB] = await Promise.all([
      managerA.consumeApproval(binding.token, ownerCtx.ownerId, { file: 'race.txt', content: 'data' }),
      managerB.consumeApproval(binding.token, ownerCtx.ownerId, { file: 'race.txt', content: 'data' }),
    ]);

    const successes = [resA.success, resB.success].filter(Boolean).length;
    assert.equal(successes, 1, 'Exactly one concurrent consumer must succeed');
  });

  it('denies L4 vic.system.wipe_audit_log unconditionally', async () => {
    const db = createStatefulMockSupabase();
    const registry = new CapabilityRegistry(BUILTIN_CAPABILITIES);
    const engine = new AuthorityEngine(registry, db as any);
    const invoker = new CapabilityInvoker(registry, engine);

    const res = await invoker.invoke({ capabilityId: 'vic.system.wipe_audit_log', params: {} }, ownerCtx);
    assert.equal(res.success, false);
    assert.equal(res.state, 'denied');
  });
});
