import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { BUILTIN_ADAPTERS, BUILTIN_CAPABILITIES } from '@victor/core';
import { DEVICE_EXECUTION_CAPABILITIES as CANONICAL_DEVICE_CAPS } from '../src/lib/victor/device-capabilities';
import {
  DEVICE_EXECUTION_CAPABILITIES as ORCH_DEVICE_CAPS,
  selectToolDeclarationsForMessages,
} from '../src/lib/victor/tool-orchestrator';
import { executeRegisteredSkill } from '../src/lib/victor/skill-engine';
import type { Message } from '@victor/shared';

describe('Checkpoint 3 Regression & Parity Suite', () => {
  it('BIG-04: DEVICE_EXECUTION_CAPABILITIES is a single canonical 24-entry reference', () => {
    assert.strictEqual(ORCH_DEVICE_CAPS, CANONICAL_DEVICE_CAPS);
    assert.equal(CANONICAL_DEVICE_CAPS.size, 24);
  });

  it('BIG-01/02/03 & RED-08: Capability registry parity, vic.memory.update adapter, and no duplicate vic.message.draft', () => {
    const capMap = new Map(BUILTIN_CAPABILITIES.map((c) => [c.id, c]));
    assert.ok(capMap.has('vic.task.list' as any));
    assert.ok(capMap.has('vic.task.update' as any));
    assert.ok(capMap.has('vic.task.complete' as any));
    assert.ok(capMap.has('vic.task.create' as any));
    assert.ok(capMap.has('vic.knowledge.search' as any));
    assert.ok(capMap.has('vic.knowledge.ingest' as any));
    assert.ok(capMap.has('vic.skill.execute' as any));
    assert.equal(capMap.get('vic.terminal.execute' as any)?.status, 'disabled');
    assert.equal(capMap.get('vic.system.reboot' as any)?.status, 'disabled');

    const memUpdateAdapters = BUILTIN_ADAPTERS.filter((a) => a.capabilityId === 'vic.memory.update');
    assert.equal(memUpdateAdapters.length, 1);

    const draftAdapters = BUILTIN_ADAPTERS.filter((a) => a.capabilityId === 'vic.message.draft');
    assert.equal(draftAdapters.length, 1);
  });

  it('PERF-03: selectToolDeclarationsForMessages prunes focused turns and falls back on ambiguous turns', () => {
    const sampleDecls = [
      { name: 'vic_web_search', description: 'search', parameters: { type: 'object', properties: {} } },
      { name: 'vic_memory_write', description: 'mem', parameters: { type: 'object', properties: {} } },
      { name: 'vic_alarm_set', description: 'alarm', parameters: { type: 'object', properties: {} } },
      { name: 'vic_email_send', description: 'email', parameters: { type: 'object', properties: {} } },
    ] as any[];

    const msg = (content: string): Message[] => [
      { id: 'm1' as any, conversationId: 'c1' as any, deviceId: null as any, role: 'user', content, sequenceNumber: 1, createdAt: '' },
    ];

    const webOnly = selectToolDeclarationsForMessages(msg('search latest news about AI'), sampleDecls);
    assert.deepEqual(webOnly.map((d) => d.name), ['vic_web_search']);

    const memOnly = selectToolDeclarationsForMessages(msg('remember that I prefer dark mode'), sampleDecls);
    assert.deepEqual(memOnly.map((d) => d.name), ['vic_memory_write']);

    const ambiguous = selectToolDeclarationsForMessages(msg('hey what do you think?'), sampleDecls);
    assert.equal(ambiguous.length, sampleDecls.length);
  });

  it('CRIT-01: email-composer never returns fake completed status even when RESEND_API_KEY is set', async () => {
    const prev = process.env.RESEND_API_KEY;
    process.env.RESEND_API_KEY = 'test-fake-key-for-guard-check';
    try {
      const res = await executeRegisteredSkill({
        skillName: 'email-composer',
        recipient: 'owner@example.com',
        subject: 'Hello',
        approvalToken: 'tok-123',
      });
      assert.equal(res.ok, false);
      assert.equal(res.status, 'blocked');
    } finally {
      if (prev === undefined) delete process.env.RESEND_API_KEY;
      else process.env.RESEND_API_KEY = prev;
    }
  });
});
