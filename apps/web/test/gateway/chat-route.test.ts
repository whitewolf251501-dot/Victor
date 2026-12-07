import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { GATEWAY_CORS_HEADERS, applyCorsHeaders } from '@/lib/victor/gateway-core';
import { GET as gatewayGet, OPTIONS as gatewayOptions } from '@/app/api/victor/gateway/route';
import { OPTIONS as chatOptions } from '@/app/api/victor/chat/route';

describe('M1.1 Gateway CORS & Endpoint Metadata Suite', () => {
  it('applies standard CORS headers consistently across responses', () => {
    const headers = applyCorsHeaders(new Headers());
    assert.equal(headers.get('Access-Control-Allow-Origin'), '*');
    assert.equal(headers.get('Access-Control-Allow-Methods'), 'GET, POST, OPTIONS');
    assert.equal(headers.get('Access-Control-Allow-Headers'), 'Content-Type, Authorization');
    assert.deepEqual(Object.keys(GATEWAY_CORS_HEADERS).length, 3);
  });

  it('serves OPTIONS preflight cleanly on /api/victor/chat and /api/victor/gateway', async () => {
    const chatRes = await chatOptions();
    assert.equal(chatRes.status, 200);
    assert.equal(chatRes.headers.get('Access-Control-Allow-Origin'), '*');

    const gwRes = await gatewayOptions();
    assert.equal(gwRes.status, 200);
    assert.equal(gwRes.headers.get('Access-Control-Allow-Methods'), 'GET, POST, OPTIONS');
  });

  it('exposes accurate non-secret status metadata on GET /api/victor/gateway', async () => {
    const res = await gatewayGet();
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('Access-Control-Allow-Origin'), '*');
    const body = (await res.json()) as Record<string, unknown>;
    assert.equal(body.status, 'ONLINE');
    assert.equal(body.authoritativeRoute, '/api/victor/chat');
    assert.equal(body.requiresAuth, true);
    assert.deepEqual(body.supportedTransports, ['json', 'sse']);
  });
});
