import { NextResponse, type NextRequest } from 'next/server';
import { randomUUID } from 'node:crypto';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/admin';
import { authenticateRequest, enforceRouteRateLimit } from '@/lib/victor/gateway-core';
import {
  AuthorityEngine,
  BUILTIN_ADAPTERS,
  BUILTIN_CAPABILITIES,
  CapabilityRegistry,
  PlanGraph,
  WorkflowOrchestrator,
} from '@victor/core';
import type {
  CapabilityId,
  IdempotencyKey,
  IdentityContext,
  OwnerId,
  PlanId,
  PlanProgressEvent,
  PlanStep,
  StepId,
  TaskId,
  TaskPlan,
} from '@victor/shared';

export const dynamic = 'force-dynamic';

interface WorkflowStepInput {
  id?: string;
  name: string;
  capabilityId: string;
  params?: Record<string, unknown>;
  dependencies?: string[];
  approvalId?: string;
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
      routeKey: 'victor:workflows:execute',
      maxRequests: 15,
      windowMs: 60_000,
    });
    if (rateLimited) return rateLimited;

    const body = (await request.json().catch(() => ({}))) as {
      goal?: string;
      steps?: WorkflowStepInput[];
    };

    const goal = body.goal?.trim();
    if (!goal || !Array.isArray(body.steps) || body.steps.length === 0) {
      return NextResponse.json(
        { error: 'Workflow requires non-empty goal and steps array.' },
        { status: 400 }
      );
    }

    const registry = new CapabilityRegistry(BUILTIN_CAPABILITIES);
    for (const adapter of BUILTIN_ADAPTERS) {
      registry.registerAdapter(adapter);
    }

    const vteClient = createServiceClient() ?? supabase;
    const authorityEngine = new AuthorityEngine(registry, vteClient);

    const planId = randomUUID() as PlanId;
    const taskId = randomUUID() as TaskId;
    const nowIso = new Date().toISOString();

    const planSteps: PlanStep[] = body.steps.map((s, idx) => {
      const cap = registry.getCapability(s.capabilityId);
      if (!cap) {
        throw new Error(`Unknown capabilityId '${s.capabilityId}' in step ${idx + 1}.`);
      }
      const stepId = (s.id?.trim() || `step-${idx + 1}`) as StepId;
      return {
        id: stepId,
        planId,
        taskId,
        name: s.name?.trim() || cap.name,
        capabilityId: cap.id,
        authorityLevel: cap.authorityLevel,
        params: s.params ?? {},
        dependencies: (s.dependencies ?? []).map((d) => d as StepId),
        state: 'pending',
        idempotencyKey: `${planId}:${stepId}` as IdempotencyKey,
        retryCount: 0,
        maxRetries: 1,
        approvalId: s.approvalId,
      };
    });

    // Validate DAG structure upfront before any execution
    new PlanGraph(planSteps);

    const plan: TaskPlan = {
      id: planId,
      taskId,
      ownerId: user.id as OwnerId,
      goal,
      state: 'validated',
      steps: planSteps,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const events: PlanProgressEvent[] = [];
    const orchestrator = new WorkflowOrchestrator(authorityEngine, async (step, ctx) => {
      const adapter = registry.getAdapter(step.capabilityId as CapabilityId);
      if (!adapter) {
        throw new Error(`No executable server adapter registered for '${step.capabilityId}'.`);
      }
      const out = await adapter.execute(step.params, {
        supabase,
        ownerId: ctx.ownerId,
        timeoutMs: step.timeoutMs,
      });
      return {
        data: out.data,
        evidence: out.evidence,
      };
    });
    orchestrator.onEvent((evt) => {
      events.push(evt);
    });

    const identityContext: IdentityContext = {
      ownerId: user.id as OwnerId,
      actorType: 'owner',
      scopes: ['*'],
      roles: ['owner'],
      authMethod: 'session_jwt',
      correlationId: `wf-${Date.now()}`,
      issuedAt: nowIso,
    };

    const resultPlan = await orchestrator.executePlan(plan, identityContext);

    // Best-effort record in tasks & plans tables for audit trail
    const { data: taskRow } = await supabase
      .from('tasks')
      .insert({
        owner_id: user.id,
        description: goal,
        state: resultPlan.state === 'completed' ? 'completed' : resultPlan.state === 'paused' ? 'awaiting_approval' : 'failed',
      })
      .select('id')
      .maybeSingle();

    if (taskRow?.id) {
      await supabase.from('plans').insert({
        task_id: taskRow.id,
        owner_id: user.id,
        goal,
        state: resultPlan.state,
        error: resultPlan.error ?? null,
        completed_at: resultPlan.completedAt ?? null,
      });
    }

    return NextResponse.json({
      plan: resultPlan,
      events,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Workflow execution failed';
    const status = message.includes('cookies') || message.includes('request scope') ? 500 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
