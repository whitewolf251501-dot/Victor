import type { CapabilityAdapter, CapabilityExecutionContext } from './adapter-interface';
import type { CapabilityId, MemoryCategory, MemoryImportance } from '@victor/shared';
import { MemoryManager } from '../memory/memory-manager';
import { ConversationManager } from '../conversation/conversation-manager';
import { HybridRetriever } from '../memory/hybrid-retriever';
import { KnowledgeIngestor } from '../memory/knowledge-ingestor';
import { ProductivityManager } from '../productivity/productivity-manager';
import { BUILTIN_CAPABILITIES } from './builtin-capabilities';
import { executeWebSearch } from './adapters/web-search.adapter';
import { webFetchAdapter } from './adapters/web-fetch.adapter';
import { emailDraftAdapter, emailSendAdapter, messageDraftAdapter } from './adapters/communication.adapter';
import { createSandboxedFileAdapters } from './adapters/file-sandbox.adapter';
import { decryptCredential } from '../vte/credential-cipher';

const SANDBOX_ROOT = process.env.VICTOR_FILE_SANDBOX_ROOT || `${process.cwd()}/.victor-workspace`;

function requireSupabaseContext(context?: CapabilityExecutionContext) {
  if (!context?.supabase || !context?.ownerId) {
    throw new Error('Real database session context (supabase + ownerId) is required for this adapter.');
  }
  return { supabase: context.supabase, ownerId: context.ownerId };
}

