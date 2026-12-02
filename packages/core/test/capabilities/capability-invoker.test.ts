import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  AuthorityEngine,
  CapabilityRegistry,
  BUILTIN_CAPABILITIES,
  CapabilityInvoker,
  ResultNormalizer,
} from '../../src/index';
import type {
  IdentityContext,
  OwnerId,
  DeviceId,
  SessionId,
  CapabilityDefinition,
  CapabilityId,
} from '@victor/shared';
import type { CapabilityAdapter } from '../../src/capabilities/adapter-interface';
import type { SupabaseClient } from '@supabase/supabase-js';

function createOwnerContext(ownerId: string = 'owner-1'): IdentityContext {
  return {
    ownerId: ownerId as OwnerId,
    actorType: 'owner',
    deviceId: 'device-1' as DeviceId,
    sessionId: 'session-1' as SessionId,
    scopes: ['*'],
    roles: ['owner'],
    authMethod: 'session_jwt',
    correlationId: 'corr-invoker',
    issuedAt: new Date().toISOString(),
  };
}

function createMockSupabase(ownerId: string = 'owner-1'): SupabaseClient {
  const memories = [
    {
      id: 'mem-1',
      owner_id: ownerId,
      category: 'goal',
      content: 'Replace Google Assistant with Victor Noctis',
      importance: 'high',
      provenance: 'user_stated',
      confidence: 1.0,
      source: 'user',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
  ];
  const pendingApprovals = new Map<string, any>();

  return {
    from: (table: string) => {
      if (table === 'memories') {
        return {
          select: () => ({
            eq: (_col: string, val: string) => {
              const filtered = memories.filter((m) => m.owner_id === val);
              return {
                eq: (_c2: string, v2: string) => ({
                  order: async () => ({
                    data: filtered.filter((m) => m.category === v2),
                    error: null,
                  }),
                }),
                order: () => ({
                  limit: async () => ({ data: filtered, error: null }),
                }),
                then: (resolve: (v: any) => void) => resolve({ data: filtered, error: null }),
              };
            },
          }),
        };
      }
      if (table === 'pending_approvals') {
        return {
          insert: async (row: any) => {
            pendingApprovals.set(row.token, row);
            return { error: null };
          },
          select: () => ({
            eq: (_c: string, token: string) => ({
              maybeSingle: async () => ({ data: pendingApprovals.get(token) ?? null, error: null }),
            }),
          }),
          update: (patch: any) => ({
            eq: (_c: string, token: string) => ({
              eq: async () => {
                const row = pendingApprovals.get(token);
                if (row) Object.assign(row, patch);
                return { error: null };
              },
            }),
          }),
        };
      }
      return {
        insert: async () => ({ error: null }),
      };
    },
  } as unknown as SupabaseClient;
}

describe('System 5: CapabilityInvoker Specification Suite', () => {
  it('AC-04 & AC-05 - Invocations route through System 6 and normalize verified success with real DB context', async () => {
    const registry = new CapabilityRegistry(BUILTIN_CAPABILITIES);
    const supabase = createMockSupabase('owner-1');
    const engine = new AuthorityEngine(registry, supabase);
    const invoker = new CapabilityInvoker(registry, engine);

    const context = createOwnerContext('owner-1');
    const result = await invoker.invoke(
      {
        capabilityId: 'vic.memory.read' as CapabilityId,
        params: { category: 'goal' },
      },
      context
    );

    assert.equal(result.success, true);
    assert.equal(result.state, 'succeeded');
    assert.equal(result.capabilityId, 'vic.memory.read');
    const data = result.data as { count: number; memories: any[] };
    assert.equal(data.count, 1);
    assert.equal(data.memories[0].id, 'mem-1');
  });

  it('AC-04 - Refuses fabricated success when vic.memory.read lacks DB context', async () => {
    const registry = new CapabilityRegistry(BUILTIN_CAPABILITIES);
    const engine = new AuthorityEngine(registry);
    const invoker = new CapabilityInvoker(registry, engine);

    const result = await invoker.invoke(
      {
        capabilityId: 'vic.memory.read' as CapabilityId,
        params: { category: 'goal' },
      },
      createOwnerContext('owner-1')
    );

    assert.equal(result.success, false);
    assert.equal(result.state, 'failed');
    assert(result.error?.includes('Real database session context'));
  });

  it('AC-04 - Enforces L4 Restricted policy denial with normalized outcome', async () => {
    const registry = new CapabilityRegistry(BUILTIN_CAPABILITIES);
    const engine = new AuthorityEngine(registry);
    const invoker = new CapabilityInvoker(registry, engine);

    const context = createOwnerContext();
    const result = await invoker.invoke(
      {
        capabilityId: 'vic.auth.bypass' as CapabilityId,
      },
      context
    );

    assert.equal(result.success, false);
    assert.equal(result.state, 'denied');
    assert.equal(result.errorCode, 'POLICY_DENIED');
  });

  it('AC-04 & AC-05 - Enforces L3 approval wait state and resumes with confirmed approval token', async () => {
    const registry = new CapabilityRegistry(BUILTIN_CAPABILITIES);
    // Register a concrete test executor for device-targeted capability vic.message.send
    registry.registerAdapter({
      capabilityId: 'vic.message.send' as CapabilityId,
      version: '1.0.0',
      execute: async (params) => ({
        data: { recipient: params.recipient, text: params.text, delivered: true },
        evidence: {
          verified: true,
          verificationLevel: 'external_receipt',
          receipt: { messageId: 'sms-receipt-1' },
          verifier: 'test-device-bridge',
        },
      }),
    });
    const engine = new AuthorityEngine(registry);
    const invoker = new CapabilityInvoker(registry, engine);

    const context = createOwnerContext();
    const l3Params = { recipient: '456', text: 'Important update' };

    const pendingResult = await invoker.invoke(
      {
        capabilityId: 'vic.message.send' as CapabilityId,
        params: l3Params,
      },
      context
    );

    assert.equal(pendingResult.success, false);
    assert.equal(pendingResult.state, 'approval_required');
    assert.equal(pendingResult.errorCode, 'APPROVAL_REQUIRED');

    const tokenMatch = pendingResult.error?.match(/Token:\s+([a-zA-Z0-9_-]+)/);
    assert(tokenMatch !== null);
    const approvalToken = tokenMatch![1];

    const confirmed = await engine.confirmApproval(approvalToken, context.ownerId, undefined, l3Params);
    assert.equal(confirmed, true);

    const confirmedResult = await invoker.invoke(
      {
        capabilityId: 'vic.message.send' as CapabilityId,
        params: l3Params,
        approvalToken,
      },
      context
    );

    assert.equal(confirmedResult.success, true);
    assert.equal(confirmedResult.state, 'succeeded');
  });

  it('AC-08 - Pluggable custom capability adapter added dynamically without modifying core reasoning', async () => {
    const registry = new CapabilityRegistry(BUILTIN_CAPABILITIES);
    const engine = new AuthorityEngine(registry);

    const weatherCap: CapabilityDefinition = {
      id: 'vic.custom.weather' as CapabilityId,
      name: 'Weather Forecaster',
      description: 'Fetch current weather for a city',
      version: '1.0.0',
      authorityLevel: 2,
      target: 'cloud',
      status: 'available',
      category: 'utility',
      parameters: [
        { name: 'city', type: 'string', description: 'City name', required: true },
        { name: 'units', type: 'string', description: 'Metric or imperial', required: false, default: 'metric' },
      ],
    };
    registry.register(weatherCap);

    const weatherAdapter: CapabilityAdapter<{ city: string; units: string }> = {
      capabilityId: 'vic.custom.weather' as CapabilityId,
      version: '1.0.0',
      execute: async (params) => ({
        data: {
          city: params.city,
          temp: 22,
          units: params.units,
          condition: 'Clear sky',
        },
      }),
      checkHealth: async () => ({ status: 'healthy', latencyMs: 12 }),
    };
    registry.registerAdapter(weatherAdapter);

    const invoker = new CapabilityInvoker(registry, engine);
    const context = createOwnerContext();
    const result = await invoker.invoke(
      {
        capabilityId: 'vic.custom.weather' as CapabilityId,
        params: { city: 'Neo-Tokyo' },
      },
      context
    );

    assert.equal(result.success, true);
    assert.equal(result.state, 'succeeded');
    assert.deepEqual(result.data, {
      city: 'Neo-Tokyo',
      temp: 22,
      units: 'metric',
      condition: 'Clear sky',
    });
  });

  it('AC-06 - Dispatched/queued response is never represented as completed success', () => {
    const denial = ResultNormalizer.normalizeDenial('vic.test' as CapabilityId, '1.0.0', 'denied');
    assert.equal(denial.success, false);

    const timeout = ResultNormalizer.normalizeTimeout('vic.test' as CapabilityId, '1.0.0', 5000);
    assert.equal(timeout.success, false);

    const failure = ResultNormalizer.normalizeFailure('vic.test' as CapabilityId, '1.0.0', 'fail');
    assert.equal(failure.success, false);

    const approvalReq = ResultNormalizer.normalizeApprovalRequired('vic.test' as CapabilityId, '1.0.0', 'tok-1');
    assert.equal(approvalReq.success, false);
  });

  it('AC-07 - Missing adapter returns NOT_IMPLEMENTED error code and never claims success', async () => {
    const registry = new CapabilityRegistry(BUILTIN_CAPABILITIES, []);
    const engine = new AuthorityEngine(registry);
    const invoker = new CapabilityInvoker(registry, engine);

    const context = createOwnerContext();
    const result = await invoker.invoke(
      {
        capabilityId: 'vic.memory.read' as CapabilityId,
      },
      context
    );

    assert.equal(result.success, false);
    assert.equal(result.state, 'failed');
    assert.equal(result.errorCode, 'NOT_IMPLEMENTED');
    assert(result.error?.includes('No executable adapter registered'));
  });
});
