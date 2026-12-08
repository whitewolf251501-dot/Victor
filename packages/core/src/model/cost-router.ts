export type ModelCostTier = 'fast_economy' | 'balanced' | 'reasoning_multimodal';

export interface RoutingRecommendation {
  tier: ModelCostTier;
  reason: string;
  estimatedInputTokens: number;
}

/**
 * M6.7 — Model Routing & Cost Optimization
 * Classifies prompt complexity & multimodal needs to select cost-optimal model tiers.
 */
export function selectOptimalModelTier(params: {
  query: string;
  hasImageAttachment?: boolean;
  contextChars?: number;
}): RoutingRecommendation {
  const query = params.query.trim();
  const totalChars = query.length + (params.contextChars ?? 0);
  const estimatedInputTokens = Math.ceil(totalChars / 4);

  if (params.hasImageAttachment) {
    return {
      tier: 'reasoning_multimodal',
      reason: 'Screen/image attachment requires multimodal vision model.',
      estimatedInputTokens,
    };
  }

  const isComplexReasoning =
    query.length > 500 ||
    /\b(?:architect|refactor|analyze|compare|multi-step|tradeoff|debug|audit)\b/i.test(query);

  if (isComplexReasoning || estimatedInputTokens > 2500) {
    return {
      tier: 'balanced',
      reason: 'Complex analytical prompt or large RAG context routed to balanced tier.',
      estimatedInputTokens,
    };
  }

  return {
    tier: 'fast_economy',
    reason: 'Short conversational directive routed to fast low-latency tier.',
    estimatedInputTokens,
  };
}