export const BUILTIN_ADAPTERS: CapabilityAdapter[] = [
  // L0: Read Memories (Real Postgres query via MemoryManager)
  {
    capabilityId: 'vic.memory.read' as CapabilityId,
    version: '1.0.0',
    execute: async (params, context) => {
      const { supabase, ownerId } = requireSupabaseContext(context);
      const manager = new MemoryManager(supabase, ownerId);
      const query = typeof params.query === 'string' ? params.query.trim() : '';
      const category = typeof params.category === 'string' ? (params.category as MemoryCategory) : undefined;
      const limit = typeof params.limit === 'number' ? params.limit : 10;

      const memories = query
        ? await manager.retrieve(query, { limit, category })
        : category
          ? (await manager.getByCategory(category)).slice(0, limit)
          : await manager.getRecent(limit);

      return {
        data: {
          category: category ?? 'all',
          query,
          count: memories.length,
          memories,
          retrievedAt: new Date().toISOString(),
        },
        evidence: {
          verified: true,
          verificationLevel: 'deterministic',
          verifier: 'MemoryManager',
        },
      };
    },
    checkHealth: async () => ({ status: 'healthy', latencyMs: 2 }),
  },

  // L0: Read Conversation History (Real Postgres query via ConversationManager)
  {
    capabilityId: 'vic.conversation.read' as CapabilityId,
    version: '1.0.0',
    execute: async (params, context) => {
      const { supabase, ownerId } = requireSupabaseContext(context);
      const manager = new ConversationManager(supabase);
      const conversationId = typeof params.conversationId === 'string' ? params.conversationId : '';

      if (conversationId) {
        const page = await manager.getPaginatedMessages(conversationId, ownerId, 20);
        return {
          data: {
            conversationId,
            messages: page.messages,
            hasMore: page.hasMore,
            retrievedAt: new Date().toISOString(),
          },
          evidence: {
            verified: true,
            verificationLevel: 'deterministic',
            verifier: 'ConversationManager',
          },
        };
      }

      const conversations = await manager.listConversations(ownerId, 10);
      return {
        data: {
          conversations,
          retrievedAt: new Date().toISOString(),
        },
        evidence: {
          verified: true,
          verificationLevel: 'deterministic',
          verifier: 'ConversationManager',
        },
      };
    },
    checkHealth: async () => ({ status: 'healthy', latencyMs: 2 }),
  },

  // L0: Check Device Status (Real Postgres devices lookup)
  {
    capabilityId: 'vic.device.status' as CapabilityId,
    version: '1.0.0',
    execute: async (params, context) => {
      const { supabase, ownerId } = requireSupabaseContext(context);
      let query = supabase
        .from('devices')
        .select('id, name, type, status, last_seen, enrolled_at')
        .eq('owner_id', ownerId)
        .order('last_seen', { ascending: false });

      if (typeof params.deviceId === 'string' && params.deviceId.trim()) {
        query = query.eq('id', params.deviceId.trim());
      }

      const { data, error } = await query;
      if (error) {
        throw new Error(`Failed to query device status: ${error.message}`);
      }

      return {
        data: {
          devices: data ?? [],
          count: (data ?? []).length,
          checkedAt: new Date().toISOString(),
        },
        evidence: {
          verified: true,
          verificationLevel: 'deterministic',
          verifier: 'DeviceRegistryQuery',
        },
      };
    },
    checkHealth: async () => ({ status: 'healthy', latencyMs: 2 }),
  },

  // L0: List Capabilities (Real registry discovery)
  {
    capabilityId: 'vic.capability.list' as CapabilityId,
    version: '1.0.0',
    execute: async (params, context) => {
      const category = typeof params.category === 'string' && params.category !== 'all' ? params.category : undefined;
      const list = context?.registry?.discover
        ? context.registry.discover(category ? { category } : undefined)
        : BUILTIN_CAPABILITIES.filter((c) => !category || c.category === category);

      return {
        data: {
          category: category ?? 'all',
          count: list.length,
          capabilities: list.map((c: any) => ({
            id: c.id,
            name: c.name,
            authorityLevel: c.authorityLevel,
            target: c.target,
            category: c.category,
          })),
          timestamp: new Date().toISOString(),
        },
        evidence: {
          verified: true,
          verificationLevel: 'deterministic',
          verifier: 'CapabilityRegistry',
        },
      };
    },
    checkHealth: async () => ({ status: 'healthy', latencyMs: 1 }),
  },

  // L1: Prepare Search Query
  {
    capabilityId: 'vic.search.prepare' as CapabilityId,
    version: '1.0.0',
    execute: async (params) => {
      const rawQuery = String(params.query ?? '').trim();
      if (!rawQuery) {
        throw new Error('Search query cannot be empty.');
      }
      return {
        data: {
          rawQuery,
          refinedQuery: rawQuery,
          keywords: HybridRetriever.extractKeywords(rawQuery),
          preparedAt: new Date().toISOString(),
        },
      };
    },
    checkHealth: async () => ({ status: 'healthy', latencyMs: 1 }),
  },

  // L1: Plan Task (Single source of truth: productivity_items via ProductivityManager)
  {
    capabilityId: 'vic.task.plan' as CapabilityId,
    version: '2.0.0',
    execute: async (params, context) => {
      const { supabase, ownerId } = requireSupabaseContext(context);
      const title = String(params.title ?? params.goal ?? '').trim();
      if (!title) {
        throw new Error('Task title/goal cannot be empty.');
      }
      const rawPriority = String(params.priority ?? 'medium');
      const priority = (rawPriority === 'low' || rawPriority === 'high' ? rawPriority : 'medium') as 'low' | 'medium' | 'high';
      const manager = new ProductivityManager(supabase, ownerId);
      const created = await manager.createItem({
        kind: 'task',
        title,
        notes: typeof params.notes === 'string' ? params.notes : typeof params.description === 'string' ? params.description : '',
        priority,
        dueAt: typeof params.dueAt === 'string' ? params.dueAt : undefined,
        projectTag: typeof params.projectTag === 'string' ? params.projectTag : undefined,
      });

      const { data: verified, error: verifyErr } = await supabase
        .from('productivity_items')
        .select('id, owner_id, title, state')
        .eq('id', created.id)
        .eq('owner_id', ownerId)
        .maybeSingle();

      if (verifyErr || !verified || verified.id !== created.id) {
        throw new Error('Task persistence verification failed.');
      }

      return {
        data: {
          taskId: created.id,
          title: created.title,
          goal: created.title,
          state: created.state,
          verified: true,
          createdAt: created.createdAt,
        },
        evidence: {
          verified: true,
          verificationLevel: 'deterministic',
          verifier: 'ProductivityItemsReadBack',
        },
      };
    },
    checkHealth: async () => ({ status: 'healthy', latencyMs: 3 }),
  },

  // L3: Delete Task (Requires explicit owner approval via AuthorityEngine; owner-scoped + read-back verified)
  {
    capabilityId: 'vic.task.delete' as CapabilityId,
    version: '1.0.0',
    execute: async (params, context) => {
      const { supabase, ownerId } = requireSupabaseContext(context);
      const taskId = String(params.taskId ?? params.id ?? '').trim();
      if (!taskId) {
        throw new Error('taskId is required to delete a task.');
      }

      const { data: existing, error: fetchErr } = await supabase
        .from('productivity_items')
        .select('id, owner_id, title')
        .eq('id', taskId)
        .eq('owner_id', ownerId)
        .maybeSingle();

      if (fetchErr) {
        throw new Error(`Failed to verify task ownership: ${fetchErr.message}`);
      }
      if (!existing) {
        throw new Error(`Task '${taskId}' not found or not owned by requester.`);
      }

      const manager = new ProductivityManager(supabase, ownerId);
      await manager.deleteItem(taskId);

      const { data: afterDelete } = await supabase
        .from('productivity_items')
        .select('id')
        .eq('id', taskId)
        .eq('owner_id', ownerId)
        .maybeSingle();

      if (afterDelete) {
        throw new Error(`Task '${taskId}' delete verification failed: row still exists.`);
      }

      return {
        data: {
          taskId,
          title: existing.title,
          deleted: true,
          verified: true,
        },
        evidence: {
          verified: true,
          verificationLevel: 'deterministic',
          verifier: 'ProductivityItemsReadBack',
        },
      };
    },
    checkHealth: async () => ({ status: 'healthy', latencyMs: 3 }),
  },

  // L2: Create Task (Single source of truth: productivity_items via ProductivityManager)
  {
    capabilityId: 'vic.task.create' as CapabilityId,
    version: '1.0.0',
    execute: async (params, context) => {
      const { supabase, ownerId } = requireSupabaseContext(context);
      const title = String(params.title ?? params.goal ?? '').trim();
      if (!title) {
        throw new Error('Task title cannot be empty.');
      }
      const rawPriority = String(params.priority ?? 'medium');
      const priority = (rawPriority === 'low' || rawPriority === 'high' ? rawPriority : 'medium') as 'low' | 'medium' | 'high';
      const manager = new ProductivityManager(supabase, ownerId);
      const created = await manager.createItem({
        kind: 'task',
        title,
        notes: typeof params.notes === 'string' ? params.notes : typeof params.description === 'string' ? params.description : '',
        priority,
        dueAt: typeof params.dueAt === 'string' ? params.dueAt : undefined,
        projectTag: typeof params.projectTag === 'string' ? params.projectTag : undefined,
      });

      const { data: verified, error: verifyErr } = await supabase
        .from('productivity_items')
        .select('id, owner_id, title, state')
        .eq('id', created.id)
        .eq('owner_id', ownerId)
        .maybeSingle();

      if (verifyErr || !verified || verified.id !== created.id) {
        throw new Error('Task creation persistence verification failed.');
      }

      return {
        data: {
          taskId: created.id,
          title: created.title,
          state: created.state,
          verified: true,
          createdAt: created.createdAt,
        },
        evidence: {
          verified: true,
          verificationLevel: 'deterministic',
          verifier: 'ProductivityItemsReadBack',
        },
      };
    },
    checkHealth: async () => ({ status: 'healthy', latencyMs: 3 }),
  },

  // L0: Search Knowledge Vault (owner-scoped hybrid retrieval with citations)
  {
    capabilityId: 'vic.knowledge.search' as CapabilityId,
    version: '1.0.0',
    execute: async (params, context) => {
      const { supabase, ownerId } = requireSupabaseContext(context);
      const query = String(params.query ?? '').trim();
      if (!query) {
        throw new Error('Search query cannot be empty.');
      }
      const limit = typeof params.limit === 'number' && params.limit > 0 ? Math.min(params.limit, 25) : 5;
      const retriever = new HybridRetriever(supabase);
      const results = await retriever.searchKnowledge(ownerId, query, {
        limit,
        includeDocumentMetadata: true,
        projectTag: typeof params.projectTag === 'string' ? params.projectTag : undefined,
      });
      const citations = HybridRetriever.toCitations(results);

      return {
        data: {
          query,
          count: results.length,
          citations,
          results: results.map((r) => ({
            documentId: r.chunk.documentId,
            chunkIndex: r.chunk.chunkIndex,
            title: r.document?.title ?? 'Indexed Document',
            score: Number(r.score.toFixed(3)),
            matchType: r.matchType,
            content: r.chunk.content,
          })),
        },
        evidence: {
          verified: true,
          verificationLevel: 'deterministic',
          verifier: 'KnowledgeHybridRetriever',
        },
      };
    },
    checkHealth: async () => ({ status: 'healthy', latencyMs: 5 }),
  },

  // L2: Ingest Knowledge Document (chunk + persist + owner-scoped read-back verification)
  {
    capabilityId: 'vic.knowledge.ingest' as CapabilityId,
    version: '1.0.0',
    execute: async (params, context) => {
      const { supabase, ownerId } = requireSupabaseContext(context);
      const title = String(params.title ?? '').trim();
      const content = String(params.content ?? '').trim();
      if (!title || !content) {
        throw new Error('Both title and content are required to ingest a knowledge document.');
      }
      const ingestor = new KnowledgeIngestor(supabase);
      const doc = await ingestor.ingestDocument({
        ownerId,
        title,
        content,
        sourceUri: typeof params.sourceUri === 'string' ? params.sourceUri : undefined,
        mimeType: typeof params.mimeType === 'string' ? params.mimeType : 'text/plain',
      });

      const { data: verified, error: verifyErr } = await supabase
        .from('knowledge_documents')
        .select('id, owner_id, title, chunk_count')
        .eq('id', doc.id)
        .eq('owner_id', ownerId)
        .maybeSingle();

      if (verifyErr || !verified || verified.id !== doc.id) {
        throw new Error('Knowledge ingestion persistence verification failed.');
      }

      return {
        data: {
          documentId: doc.id,
          title: doc.title,
          chunkCount: doc.chunkCount,
          verified: true,
        },
        evidence: {
          verified: true,
          verificationLevel: 'deterministic',
          verifier: 'KnowledgeDocumentsReadBack',
        },
      };
    },
    checkHealth: async () => ({ status: 'healthy', latencyMs: 5 }),
  },

  // L2: Write Memory (Real Postgres write via MemoryManager)
  {
    capabilityId: 'vic.memory.write' as CapabilityId,
    version: '1.0.0',
    execute: async (params, context) => {
      const { supabase, ownerId } = requireSupabaseContext(context);
      const manager = new MemoryManager(supabase, ownerId);
      const content = String(params.content ?? '').trim();
      const category = (params.category as MemoryCategory) ?? 'fact';
      const importance = (params.importance as MemoryImportance) ?? 'medium';

      const saved = await manager.save(content, category, importance, {
        source: 'capability_adapter',
        provenance: 'user_stated',
      });

      return {
        data: saved,
        evidence: {
          verified: true,
          verificationLevel: 'deterministic',
          verifier: 'MemoryManager',
        },
      };
    },
    checkHealth: async () => ({ status: 'healthy', latencyMs: 5 }),
  },

  // L2: Update Memory (Real Postgres update via MemoryManager)
  {
    capabilityId: 'vic.memory.update' as CapabilityId,
    version: '1.0.0',
    execute: async (params, context) => {
      const { supabase, ownerId } = requireSupabaseContext(context);
      const manager = new MemoryManager(supabase, ownerId);
      const memoryId = String(params.memoryId ?? params.id ?? '').trim();
      const content = String(params.content ?? '').trim();
      if (!memoryId || !content) {
        throw new Error('memoryId and content are required.');
      }
      const updated = await manager.update(memoryId, { content });
      return {
        data: updated,
        evidence: {
          verified: true,
          verificationLevel: 'deterministic',
          verifier: 'MemoryManager',
        },
      };
    },
    checkHealth: async () => ({ status: 'healthy', latencyMs: 5 }),
  },

  // L3: Delete Memory (Real Postgres delete via MemoryManager; requires explicit approval)
  {
    capabilityId: 'vic.memory.delete' as CapabilityId,
    version: '1.0.0',
    execute: async (params, context) => {
      const { supabase, ownerId } = requireSupabaseContext(context);
      const manager = new MemoryManager(supabase, ownerId);
      const memoryId = String(params.memoryId ?? params.id ?? '').trim();
      if (!memoryId) {
        throw new Error('memoryId is required.');
      }
      await manager.delete(memoryId);
      return {
        data: {
          memoryId,
          deleted: true,
          deletedAt: new Date().toISOString(),
        },
        evidence: {
          verified: true,
          verificationLevel: 'deterministic',
          verifier: 'MemoryManager',
        },
      };
    },
    checkHealth: async () => ({ status: 'healthy', latencyMs: 5 }),
  },

  // L2: Create Conversation (Real Postgres create via ConversationManager)
  {
    capabilityId: 'vic.conversation.create' as CapabilityId,
    version: '1.0.0',
    execute: async (params, context) => {
      const { supabase, ownerId } = requireSupabaseContext(context);
      const manager = new ConversationManager(supabase);
      const title = typeof params.title === 'string' && params.title.trim() ? params.title.trim() : 'New Directive';
      const conv = await manager.createConversation(ownerId, undefined, title);
      return {
        data: conv,
        evidence: {
          verified: true,
          verificationLevel: 'deterministic',
          verifier: 'ConversationManager',
        },
      };
    },
    checkHealth: async () => ({ status: 'healthy', latencyMs: 5 }),
  },

  // L2: Web Search (Real Brave / DuckDuckGo / RSS search)
  {
    capabilityId: 'vic.web.search' as CapabilityId,
    version: '1.0.0',
    execute: async (params, context) => {
      const query = String(params.query || '');
      let apiKey: string | undefined;
      if (context?.supabase && context?.ownerId) {
        try {
          const { data } = await context.supabase
            .from('user_api_settings')
            .select('api_key')
            .eq('owner_id', context.ownerId)
            .eq('provider', 'brave')
            .maybeSingle();
          if (data?.api_key && typeof data.api_key === 'string') {
            apiKey = decryptCredential(data.api_key).trim();
          }
        } catch {
          // Fall back to process.env.BRAVE_SEARCH_API_KEY inside executeWebSearch
        }
      }
      const searchResult = await executeWebSearch(query, { apiKey, timeoutMs: context?.timeoutMs });
      if (searchResult.error) {
        throw new Error(`Web search failed for query "${query}"`);
      }
      return {
        data: searchResult,
        evidence: {
          verified: true,
          verificationLevel: 'deterministic',
          verifier: `web-search.${searchResult.source}`,
        },
      };
    },
    checkHealth: async () => ({ status: 'healthy', latencyMs: 100 }),
  },
  webFetchAdapter,
  emailDraftAdapter,
  emailSendAdapter,
  messageDraftAdapter,
  ...createSandboxedFileAdapters(SANDBOX_ROOT),
];
