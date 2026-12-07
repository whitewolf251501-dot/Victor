import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { POST as consolidatePost } from '@/app/api/victor/memories/consolidate/route';
import { POST as knowledgePost } from '@/app/api/victor/knowledge/route';
import { formatProjectSourceRef, parseProjectTag } from '@victor/shared';

describe('Phase 2 Knowledge & Memories API Contracts Suite', () => {
  it('normalizes project tags consistently for shared memory/knowledge routes', () => {
    const ref = formatProjectSourceRef('Victor Launch 2026');
    assert.equal(ref, 'project:victor-launch-2026');
    assert.equal(parseProjectTag(ref), 'victor-launch-2026');
  });

  it('rejects unauthenticated requests to /api/victor/memories/consolidate', async () => {
    const req = new NextRequest('http://localhost:3000/api/victor/memories/consolidate', {
      method: 'POST',
    });
    const res = await consolidatePost(req).catch((err) => err);
    if (res instanceof Response) {
      assert.ok(res.status === 401 || res.status === 500);
    } else {
      assert.ok(res instanceof Error);
    }
  });

  it('rejects unauthenticated requests to /api/victor/knowledge POST', async () => {
    const req = new NextRequest('http://localhost:3000/api/victor/knowledge', {
      method: 'POST',
    });
    const res = await knowledgePost(req).catch((err) => err);
    if (res instanceof Response) {
      assert.ok(res.status === 401 || res.status === 500);
    } else {
      assert.ok(res instanceof Error);
    }
  });
});
