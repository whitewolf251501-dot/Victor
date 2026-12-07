import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseSseChunkBuffer } from '@/lib/victor/sse-client';

describe('M1.3 Web SSE Stream Frame Parser Suite', () => {
  it('parses chunked SSE frames and preserves incomplete trailing lines', () => {
    const firstRead = parseSseChunkBuffer(
      'data: {"chunk":"Wolf "}\n\ndata: {"chunk":"online'
    );
    assert.equal(firstRead.frames.length, 1);
    assert.equal(firstRead.frames[0].chunk, 'Wolf ');
    assert.equal(firstRead.remainder, 'data: {"chunk":"online');

    const secondRead = parseSseChunkBuffer(
      `${firstRead.remainder}."}\n\ndata: {"done":true,"response":"Wolf online.","conversationId":"c-1","messageId":"m-2"}\n\n`
    );
    assert.equal(secondRead.frames.length, 2);
    assert.equal(secondRead.frames[0].chunk, 'online.');
    assert.equal(secondRead.frames[1].done, true);
    assert.equal(secondRead.frames[1].conversationId, 'c-1');
    assert.equal(secondRead.frames[1].messageId, 'm-2');
    assert.equal(secondRead.remainder, '');
  });

  it('skips [DONE] sentinels and parses error frames cleanly', () => {
    const res = parseSseChunkBuffer(
      'data: [DONE]\n\ndata: {"error":"No AI key","requiresSetup":true}\n\n'
    );
    assert.equal(res.frames.length, 1);
    assert.equal(res.frames[0].error, 'No AI key');
    assert.equal(res.frames[0].requiresSetup, true);
  });
});
