import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizePreferencesContract,
  normalizePromptConfiguration,
  type Message,
  type MessageId,
  type ConversationId,
  type DeviceId,
  type ConversationSummary,
  type ConversationSummaryId,
  type OwnerId,
} from '@victor/shared';
import { buildSystemPrompt } from '../../src/personality';
import { ConversationSummarizer } from '../../src/conversation/conversation-summarizer';

function makeMessage(idx: number, content: string): Message {
  return {
    id: `00000000-0000-4000-8000-${String(idx).padStart(12, '0')}` as MessageId,
    conversationId: '00000000-0000-4000-8000-000000000099' as ConversationId,
    deviceId: '00000000-0000-4000-8000-000000000001' as DeviceId,
    role: idx % 2 === 0 ? 'user' : 'assistant',
    content,
    createdAt: new Date(1700000000000 + idx * 1000).toISOString(),
  };
}

describe('CS.01-CS.03 & M1.4/M1.6/M1.7: Configuration Contracts, Personality & Continuity', () => {
  it('normalizes preferences & clamps out-of-range numeric and string inputs', () => {
    const oversized = 'x'.repeat(2000);
    const prefs = normalizePreferencesContract({
      voiceRate: 9.0,
      voicePitch: 0.1,
      companionScale: 5.0,
      experienceMode: 'advanced',
      personality: {
        tonePreset: 'razor_sharp',
        activeLanguageBlend: 'gujarati_blend',
        conciseResponses: false,
        customInstructions: `  ${oversized}  `,
      },
    });

    assert.equal(prefs.voiceRate, 2.0);
    assert.equal(prefs.voicePitch, 0.5);
    assert.equal(prefs.companionScale, 1.8);
    assert.equal(prefs.experienceMode, 'advanced');
    assert.equal(prefs.personality.tonePreset, 'razor_sharp');
    assert.equal(prefs.personality.activeLanguageBlend, 'gujarati_blend');
    assert.equal(prefs.personality.conciseResponses, false);
    assert.equal(prefs.personality.customInstructions.length, 1500);
  });

  it('rejects invalid enums in normalizePromptConfiguration and falls back safely', () => {
    const normalized = normalizePromptConfiguration({
      // @ts-expect-error testing untrusted runtime input
      tonePreset: 'invalid_preset',
      // @ts-expect-error testing untrusted runtime input
      activeLanguageBlend: 'unknown_lang',
    });

    assert.equal(normalized.tonePreset, 'tactical');
    assert.equal(normalized.activeLanguageBlend, 'hinglish');
  });

  it('buildSystemPrompt injects configured personality while preserving VTE strict invariants', () => {
    const prompt = buildSystemPrompt({
      ownerName: 'Shlok',
      deviceType: 'android',
      memories: 'Owner prefers concise builds.',
      promptConfig: {
        tonePreset: 'minimal',
        activeLanguageBlend: 'english',
        conciseResponses: true,
        customInstructions: 'Always summarize APK byte count first.',
      },
    });

    assert.ok(prompt.includes('Configured Tone (minimal)'));
    assert.ok(prompt.includes('clean, natural English'));
    assert.ok(prompt.includes('Strict Invariants (Non-Negotiable)'));
    assert.ok(prompt.includes('Authority Levels (L0-L4)'));
    assert.ok(prompt.includes('Always summarize APK byte count first.'));
    assert.ok(prompt.includes('Owner Name: Shlok'));
  });

  it('ConversationSummarizer generates valid UUID summary IDs and evaluates checkpoint threshold accurately', () => {
    const messages = Array.from({ length: 18 }, (_, i) =>
      makeMessage(i + 1, i === 0 ? 'We decided to deploy to Vercel first. Todo: run build check.' : `Turn ${i + 1} content`)
    );

    const summary = ConversationSummarizer.summarizeMessages(
      '00000000-0000-4000-8000-000000000099',
      '00000000-0000-4000-8000-000000000010',
      messages
    );

    assert.match(summary.id, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
    assert.ok(summary.keyDecisions.length >= 1);
    assert.ok(summary.openTasks.length >= 1);

    assert.equal(
      ConversationSummarizer.shouldCheckpointSummary({
        totalMessages: 18,
        latestSummary: null,
        latestMessages: messages,
      }),
      true
    );

    const freshSummary: ConversationSummary = {
      id: summary.id as ConversationSummaryId,
      conversationId: summary.conversationId,
      ownerId: summary.ownerId as OwnerId,
      summary: summary.summary,
      keyDecisions: summary.keyDecisions,
      openTasks: summary.openTasks,
      toMessageId: messages[messages.length - 1].id,
      createdAt: new Date().toISOString(),
    };

    assert.equal(
      ConversationSummarizer.shouldCheckpointSummary({
        totalMessages: 18,
        latestSummary: freshSummary,
        latestMessages: messages,
      }),
      false
    );
  });
});
