import type {
  Memory,
  MemoryConsolidationGroup,
  MemoryConsolidationReport,
  MemoryImportance,
} from '@victor/shared';
import type { MemoryManager } from './memory-manager';

const IMPORTANCE_RANK: Record<MemoryImportance, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
};

function tokenizeNormalized(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 2)
  );
}

export function tokenJaccardSimilarity(a: string, b: string): number {
  const normA = a.trim().toLowerCase();
  const normB = b.trim().toLowerCase();
  if (!normA || !normB) return 0;
  if (normA === normB) return 1;

  const setA = tokenizeNormalized(normA);
  const setB = tokenizeNormalized(normB);
  if (setA.size === 0 || setB.size === 0) return 0;

  let intersection = 0;
  for (const token of setA) {
    if (setB.has(token)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function pickCanonicalMemory(a: Memory, b: Memory): { keep: Memory; drop: Memory } {
  const rankA = IMPORTANCE_RANK[a.importance] ?? 2;
  const rankB = IMPORTANCE_RANK[b.importance] ?? 2;
  if (rankA !== rankB) return rankA > rankB ? { keep: a, drop: b } : { keep: b, drop: a };

  if (a.provenance !== b.provenance) {
    if (a.provenance === 'user_stated') return { keep: a, drop: b };
    if (b.provenance === 'user_stated') return { keep: b, drop: a };
  }

  if (Math.abs(a.confidence - b.confidence) > 0.05) {
    return a.confidence >= b.confidence ? { keep: a, drop: b } : { keep: b, drop: a };
  }

  if (a.content.length !== b.content.length) {
    return a.content.length >= b.content.length ? { keep: a, drop: b } : { keep: b, drop: a };
  }

  return new Date(a.createdAt).getTime() >= new Date(b.createdAt).getTime()
    ? { keep: a, drop: b }
    : { keep: b, drop: a };
}

/**
 * Consolidates near-duplicate memories within the same category so long-term recall stays crisp.
 */
export class MemoryConsolidator {
  public static findConsolidationGroups(
    memories: Memory[],
    similarityThreshold: number = 0.78
  ): MemoryConsolidationGroup[] {
    const consumedIds = new Set<string>();
    const groups: MemoryConsolidationGroup[] = [];

    for (let i = 0; i < memories.length; i++) {
      const seed = memories[i];
      if (consumedIds.has(seed.id)) continue;

      let canonical = seed;
      const mergedIds: string[] = [];
      let minMatchedSim = 1.0;

      for (let j = i + 1; j < memories.length; j++) {
        const candidate = memories[j];
        if (consumedIds.has(candidate.id)) continue;
        if (candidate.category !== canonical.category) continue;

        const sim = tokenJaccardSimilarity(canonical.content, candidate.content);
        if (sim >= similarityThreshold) {
          const { keep, drop } = pickCanonicalMemory(canonical, candidate);
          canonical = keep;
          mergedIds.push(drop.id);
          consumedIds.add(drop.id);
          if (sim < minMatchedSim) minMatchedSim = sim;
        }
      }

      if (mergedIds.length > 0) {
        consumedIds.add(canonical.id);
        groups.push({
          keptId: canonical.id,
          keptContent: canonical.content,
          mergedIds,
          category: canonical.category,
          similarity: Number(minMatchedSim.toFixed(3)),
        });
      }
    }

    return groups;
  }

  public static async consolidateOwnerMemories(params: {
    memoryManager: MemoryManager;
    threshold?: number;
    dryRun?: boolean;
  }): Promise<MemoryConsolidationReport> {
    const memories = await params.memoryManager.getRecent(100);
    const groups = this.findConsolidationGroups(memories, params.threshold ?? 0.78);
    const deletedIds: string[] = [];

    if (!params.dryRun) {
      for (const group of groups) {
        for (const dropId of group.mergedIds) {
          await params.memoryManager.delete(dropId);
          deletedIds.push(dropId);
        }
      }
    }

    return {
      scanned: memories.length,
      mergedCount: deletedIds.length,
      deletedIds,
      groups,
      executedAt: new Date().toISOString(),
    };
  }
}
