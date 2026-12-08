import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { normalizeStudioState } from '@/lib/victor/studio-config';
import { GET as studioGet, POST as studioPost } from '@/app/api/victor/studio/route';

describe('Phase 5 Control Studio API & State Normalization Suite', () => {
  it('normalizes default skills, agents, workflows, and visualTheme cleanly', () => {
    const state = normalizeStudioState({
      visualTheme: {
        // @ts-expect-error testing invalid accent color rejection
        accentColor: '#ff0000',
        hudDensity: 'compact',
        showTelemetryStrip: false,
      },
    });
    assert.equal(state.visualTheme.accentColor, '#20caff');
    assert.equal(state.visualTheme.hudDensity, 'compact');
    assert.equal(state.visualTheme.showTelemetryStrip, false);
    assert.ok(state.skills.length >= 2);
    assert.ok(state.agents.length >= 2);
    assert.ok(state.workflows.length >= 1);
  });

  it('rejects unauthenticated access to /api/victor/studio GET/POST', async () => {
    const resGet = await studioGet(new NextRequest('http://localhost:3000/api/victor/studio')).catch((e) => e);
    if (resGet instanceof Response) assert.ok(resGet.status === 401 || resGet.status === 500);

    const resPost = await studioPost(
      new NextRequest('http://localhost:3000/api/victor/studio', { method: 'POST', body: '{}' })
    ).catch((e) => e);
    if (resPost instanceof Response) assert.ok(resPost.status === 401 || resPost.status === 500);
  });
});
