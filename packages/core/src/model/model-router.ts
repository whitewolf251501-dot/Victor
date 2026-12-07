import type { Message, ModelRoutingMetrics } from '@victor/shared';
import type { ModelProvider } from './provider.interface';

export interface ModelRouterConfig {
  primary: ModelProvider;
  fallback?: ModelProvider;
  fallbacks?: ModelProvider[];
  timeoutMs?: number;
}

export interface RoutedResponse {
  content: string;
  metrics: ModelRoutingMetrics;
}

export interface ProviderHealthEntry {
  provider: string;
  model: string;
  role: 'primary' | 'fallback';
  available: boolean;
}

export class ModelRouterError extends Error {
  public readonly code: string;
  constructor(message: string, code: string = 'ROUTER_ERROR') {
    super(ModelRouterError.sanitizeMessage(message));
    this.name = 'ModelRouterError';
    this.code = code;
  }

  public static sanitizeMessage(raw: string): string {
    return raw
      .replace(/AIza[0-9A-Za-z-_]{35}/g, '[REDACTED_API_KEY]')
      .replace(/AQ\.[0-9A-Za-z._-]{20,}/g, '[REDACTED_API_KEY]')
      .replace(/Bearer\s+[A-Za-z0-9_\-.]{20,}/gi, 'Bearer [REDACTED_API_KEY]')
      .replace(/sk-[A-Za-z0-9_-]{20,}/g, '[REDACTED_API_KEY]')
      .replace(/gsk_[A-Za-z0-9_-]{20,}/g, '[REDACTED_API_KEY]');
  }
}

export class ModelRouter {
  private readonly primary: ModelProvider;
  private readonly providers: ModelProvider[];
  private readonly timeoutMs: number;

  constructor(config: ModelRouterConfig) {
    if (!config.primary) {
      throw new ModelRouterError('Primary model provider must be configured.', 'MISSING_PRIMARY');
    }
    this.primary = config.primary;

    const ordered: ModelProvider[] = [config.primary];
    const seen = new Set<ModelProvider>([config.primary]);
    for (const candidate of [config.fallback, ...(config.fallbacks ?? [])]) {
      if (candidate && !seen.has(candidate)) {
        seen.add(candidate);
        ordered.push(candidate);
      }
    }
    this.providers = ordered;
    this.timeoutMs = config.timeoutMs ?? 15000;
  }

  public async getHealthSummary(): Promise<ProviderHealthEntry[]> {
    const entries: ProviderHealthEntry[] = [];
    for (let i = 0; i < this.providers.length; i++) {
      const provider = this.providers[i];
      let available = false;
      try {
        available = await provider.isAvailable();
      } catch {
        available = false;
      }
      entries.push({
        provider: provider.constructor.name,
        model: provider.getModelName(),
        role: i === 0 ? 'primary' : 'fallback',
        available,
      });
    }
    return entries;
  }

  private async isProviderAvailable(provider: ModelProvider): Promise<boolean> {
    try {
      return await provider.isAvailable();
    } catch {
      return false;
    }
  }

