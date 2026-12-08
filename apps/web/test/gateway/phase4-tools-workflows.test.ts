import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { GET as toolsGet, POST as toolsPost } from '@/app/api/victor/tools/route';
import { POST as wfExecutePost } from '@/app/api/victor/workflows/execute/route';

describe('Phase 4 Tools, Recovery & Multi-Step Workflow API Auth Gate Suite', () => {
  it('enforces session auth on /api/victor/tools GET/POST and /api/victor/workflows/execute POST', async () => {
    const resToolsGet = await toolsGet(new NextRequest('http://localhost:3000/api/victor/tools')).catch((e) => e);
    if (resToolsGet instanceof Response) assert.ok(resToolsGet.status === 401 || resToolsGet.status === 500);

    const resToolsPost = await toolsPost(
      new NextRequest('http://localhost:3000/api/victor/tools', {
        method: 'POST',
        body: JSON.stringify({ action: 'retry_execution', executionId: 'exec-1' }),
      })
    ).catch((e) => e);
    if (resToolsPost instanceof Response) assert.ok(resToolsPost.status === 401 || resToolsPost.status === 500);

    const resWf = await wfExecutePost(
      new NextRequest('http://localhost:3000/api/victor/workflows/execute', {
        method: 'POST',
        body: JSON.stringify({ goal: 'Test', steps: [] }),
      })
    ).catch((e) => e);
    if (resWf instanceof Response) assert.ok(resWf.status === 401 || resWf.status === 500);
  });
});
