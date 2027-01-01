import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  IdempotencyRecord,
  ExecutionId,
  ExecutionResult,
  OwnerId,
  CapabilityId,
} from '@victor/shared';

export interface BeginExecutionResult {
  allowed: boolean;
  isCached?: boolean;
  cachedResult?: ExecutionResult;
  reason?: string;
}

export class IdempotencyManager {
  private readonly inMemoryRecords = new Map<string, IdempotencyRecord>();

  constructor(private readonly supabase?: SupabaseClient) {}

  /**
   * Attempts to reserve an idempotency key.
   * If already completed, returns the cached result.
   * If pending, blocks duplicate concurrent execution.
   * If key is reused with different payloadHash, rejects as conflict.
   */
  async beginExecution(
    idempotencyKey: string,
    ownerId: OwnerId,
    capabilityId: CapabilityId,
    payloadHash: string,
    executionId: ExecutionId,
    ttlSeconds: number = 86400 // 24 hours
  ): Promise<BeginExecutionResult> {
    const memoryKey = `${ownerId}:${idempotencyKey}`;
    let existing = this.inMemoryRecords.get(memoryKey);

    if (!existing && this.supabase) {
      try {
        const { data } = await this.supabase
          .from('idempotency_records')
          .select('idempotency_key, owner_id, capability_id, payload_hash, execution_id, status, result, created_at, expires_at')
          .eq('owner_id', ownerId)
          .eq('idempotency_key', idempotencyKey)
          .maybeSingle();

        if (data) {
          existing = {
            idempotencyKey: data.idempotency_key,
            ownerId: data.owner_id,
            capabilityId: data.capability_id,
            payloadHash: data.payload_hash,
            executionId: data.execution_id,
            status: data.status,
            result: data.result ?? undefined,
            createdAt: data.created_at,
            expiresAt: data.expires_at,
          };
          this.inMemoryRecords.set(memoryKey, existing);
        }
      } catch (err) {
        console.error('[IdempotencyManager] Error reading record from Supabase:', err);
      }
    }

    if (existing) {
      if (existing.payloadHash !== payloadHash) {
        return {
          allowed: false,
          reason: 'Idempotency conflict: Key was previously used with different parameters.',
        };
      }

      if (existing.status === 'pending') {
        return {
          allowed: false,
          reason: 'Duplicate execution: Request is currently being processed.',
        };
      }

      if (existing.status === 'completed' && existing.result) {
        return {
          allowed: false,
          isCached: true,
          cachedResult: existing.result,
        };
      }
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + ttlSeconds * 1000).toISOString();

    const record: IdempotencyRecord = {
      idempotencyKey,
      ownerId,
      capabilityId,
      payloadHash,
      executionId,
      status: 'pending',
      createdAt: now.toISOString(),
      expiresAt,
    };

    this.inMemoryRecords.set(memoryKey, record);
    if (this.supabase) {
      try {
        await this.supabase.from('idempotency_records').upsert(
          {
            owner_id: ownerId,
            idempotency_key: idempotencyKey,
            capability_id: capabilityId,
            payload_hash: payloadHash,
            execution_id: executionId,
            status: 'pending',
            expires_at: expiresAt,
          },
          { onConflict: 'owner_id,idempotency_key' }
        );
      } catch (err) {
        console.error('[IdempotencyManager] Error persisting pending record:', err);
      }
    }
    return { allowed: true };
  }

  /**
   * Commits the finished execution result to the idempotency store.
   */
  async commitExecution(
    idempotencyKey: string,
    ownerId: OwnerId,
    result: ExecutionResult
  ): Promise<void> {
    const memoryKey = `${ownerId}:${idempotencyKey}`;
    const existing = this.inMemoryRecords.get(memoryKey);
    if (existing) {
      existing.status = 'completed';
      existing.result = result;
    }
    if (this.supabase) {
      try {
        await this.supabase
          .from('idempotency_records')
          .update({ status: 'completed', result })
          .eq('owner_id', ownerId)
          .eq('idempotency_key', idempotencyKey);
      } catch (err) {
        console.error('[IdempotencyManager] Error committing record:', err);
      }
    }
  }

  /**
   * Marks the execution as failed so retries can be evaluated according to policy.
   */
  async failExecution(
    idempotencyKey: string,
    ownerId: OwnerId,
    error: string
  ): Promise<void> {
    const memoryKey = `${ownerId}:${idempotencyKey}`;
    const existing = this.inMemoryRecords.get(memoryKey);
    if (existing) {
      existing.status = 'failed';
    }
    if (this.supabase) {
      try {
        await this.supabase
          .from('idempotency_records')
          .update({ status: 'failed', error })
          .eq('owner_id', ownerId)
          .eq('idempotency_key', idempotencyKey);
      } catch (err) {
        console.error('[IdempotencyManager] Error failing record:', err);
      }
    }
  }

  /**
   * Retrieves an idempotency record for inspection.
   */
  getRecord(idempotencyKey: string, ownerId: OwnerId): IdempotencyRecord | null {
    const memoryKey = `${ownerId}:${idempotencyKey}`;
    const r = this.inMemoryRecords.get(memoryKey);
    return r ? { ...r } : null;
  }
}
