import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { CapabilityRegistry, BUILTIN_CAPABILITIES, AuthorityEngine } from '@victor/core';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized: Session required to inspect capabilities.' },
        { status: 401 }
      );
    }

    const registry = new CapabilityRegistry(BUILTIN_CAPABILITIES);
    const capabilities = registry.discover();

    // Fetch pending approvals for this owner
    const { data: pendingApprovals } = await supabase
      .from('pending_approvals')
      .select('id, token, capability_id, action_name, params, expires_at, created_at')
      .eq('owner_id', user.id)
      .eq('status', 'pending')
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false });

    // Fetch recent audit execution logs
    const { data: auditLog } = await supabase
      .from('audit_log')
      .select('id, event_type, details, created_at')
      .eq('owner_id', user.id)
      .order('created_at', { ascending: false })
      .limit(20);

    return NextResponse.json({
      capabilities,
      count: capabilities.length,
      pendingApprovals: pendingApprovals || [],
      recentExecutions: auditLog || [],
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
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const { capabilityId, params, approvalToken } = body;

    if (!capabilityId) {
      return NextResponse.json({ error: 'capabilityId is required' }, { status: 400 });
    }

    const registry = new CapabilityRegistry(BUILTIN_CAPABILITIES);
    const authorityEngine = new AuthorityEngine(registry, supabase);

    const authResult = await authorityEngine.evaluateOperation({
      capabilityId,
      params: params || {},
      ownerId: user.id,
      identityContext: {
        ownerId: user.id as any,
        actorType: 'owner',
        scopes: ['*'],
        roles: ['owner'],
        authMethod: 'token',
        correlationId: `corr-${Date.now()}`,
        issuedAt: new Date().toISOString(),
      },
    });

    if (!authResult.authorized && authResult.requiresApproval) {
      return NextResponse.json({
        status: 'approval_required',
        approvalToken: authResult.approvalToken,
        message: 'Action requires explicit approval before execution.',
      });
    }

    if (!authResult.authorized) {
      return NextResponse.json({
        status: 'denied',
        error: authResult.reason || 'Operation restricted by VTE policy.',
      }, { status: 403 });
    }

    return NextResponse.json({
      status: 'authorized',
      level: authResult.level,
      capabilityId,
      executedAt: new Date().toISOString(),
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Execution failed' }, { status: 500 });
  }
}