  private async executeWithTimeout<T>(
    promiseFn: () => Promise<T>,
    timeoutMs: number,
    timeoutLabel: string
  ): Promise<T> {
    let timer: NodeJS.Timeout | null = null;
    const timeoutPromise = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        reject(new ModelRouterError(`Execution timed out after ${timeoutMs}ms [${timeoutLabel}]`, 'TIMEOUT'));
      }, timeoutMs);
    });

    try {
      return await Promise.race([promiseFn(), timeoutPromise]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  public async generateResponse(messages: Message[], systemPrompt: string): Promise<RoutedResponse> {
    const startTime = Date.now();
    const failures: string[] = [];
    let lastAttemptedError: unknown = null;
    let attemptedCount = 0;

    for (let i = 0; i < this.providers.length; i++) {
      const provider = this.providers[i];
      const available = await this.isProviderAvailable(provider);
      if (!available) {
        failures.push(`${provider.getModelName()}: unavailable`);
        continue;
      }

      attemptedCount++;
      try {
        const content = await this.executeWithTimeout(
          () => provider.generateResponse(messages, systemPrompt),
          this.timeoutMs,
          provider.getModelName()
        );
        const latencyMs = Date.now() - startTime;
        return {
          content,
          metrics: {
            provider: provider.constructor.name,
            model: provider.getModelName(),
            fallbackUsed: i > 0,
            latencyMs,
            timestamp: new Date().toISOString(),
          },
        };
      } catch (err: unknown) {
        lastAttemptedError = err;
        const msg = err instanceof Error ? err.message : String(err);
        failures.push(`${provider.getModelName()}: ${ModelRouterError.sanitizeMessage(msg)}`);
      }
    }

    if (this.providers.length === 1 && attemptedCount === 1 && lastAttemptedError) {
      throw lastAttemptedError;
    }

    if (this.providers.length === 1 && attemptedCount === 0) {
      throw new ModelRouterError(
        `Primary provider ${this.primary.getModelName()} is unavailable and no fallback provider is configured.`,
        'PRIMARY_UNAVAILABLE'
      );
    }

    if (attemptedCount === 0) {
      throw new ModelRouterError(
        `No available AI provider (${failures.join('; ')}).`,
        'NO_AVAILABLE_PROVIDER'
      );
    }

    throw new ModelRouterError(
      `All configured AI providers failed (${failures.join('; ')}).`,
      'ALL_PROVIDERS_FAILED'
    );
  }

  public async *streamResponse(
    messages: Message[],
    systemPrompt: string
  ): AsyncGenerator<{ chunk: string; fallbackUsed: boolean; model?: string; provider?: string }> {
    const failures: string[] = [];
    let attemptedCount = 0;

    for (let i = 0; i < this.providers.length; i++) {
      const provider = this.providers[i];
      const available = await this.isProviderAvailable(provider);
      if (!available) {
        failures.push(`${provider.getModelName()}: unavailable`);
        continue;
      }

      attemptedCount++;
      const iterator = provider.streamResponse(messages, systemPrompt);
      let emittedAny = false;

      try {
        // Bound waiting for the initial stream token so unresponsive primaries fail over cleanly.
        const firstStep = await this.executeWithTimeout(
          () => iterator.next(),
          this.timeoutMs,
          `${provider.getModelName()}:stream-init`
        );

        if (firstStep.done) {
          return;
        }

        emittedAny = true;
        yield {
          chunk: firstStep.value,
          fallbackUsed: i > 0,
          model: provider.getModelName(),
          provider: provider.constructor.name,
        };

        while (true) {
          const step = await this.executeWithTimeout(
            () => iterator.next(),
            this.timeoutMs,
            `${provider.getModelName()}:stream-chunk`
          );
          if (step.done) return;
          yield {
            chunk: step.value,
            fallbackUsed: i > 0,
            model: provider.getModelName(),
            provider: provider.constructor.name,
          };
        }
      } catch (err: unknown) {
        await iterator.return?.(undefined).catch(() => undefined);
        const msg = err instanceof Error ? err.message : String(err);
        if (emittedAny) {
          throw new ModelRouterError(
            `Stream interrupted mid-response on ${provider.getModelName()}: ${msg}`,
            'STREAM_INTERRUPTED'
          );
        }
        failures.push(`${provider.getModelName()}: ${ModelRouterError.sanitizeMessage(msg)}`);
      }
    }

    if (attemptedCount === 0) {
      throw new ModelRouterError(
        `No available provider for streaming (${failures.join('; ')}).`,
        'NO_AVAILABLE_PROVIDER'
      );
    }

    throw new ModelRouterError(
      `Streaming failed across all providers (${failures.join('; ')}).`,
      'STREAM_FAILED'
    );
  }
}
