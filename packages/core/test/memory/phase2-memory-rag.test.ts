import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatProjectSourceRef,
  parseProjectTag,
  type Memory,
  type MemoryId,
  type OwnerId,
  type Message,
  type MessageId,
  type ConversationId,
  type DeviceId,
  type KnowledgeSearchResult,
  type KnowledgeChunkId,
  type KnowledgeDocumentId,
} from '@victor/shared';
import { WorkingMemoryExtractor } from '../../src/memory/working-memory';
import { MemoryConsolidator, tokenJaccardSimilarity } from '../../src/memory/memory-consolidator';
import { parseUploadedDocument, DocumentParseError } from '../../src/memory/document-parser';
import { HybridRetriever } from '../../src/memory/hybrid-retriever';

function makeMemory(id: string, content: string, overrides: Partial<Memory> = {}): Memory {
  return {
    id: id as MemoryId,
    ownerId: 'owner-1' as OwnerId,
    category: 'preference',
    content,
    importance: 'medium',
    provenance: 'user_stated',
    confidence: 0.9,
    source: 'chat',
    createdAt: '2026-12-07T10:00:00.000Z',
    updatedAt: '2026-12-07T10:00:00.000Z',
    ...overrides,
  };
}

function makeTurn(content: string): Message {
  return {
    id: 'm1' as MessageId,
    conversationId: 'c1' as ConversationId,
    deviceId: 'd1' as DeviceId,
    role: 'user',
    content,
    createdAt: '2026-12-07T10:00:00.000Z',
  };
}

describe('Phase 2 & CS.04: Working Memory, Consolidation, Upload Parsing, Citations & Project Scope', () => {
  it('M2.1 WorkingMemoryExtractor extracts active project, goals, and session constraints', () => {
    const state = WorkingMemoryExtractor.extractFromTurns({
      conversationId: 'conv-123',
      recentMessages: [makeTurn('Working on project Victor MVP today. My goal is to ship Phase 2 RAG citations.')],
      currentQuery: 'For now, keep responses strictly under 4 bullets.',
    });

    assert.equal(state.activeProject, 'victor-mvp-today');
    assert.ok(state.activeGoals.some((g) => g.includes('ship Phase 2 RAG citations')));
    assert.ok(state.temporaryNotes.some((n) => n.includes('strictly under 4 bullets')));

    const formatted = WorkingMemoryExtractor.formatBlock(state);
    assert.ok(formatted.includes('Active Project Scope'));
    assert.ok(formatted.includes('Immediate Thread Goals'));
  });

  it('M2.4 MemoryConsolidator detects near-duplicate memories cleanly without touching distinct ones', () => {
    assert.ok(
      tokenJaccardSimilarity(
        'Owner prefers dark tactical cockpit UI styling',
        'Owner prefers dark tactical UI cockpit styling'
      ) >= 0.9
    );

    const memories: Memory[] = [
      makeMemory('m-low', 'Prefers dark tactical HUD interface', { importance: 'medium', provenance: 'inferred' }),
      makeMemory('m-high', 'Prefers dark tactical HUD interface', { importance: 'high', provenance: 'user_stated' }),
      makeMemory('m-distinct', 'Lives in Ahmedabad India', { category: 'fact', importance: 'high' }),
    ];

    const groups = MemoryConsolidator.findConsolidationGroups(memories, 0.78);
    assert.equal(groups.length, 1);
    assert.equal(groups[0].keptId, 'm-high');
    assert.deepEqual(groups[0].mergedIds, ['m-low']);
  });

  it('M2.6 parseUploadedDocument handles markdown/json text safely and rejects binary or unsupported files', () => {
    const jsonBytes = new TextEncoder().encode('{"victor":"noctis","phase":2}');
    const parsed = parseUploadedDocument({
      filename: 'architecture-spec.json',
      mimeType: 'application/json',
      bytes: jsonBytes,
    });
    assert.equal(parsed.title, 'architecture-spec');
    assert.ok(parsed.content.includes('"phase": 2'));

    assert.throws(
      () =>
        parseUploadedDocument({
          filename: 'payload.exe',
          mimeType: 'application/octet-stream',
          bytes: new Uint8Array([0x4d, 0x5a, 0x00, 0x01]),
        }),
      DocumentParseError
    );

    assert.throws(
      () =>
        parseUploadedDocument({
          filename: 'corrupt.txt',
          mimeType: 'text/plain',
          bytes: new Uint8Array([0x68, 0x69, 0x00, 0x21]),
        }),
      DocumentParseError
    );
  });

  it('M2.7 & M2.8 HybridRetriever.toCitations & project tag round-tripping preserve document metadata', () => {
    const tagRef = formatProjectSourceRef('Victor Daily MVP!');
    assert.equal(tagRef, 'project:victor-daily-mvp');
    assert.equal(parseProjectTag(tagRef), 'victor-daily-mvp');
    assert.equal(parseProjectTag('project://victor-daily-mvp/spec.md'), 'victor-daily-mvp');

    const results: KnowledgeSearchResult[] = [
      {
        chunk: {
          id: 'ch-1' as KnowledgeChunkId,
          documentId: 'doc-1' as KnowledgeDocumentId,
          ownerId: 'owner-1' as OwnerId,
          chunkIndex: 0,
          content: 'Victor enforces VTE L0 through L4 policy gates on every device capability.',
          tokenCount: 15,
          createdAt: '2026-12-07T00:00:00.000Z',
        },
        document: {
          id: 'doc-1' as KnowledgeDocumentId,
          ownerId: 'owner-1' as OwnerId,
          title: 'VTE Security Whitepaper',
          sourceUri: 'project://victor-daily-mvp/vte.md',
          mimeType: 'text/markdown',
          contentHash: 'abc123',
          chunkCount: 1,
          createdAt: '2026-12-07T00:00:00.000Z',
          updatedAt: '2026-12-07T00:00:00.000Z',
        },
        score: 0.8754,
        matchType: 'hybrid',
      },
    ];

    const citations = HybridRetriever.toCitations(results);
    assert.equal(citations.length, 1);
    assert.equal(citations[0].documentTitle, 'VTE Security Whitepaper');
    assert.equal(citations[0].score, 0.875);
    assert.equal(citations[0].matchType, 'hybrid');
  });
});
