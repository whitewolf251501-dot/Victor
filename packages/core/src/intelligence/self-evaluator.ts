export interface SelfEvaluationResult {
  passed: boolean;
  groundedScore: number;
  warnings: string[];
}

const UNVERIFIED_CLAIM_PATTERNS = [
  /\bi have (?:sent|emailed|called|deleted|wiped|deployed|rebooted)\b/i,
  /\bsuccessfully (?:sent|emailed|called|deleted|deployed)\b/i,
];

/**
 * M6.6 — Response Self-Evaluation Guard
 * Checks model responses against Victor's "No Unverified Claims" invariant and grounding quality.
 */
export class ResponseSelfEvaluator {
  public static evaluate(params: {
    responseText: string;
    verifiedCapabilitiesExecuted?: string[];
    expectedCitationsCount?: number;
  }): SelfEvaluationResult {
    const text = params.responseText.trim();
    const warnings: string[] = [];
    let score = 1.0;

    if (!text) {
      return {
        passed: false,
        groundedScore: 0,
        warnings: ['Empty response generated.'],
      };
    }

    const executed = new Set(params.verifiedCapabilitiesExecuted ?? []);
    const claimedExternalAction = UNVERIFIED_CLAIM_PATTERNS.some((p) => p.test(text));
    if (claimedExternalAction && executed.size === 0) {
      warnings.push(
        'Response appears to claim a completed external action without a verified capability execution receipt.'
      );
      score -= 0.5;
    }

    if ((params.expectedCitationsCount ?? 0) > 0 && text.length < 20) {
      warnings.push('Response may be overly terse relative to retrieved knowledge context.');
      score -= 0.15;
    }

    return {
      passed: warnings.length === 0,
      groundedScore: Number(Math.max(0, score).toFixed(2)),
      warnings,
    };
  }
}
