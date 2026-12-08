import type { AgentProfileSchema, IdentityContext, Message } from '@victor/shared';
import type { ModelRouter } from '../model/model-router';

export interface AgentTaskInput {
  agent: AgentProfileSchema;
  instruction: string;
  contextMessages?: Message[];
}

export interface AgentTaskResult {
  agentId: string;
  agentName: string;
  output: string;
  modelUsed: string;
  latencyMs: number;
}

/**
 * M6.1 & M6.2 — Multi-Agent Orchestrator
 * Executes specialized agent roles sequentially through ModelRouter while preserving
 * strict owner-level authority boundaries (no agent may self-escalate L0-L4).
 */
export class AgentOrchestrator {
  constructor(private readonly modelRouter: ModelRouter) {}

  public async runAgentTask(
    input: AgentTaskInput,
    identity: IdentityContext
  ): Promise<AgentTaskResult> {
    if (!input.agent.enabled) {
      throw new Error(`Agent '${input.agent.name}' is disabled.`);
    }
    if (!identity.ownerId) {
      throw new Error('Valid owner identity context is required for agent execution.');
    }

    const systemPrompt = [
      `You are specialized sub-agent "${input.agent.name}" (${input.agent.role}).`,
      input.agent.systemInstructions,
      `Allowed capabilities: ${input.agent.allowedCapabilities.join(', ') || 'none (read-only analysis)'}.`,
      'Strict rule: Never claim unverified external execution or bypass VTE L0-L4 approval gates.',
    ].join('\n');

    const msg: Message = {
      id: `agent-msg-${Date.now()}` as Message['id'],
      conversationId: 'agent-pipeline' as Message['conversationId'],
      deviceId: (identity.deviceId ?? 'orchestrator') as Message['deviceId'],
      role: 'user',
      content: input.instruction,
      createdAt: new Date().toISOString(),
    };

    const messages = [...(input.contextMessages ?? []), msg];
    const routed = await this.modelRouter.generateResponse(messages, systemPrompt);

    return {
      agentId: input.agent.id,
      agentName: input.agent.name,
      output: routed.content,
      modelUsed: routed.metrics.model,
      latencyMs: routed.metrics.latencyMs,
    };
  }

  public async runSequentialPipeline(
    tasks: AgentTaskInput[],
    identity: IdentityContext
  ): Promise<AgentTaskResult[]> {
    const results: AgentTaskResult[] = [];
    let priorSummary = '';

    for (const task of tasks) {
      const enrichedInstruction = priorSummary
        ? `${task.instruction}\n\nPrevious Agent Output:\n${priorSummary}`
        : task.instruction;
      const res = await this.runAgentTask(
        { ...task, instruction: enrichedInstruction },
        identity
      );
      results.push(res);
      priorSummary = res.output;
    }

    return results;
  }
}
