import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/admin';
import { CapabilityRegistry, BUILTIN_CAPABILITIES, AuthorityEngine } from '@victor/core';
import { authenticateRequest } from '@/lib/victor/gateway-core';
import type { CapabilityId, OwnerId, ExecutionId } from '@victor/shared';

export const dynamic = 'force-dynamic';

interface ReceiptPayload {
  executionId?: string;
  capabilityId?: string;
  status?: 'succeeded' | 'failed' | 'denied';
  verified?: boolean;
  verificationMethod?: string;
  summary?: string;
  output?: Record<string, unknown>;
  error?: string;
  durationMs?: number;
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { user, error: authError } = await authenticateRequest(request, supabase);

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = (await request.json().catch(() => ({}))) as ReceiptPayload;
    const { executionId, capabilityId, status, verified, verificationMethod, summary, output, error, durationMs } = body;

    if (!executionId || !capabilityId || !status) {
      return NextResponse.json(
        { error: 'executionId, capabilityId, and status are required.' },
        { status: 400 }
      );
    }

    const registry = new CapabilityRegistry(BUILTIN_CAPABILITIES);
    const cap = registry.getCapability(capabilityId);
    const dbClient = createServiceClient() ?? supabase;
    const authorityEngine = new AuthorityEngine(registry, dbClient);

    // Truth enforcement: never record a succeeded state if verification was not actually achieved
    const effectiveVerified = Boolean(verified);
    const finalState =
      status === 'succeeded' && !effectiveVerified ? 'failed' : status;
    const finalError =
      status === 'succeeded' && !effectiveVerified
        ? 'Device reported completion without passing outcome verification.'
        : error;

    const evidence = {
      verified: effectiveVerified,
      verificationLevel: effectiveVerified ? ('external_receipt' as const) : ('none' as const),
      timestamp: new Date().toISOString(),
      verifier: verificationMethod || 'android-device-executor',
      notes: summary || finalError || `State=${finalState}`,
      receipt: output ?? (summary ? { summary } : undefined),
    };

    // Update queued record if it exists, otherwise insert
    const { data: existing } = await dbClient
      .from('execution_records')
      .select('id')
      .eq('execution_id', executionId)
      .eq('owner_id', user.id)
      .maybeSingle();

    if (existing) {
      await dbClient
        .from('execution_records')
        .update({
          state: finalState,
          error: finalError ?? null,
          execution_time_ms: typeof durationMs === 'number' ? durationMs : 0,
          evidence,
        })
        .eq('execution_id', executionId)
        .eq('owner_id', user.id);
    } else {
      await authorityEngine.recordExecution(
        user.id as OwnerId,
        {
          executionId: executionId as ExecutionId,
          state: finalState,
          authorized: finalState !== 'denied',
          error: finalError,
          executionTimeMs: typeof durationMs === 'number' ? durationMs : 0,
          timestamps: { requestedAt: evidence.timestamp, completedAt: evidence.timestamp },
          evidence,
        },
        capabilityId
      );
    }

    await authorityEngine.logAudit({
      ownerId: user.id as OwnerId,
      capabilityId,
      authorityLevel: cap?.authorityLevel ?? 2,
      authorized: finalState === 'succeeded',
      reason: `Device receipt (${finalState}): ${summary || finalError || 'verified'}`,
      params: { executionId, verified: effectiveVerified },
    });

    return NextResponse.json({
      recorded: true,
      executionId,
      state: finalState,
      verified: effectiveVerified,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Failed to record execution receipt' },
      { status: 500 }
    );
  }
}
