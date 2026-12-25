import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/admin';
import {
  CapabilityRegistry,
  BUILTIN_CAPABILITIES,
  BUILTIN_ADAPTERS,
  CapabilityInvoker,
  AuthorityEngine,
} from '@victor/core';
import { authenticateRequest, enforceRouteRateLimit } from '@/lib/victor/gateway-core';
import type { CapabilityId, OwnerId, IdentityContext } from '@victor/shared';

export const dynamic = 'force-dynamic';

const DEVICE_CAPABILITIES = new Set([
  'vic.app.launch',
  'vic.call.make',
  'vic.message.send',
  'vic.message.draft',
  'vic.file.write',
  'vic.reminder.set',
  'vic.notification.send',
  'vic.device.info',
  'vic.screen.interact',
]);

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { user, error: authError } = await authenticateRequest(request, supabase);

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized: Session required to inspect capabilities.' },
        { status: 401 }
      );
    }

    const registry = new CapabilityRegistry(BUILTIN_CAPABILITIES);
    for (const adapter of BUILTIN_ADAPTERS) {
      registry.registerAdapter(adapter);
    }
    const capabilities = registry.discover();
    const registryHealth = await registry.checkAllHealth();
    const nowIso = new Date().toISOString();

    const { data: pendingRows } = await supabase
      .from('pending_approvals')
      .select('id, token, capability_id, params, expires_at, created_at')
      .eq('owner_id', user.id)
      .is('confirmed_at', null)
      .is('denied_at', null)
      .is('consumed_at', null)
      .gt('expires_at', nowIso)
      .order('created_at', { ascending: false });

    const pendingApprovals = (pendingRows || []).map((row) => ({
      id: row.id,
      token: row.token,
      capability_id: row.capability_id,
      action_name: registry.getCapability(row.capability_id)?.name ?? row.capability_id,
      params: row.params ?? {},
      expires_at: row.expires_at,
      created_at: row.created_at,
    }));

    const { data: executionRecords } = await supabase
      .from('execution_records')
      .select('id, execution_id, capability_id, state, authorized, error, error_code, execution_time_ms, evidence, created_at')
      .eq('owner_id', user.id)
      .order('created_at', { ascending: false })
      .limit(25);

    const { data: auditLog } = await supabase
      .from('audit_log')
      .select('id, capability_id, authority_level, authorized, reason, device_id, created_at')
      .eq('owner_id', user.id)
      .order('created_at', { ascending: false })
      .limit(25);

    const recentExecutions = (executionRecords && executionRecords.length > 0
      ? executionRecords.map((rec) => ({
          id: rec.execution_id || rec.id,
          capability_id: rec.capability_id,
          event_type: `${rec.capability_id} (${rec.state})`,
          state: rec.state,
          authorized: rec.authorized,
          error: rec.error,
          execution_time_ms: rec.execution_time_ms,
          details: rec.error || JSON.stringify(rec.evidence ?? {}),
          created_at: rec.created_at,
        }))
      : (auditLog || []).map((a) => ({
          id: a.id,
          capability_id: a.capability_id,
          event_type: `${a.capability_id} [L${a.authority_level}]`,
          state: a.authorized ? 'authorized' : 'denied',
          authorized: a.authorized,
          details: a.reason || '',
          created_at: a.created_at,
        })));

    return NextResponse.json({
      capabilities,
      registryHealth,
      count: capabilities.length,
      pendingApprovals,
      executionRecords: executionRecords || [],
      auditLog: auditLog || [],
      recentExecutions,
      authorityLevels: {
        L0: 'Observe (Auto-allowed read-only)',
        L1: 'Prepare (Staging & drafting only)',
        L2: 'Execute (Permitted low-risk actions)',
        L3: 'Approval Required (External / sensitive)',
        L4: 'Restricted (Prohibited)',
      },
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { user, error: authError } = await authenticateRequest(request, supabase);

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const rateLimited = enforceRouteRateLimit(request, {
      userId: user.id,
      routeKey: 'victor:tools',
      maxRequests: 30,
      windowMs: 60_000,
    });
    if (rateLimited) return rateLimited;

    const body = await request.json().catch(() => ({}));
    const { capabilityId, params, approvalToken, token, decision, action, executionId } = body;

    const registry = new CapabilityRegistry(BUILTIN_CAPABILITIES);
    for (const adapter of BUILTIN_ADAPTERS) {
      registry.registerAdapter(adapter);
    }
    const vteClient = createServiceClient() ?? supabase;
    const authorityEngine = new AuthorityEngine(registry, vteClient);
    const invoker = new CapabilityInvoker(registry, authorityEngine);

    const identityContext: IdentityContext = {
      ownerId: user.id as OwnerId,
      actorType: 'owner',
      scopes: ['*'],
      roles: ['owner'],
      authMethod: 'session_jwt',
      correlationId: `corr-${Date.now()}`,
      issuedAt: new Date().toISOString(),
    };

    // 0. Handle M4.12 execution recovery / retry from execution_records
    if (action === 'retry_execution' && typeof executionId === 'string' && executionId.trim()) {
      const { data: prevRecord } = await supabase
        .from('execution_records')
        .select('execution_id, capability_id, state')
        .eq('execution_id', executionId.trim())
        .eq('owner_id', user.id)
        .maybeSingle();

      if (!prevRecord) {
        return NextResponse.json({ error: 'Execution record not found for retry.' }, { status: 404 });
      }
      if (prevRecord.state === 'succeeded') {
        return NextResponse.json(
          { error: 'Execution already succeeded; retry unnecessary.' },
          { status: 400 }
        );
      }

      const retryRes = await invoker.invoke(
        {
          capabilityId: prevRecord.capability_id as CapabilityId,
          params: params || {},
          approvalToken,
        },
        identityContext
      );

      return NextResponse.json({
        status: retryRes.success ? 'completed' : retryRes.state,
        capabilityId: prevRecord.capability_id,
        retriedFromExecutionId: executionId.trim(),
        result: retryRes,
      });
    }

    // 1. Handle explicit approval decision from Dashboard or Android control centre
    if (token && (decision === 'approve' || decision === 'deny')) {
      const { data: pending } = await supabase
        .from('pending_approvals')
        .select('*')
        .eq('token', token)
        .eq('owner_id', user.id)
        .maybeSingle();

      if (!pending) {
        return NextResponse.json({ error: 'Approval request not found.' }, { status: 404 });
      }

      if (decision === 'deny') {
        const denied = await authorityEngine.denyApproval(token, user.id);
        return NextResponse.json({
          status: denied ? 'denied' : 'failed',
          capabilityId: pending.capability_id,
          message: denied ? 'Operation cancelled by owner.' : 'Approval could not be denied.',
        });
      }

      const confirmed = await authorityEngine.confirmApproval(token, user.id, pending.params);
      if (!confirmed) {
        return NextResponse.json(
          { status: 'failed', error: 'Approval expired, already resolved, or invalid.' },
          { status: 400 }
        );
      }

      if (DEVICE_CAPABILITIES.has(pending.capability_id)) {
        const consumed = await authorityEngine.getApprovalManager().consumeApproval(
          token,
          user.id as OwnerId,
          pending.params
        );
        if (!consumed.success) {
          return NextResponse.json(
            { status: 'failed', error: consumed.reason || 'Approval token already consumed.' },
            { status: 409 }
          );
        }
        return NextResponse.json({
          status: 'dispatched',
          capabilityId: pending.capability_id,
          params: pending.params ?? {},
          message: 'Approved. Execute on target Android device to verify completion.',
        });
      }

      const execRes = await invoker.invoke(
        {
          capabilityId: pending.capability_id as CapabilityId,
          params: pending.params ?? {},
          approvalToken: token,
        },
        identityContext
      );
      return NextResponse.json({
        status: execRes.success ? 'completed' : 'failed',
        capabilityId: pending.capability_id,
        result: execRes,
      });
    }

    // 2. Direct capability invocation request
    if (!capabilityId) {
      return NextResponse.json({ error: 'capabilityId is required' }, { status: 400 });
    }

    if (DEVICE_CAPABILITIES.has(capabilityId) && !approvalToken) {
      const evalRes = await authorityEngine.evaluateOperation({
        capabilityId,
        params: params || {},
        ownerId: user.id,
        identityContext,
      });

      if (!evalRes.authorized && evalRes.requiresApproval) {
        return NextResponse.json({
          status: 'approval_required',
          approvalToken: evalRes.approvalToken,
          message: 'Action requires explicit owner approval before execution.',
        });
      }
      if (!evalRes.authorized) {
        return NextResponse.json(
          { status: 'denied', error: evalRes.reason || 'Operation restricted by VTE policy.' },
          { status: 403 }
        );
      }

      return NextResponse.json({
        status: 'dispatched',
        level: evalRes.level,
        capabilityId,
        message: 'Authorized for Android device execution; awaiting device receipt.',
      });
    }

    const result = await invoker.invoke(
      {
        capabilityId: capabilityId as CapabilityId,
        params: params || {},
        approvalToken,
      },
      identityContext
    );

    if (result.state === 'approval_required') {
      const tokenMatch = /Token:\s*([^)]+)\)/i.exec(result.error ?? '');
      return NextResponse.json({
        status: 'approval_required',
        approvalToken: tokenMatch?.[1],
        message: 'Action requires explicit owner approval before execution.',
      });
    }

    if (result.state === 'denied') {
      return NextResponse.json(
        { status: 'denied', error: result.error || 'Operation restricted by VTE policy.' },
        { status: 403 }
      );
    }

    return NextResponse.json({
      status: result.success ? 'completed' : 'failed',
      capabilityId,
      result,
      executedAt: new Date().toISOString(),
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Execution failed' }, { status: 500 });
  }
}
