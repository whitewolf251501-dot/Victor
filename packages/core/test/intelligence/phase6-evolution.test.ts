import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEVICE_FORM_FACTOR_PROFILES,
  type AgentProfileSchema,
  type IdentityContext,
  type OwnerId,
  type ProductivityItemContract,
} from '@victor/shared';
import {
  AgentOrchestrator,
  DeterministicProvider,
  ModelRouter,
  ProactiveAssistantEngine,
  ResponseSelfEvaluator,
  evaluateCronIntervalDue,
  selectOptimalModelTier,
} from '../../src/index';

describe('Phase 6: Multi-Agent Orchestration, Proactive Engine, Self-Eval, Cost Routing & Device Profiles', () => {
  it('M6.1 & M6.2 AgentOrchestrator runs sequential specialized agents preserving owner context', async () => {
    const router = new ModelRouter({
      primary: new DeterministicProvider({
        modelName: 'test-orch-model',
        defaultResponse: 'Synthesized step output.',
      }),
    });
    const orchestrator = new AgentOrchestrator(router);
    const identity: IdentityContext = {
      ownerId: 'owner-1' as OwnerId,
      actorType: 'owner',
      scopes: ['*'],
      roles: ['owner'],
      authMethod: 'session_jwt',
      correlationId: 'corr-orch',
      issuedAt: new Date().toISOString(),
    };

    const scout: AgentProfileSchema = {
      id: 'scout',
      name: 'Research Scout',
      role: 'Gatherer',
      systemInstructions: 'Collect verified facts.',
      modelPreference: 'auto',
      allowedCapabilities: ['vic.web.search'],
      enabled: true,
    };
    const planner: AgentProfileSchema = {
      id: 'planner',
      name: 'Tactical Planner',
      role: 'Planner',
      systemInstructions: 'Create action checklist.',
      modelPreference: 'auto',
      allowedCapabilities: ['vic.task.plan'],
      enabled: true,
    };

    const results = await orchestrator.runSequentialPipeline(
      [
        { agent: scout, instruction: 'Analyze Phase 6 readiness' },
        { agent: planner, instruction: 'Draft execution plan' },
      ],
      identity
    );

    assert.equal(results.length, 2);
    assert.equal(results[0].agentId, 'scout');
    assert.equal(results[1].agentId, 'planner');
    assert.equal(results[1].modelUsed, 'test-orch-model');
  });

  it('M6.3, M6.4 & M6.12 ProactiveAssistantEngine & cron cadence detect overdue alerts and routine nudges', () => {
    const now = new Date('2026-12-08T12:00:00.000Z');
    assert.equal(
      evaluateCronIntervalDue({ intervalMinutes: 60, lastRunAt: '2026-12-08T10:00:00.000Z', now }),
      true
    );
    assert.equal(
      evaluateCronIntervalDue({ intervalMinutes: 60, lastRunAt: '2026-12-08T11:30:00.000Z', now }),
      false
    );

    const items: ProductivityItemContract[] = [
      {
        id: 'rem-late',
        ownerId: 'owner-1',
        kind: 'reminder',
        title: 'Submit audit log',
        state: 'planned',
        priority: 'high',
        dueAt: '2026-12-08T10:00:00.000Z',
        recurrence: 'none',
        streakCount: 0,
        createdAt: '2026-12-08T08:00:00.000Z',
        updatedAt: '2026-12-08T08:00:00.000Z',
      },
      {
        id: 'rt-1',
        ownerId: 'owner-1',
        kind: 'routine',
        title: 'Evening debrief',
        state: 'planned',
        priority: 'medium',
        dueAt: '2026-12-08T14:00:00.000Z',
        recurrence: 'daily',
        streakCount: 4,
        createdAt: '2026-12-01T08:00:00.000Z',
        updatedAt: '2026-12-08T08:00:00.000Z',
      },
    ];

    const suggestions = ProactiveAssistantEngine.generateSuggestions(items, now);
    assert.ok(suggestions.some((s) => s.kind === 'overdue_alert'));
    assert.ok(suggestions.some((s) => s.kind === 'routine_nudge'));
  });

  it('M6.6 ResponseSelfEvaluator flags unverified external execution claims', () => {
    const ungrounded = ResponseSelfEvaluator.evaluate({
      responseText: 'I have sent the email to your team and deployed to production.',
      verifiedCapabilitiesExecuted: [],
    });
    assert.equal(ungrounded.passed, false);
    assert.ok(ungrounded.groundedScore < 1.0);

    const verified = ResponseSelfEvaluator.evaluate({
      responseText: 'I have sent the email via Resend.',
      verifiedCapabilitiesExecuted: ['vic.email.send'],
    });
    assert.equal(verified.passed, true);
    assert.equal(verified.groundedScore, 1.0);
  });

  it('M6.7 & M6.9-M6.11 selectOptimalModelTier & multi-form-factor contracts behave accurately', () => {
    assert.equal(selectOptimalModelTier({ query: 'Hi Victor' }).tier, 'fast_economy');
    assert.equal(
      selectOptimalModelTier({ query: 'Please architect and audit our multi-step retry strategy' }).tier,
      'balanced'
    );
    assert.equal(
      selectOptimalModelTier({ query: 'Check screen', hasImageAttachment: true }).tier,
      'reasoning_multimodal'
    );

    assert.equal(DEVICE_FORM_FACTOR_PROFILES.desktop_cockpit.implementationStatus, 'implemented');
    assert.equal(DEVICE_FORM_FACTOR_PROFILES.tv_10ft.implementationStatus, 'contract_only');
    assert.equal(DEVICE_FORM_FACTOR_PROFILES.wear_round.implementationStatus, 'contract_only');
    assert.equal(DEVICE_FORM_FACTOR_PROFILES.ar_hud.implementationStatus, 'contract_only');
  });
});
