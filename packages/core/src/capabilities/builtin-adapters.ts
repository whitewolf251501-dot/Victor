import type { CapabilityAdapter } from './adapter-interface';
import type { CapabilityId } from '@victor/shared';
import { executeWebSearch } from './adapters/web-search.adapter';

export const BUILTIN_ADAPTERS: CapabilityAdapter[] = [
  // L0: Read Memories
  {
    capabilityId: 'vic.memory.read' as CapabilityId,
    version: '1.0.0',
    execute: async (params, context) => {
      return {
        data: {
          category: params.category ?? 'all',
          query: params.query ?? '',
          count: 0,
          memories: [],
          retrievedAt: new Date().toISOString(),
        },
      };
    },
    checkHealth: async () => ({ status: 'healthy', latencyMs: 2 }),
  },

  // L0: Read Conversation History
  {
    capabilityId: 'vic.conversation.read' as CapabilityId,
    version: '1.0.0',
    execute: async (params) => {
      return {
        data: {
          conversationId: params.conversationId,
          messages: [],
          retrievedAt: new Date().toISOString(),
        },
      };
    },
    checkHealth: async () => ({ status: 'healthy', latencyMs: 1 }),
  },

  // L0: Check Device Status
  {
    capabilityId: 'vic.device.status' as CapabilityId,
    version: '1.0.0',
    execute: async (params) => {
      return {
        data: {
          deviceId: params.deviceId ?? 'self',
          status: 'online',
          checkedAt: new Date().toISOString(),
        },
      };
    },
    checkHealth: async () => ({ status: 'healthy', latencyMs: 1 }),
  },

  // L0: List Capabilities
  {
    capabilityId: 'vic.capability.list' as CapabilityId,
    version: '1.0.0',
    execute: async (params) => {
      return {
        data: {
          category: params.category ?? 'all',
          activeOnly: params.activeOnly ?? true,
          timestamp: new Date().toISOString(),
        },
      };
    },
    checkHealth: async () => ({ status: 'healthy', latencyMs: 1 }),
  },

  // L1: Draft Message
  {
    capabilityId: 'vic.message.draft' as CapabilityId,
    version: '1.0.0',
    execute: async (params) => {
      return {
        data: {
          draftId: `draft-msg-${Date.now()}`,
          recipient: params.recipient,
          text: params.text,
          staged: true,
          createdAt: new Date().toISOString(),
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
      return {
        data: {
          rawQuery: params.query,
          refinedQuery: String(params.query || '').trim(),
          preparedAt: new Date().toISOString(),
        },
      };
    },
    checkHealth: async () => ({ status: 'healthy', latencyMs: 1 }),
  },

  // L1: Plan Task
  {
    capabilityId: 'vic.task.plan' as CapabilityId,
    version: '1.0.0',
    execute: async (params) => {
      return {
        data: {
          planId: `plan-${Date.now()}`,
          goal: params.goal,
          steps: [],
          staged: true,
          createdAt: new Date().toISOString(),
        },
      };
    },
    checkHealth: async () => ({ status: 'healthy', latencyMs: 1 }),
  },

  // L2: Write Memory
  {
    capabilityId: 'vic.memory.write' as CapabilityId,
    version: '1.0.0',
    execute: async (params) => {
      return {
        data: {
          memoryId: `mem-${Date.now()}`,
          content: params.content,
          category: params.category ?? 'general',
          savedAt: new Date().toISOString(),
        },
      };
    },
    checkHealth: async () => ({ status: 'healthy', latencyMs: 5 }),
  },

  // L2: Delete Memory
  {
    capabilityId: 'vic.memory.delete' as CapabilityId,
    version: '1.0.0',
    execute: async (params) => {
      return {
        data: {
          memoryId: params.memoryId,
          deleted: true,
          deletedAt: new Date().toISOString(),
        },
      };
    },
    checkHealth: async () => ({ status: 'healthy', latencyMs: 5 }),
  },

  // L2: Create Conversation
  {
    capabilityId: 'vic.conversation.create' as CapabilityId,
    version: '1.0.0',
    execute: async (params) => {
      return {
        data: {
          conversationId: `conv-${Date.now()}`,
          title: params.title ?? 'New Conversation',
          createdAt: new Date().toISOString(),
        },
      };
    },
    checkHealth: async () => ({ status: 'healthy', latencyMs: 5 }),
  },

  // L2: Web Search
  {
    capabilityId: 'vic.web.search' as CapabilityId,
    version: '1.0.0',
    execute: async (params, context) => {
      const query = String(params.query || '');
      const searchResult = await executeWebSearch(query, { timeoutMs: context?.timeoutMs });
      return {
        data: searchResult,
      };
    },
    checkHealth: async () => ({ status: 'healthy', latencyMs: 100 }),
  },

  // L3: Send Message (requires explicit approval token)
  {
    capabilityId: 'vic.message.send' as CapabilityId,
    version: '1.0.0',
    execute: async (params) => {
      return {
        data: {
          deliveryStatus: 'queued',
          recipient: params.recipient,
          messageId: `msg-${Date.now()}`,
          sentAt: new Date().toISOString(),
        },
      };
    },
    checkHealth: async () => ({ status: 'healthy', latencyMs: 10 }),
  },
];
