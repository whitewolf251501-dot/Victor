import type {
  Memory,
  MemoryId,
  MemoryCategory,
  MemoryImportance,
} from '../types/memory';
import type { OwnerId } from '../types/identity';

export interface CreateMemoryParams {
  ownerId: OwnerId;
  category: MemoryCategory;
  content: string;
  importance: MemoryImportance;
  source: string;
}

export interface UpdateMemoryParams {
  id: MemoryId;
  content?: string;
  category?: MemoryCategory;
  importance?: MemoryImportance;
}

export interface MemorySearchParams {
  ownerId: OwnerId;
  query: string;
  category?: MemoryCategory;
  limit?: number;
  minImportance?: MemoryImportance;
}

export interface IMemoryRepository {
  create(params: CreateMemoryParams): Promise<Memory>;
  getById(id: MemoryId): Promise<Memory | null>;
  update(params: UpdateMemoryParams): Promise<Memory>;
  delete(id: MemoryId): Promise<boolean>;
  search(params: MemorySearchParams): Promise<Memory[]>;
  listByOwner(ownerId: OwnerId, category?: MemoryCategory): Promise<Memory[]>;
}

/**
 * CS.04 / Phase 2 Contracts — Working Memory, Consolidation, Citations & Project Scope
 */

export interface WorkingMemoryState {
  conversationId: string;
  activeProject?: string;
  activeGoals: string[];
  temporaryNotes: string[];
  focusEntity?: string;
  updatedAt: string;
}

export interface KnowledgeCitation {
  documentId: string;
  documentTitle: string;
  sourceUri?: string;
  chunkIndex: number;
  score: number;
  matchType: 'keyword' | 'vector' | 'hybrid';
  excerpt: string;
}

export interface MemoryConsolidationGroup {
  keptId: string;
  keptContent: string;
  mergedIds: string[];
  category: MemoryCategory;
  similarity: number;
}

export interface MemoryConsolidationReport {
  scanned: number;
  mergedCount: number;
  deletedIds: string[];
  groups: MemoryConsolidationGroup[];
  executedAt: string;
}

export function normalizeProjectTag(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

export function formatProjectSourceRef(projectTag: string): string {
  const clean = normalizeProjectTag(projectTag);
  return clean ? `project:${clean}` : '';
}

export function parseProjectTag(sourceRef?: string | null): string | undefined {
  if (!sourceRef) return undefined;
  const trimmed = sourceRef.trim();
  const uriMatch = /^project:\/\/([a-z0-9-_]+)/i.exec(trimmed);
  if (uriMatch?.[1]) {
    return uriMatch[1].toLowerCase();
  }
  if (trimmed.startsWith('project:')) {
    const tag = trimmed.slice('project:'.length).trim();
    return tag || undefined;
  }
  return undefined;
}
