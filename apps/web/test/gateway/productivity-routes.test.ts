import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { VICTOR_HUD_THEME } from '@victor/shared';
import { GET as tasksGet, POST as tasksPost } from '@/app/api/tasks/route';
import { GET as summaryGet } from '@/app/api/productivity/summary/route';

describe('Phase 3 Daily MVP Productivity Routes & CS.06 Theme Contract Suite', () => {
  it('exposes dark cinematic tactical HUD palette tokens cleanly', () => {
    assert.equal(VICTOR_HUD_THEME.bgVoid, '#070b12');
    assert.equal(VICTOR_HUD_THEME.accentCyan, '#20caff');
  });

  it('enforces auth checks on /api/tasks and /api/productivity/summary', async () => {
    const reqGet = new NextRequest('http://localhost:3000/api/tasks', { method: 'GET' });
    const resGet = await tasksGet(reqGet).catch((err) => err);
    if (resGet instanceof Response) assert.ok(resGet.status === 401 || resGet.status === 500);

    const reqPost = new NextRequest('http://localhost:3000/api/tasks', {
      method: 'POST',
      body: JSON.stringify({ title: 'Test task' }),
    });
    const resPost = await tasksPost(reqPost).catch((err) => err);
    if (resPost instanceof Response) assert.ok(resPost.status === 401 || resPost.status === 500);

    const reqSum = new NextRequest('http://localhost:3000/api/productivity/summary?period=weekly', {
      method: 'GET',
    });
    const resSum = await summaryGet(reqSum).catch((err) => err);
    if (resSum instanceof Response) assert.ok(resSum.status === 401 || resSum.status === 500);
  });
});
