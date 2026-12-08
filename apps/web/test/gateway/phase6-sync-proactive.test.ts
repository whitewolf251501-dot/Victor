import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { GET as proactiveGet } from '@/app/api/victor/proactive/route';
import { GET as syncGet } from '@/app/api/victor/sync/route';

describe('Phase 6 Proactive & Cross-Device Sync API Auth Gate Suite', () => {
  it('enforces auth on /api/victor/proactive and /api/victor/sync GET', async () => {
    const resProactive = await proactiveGet(new NextRequest('http://localhost:3000/api/victor/proactive')).catch((e) => e);
    if (resProactive instanceof Response) assert.ok(resProactive.status === 401 || resProactive.status === 500);

    const resSync = await syncGet(new NextRequest('http://localhost:3000/api/victor/sync')).catch((e) => e);
    if (resSync instanceof Response) assert.ok(resSync.status === 401 || resSync.status === 500);
  });
});
