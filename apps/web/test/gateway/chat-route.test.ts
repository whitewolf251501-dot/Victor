import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { GATEWAY_CORS_HEADERS, applyCorsHeaders } from '@/lib/victor/gateway-core';
import { GET as gatewayGet, OPTIONS as gatewayOptions } from '@/app/api/victor/gateway/route';
import { OPTIONS as chatOptions } from '@/app/api/victor/chat/route';

describe('M1.1 Gateway CORS & Endpoint Metadata Suite', () => {
  it('applies standard CORS headers consistently across responses without wildcard *', () => {
    const req = new NextRequest('https://victor.example.com/api/victor/gateway', {
      headers: { origin: 'https://victor.example.com' },
    });
    const headers = applyCorsHeaders(new Headers(), req);
    assert.equal(headers.get('Access-Control-Allow-Origin'), 'https://victor.example.com');
    assert.equal(headers.get('Access-Control-Allow-Methods'), 'GET, POST, OPTIONS');
    assert.equal(headers.get('Access-Control-Allow-Headers'), 'Content-Type, Authorization');
    assert.equal(headers.get('Vary'), 'Origin');
    assert.equal('Access-Control-Allow-Origin' in GATEWAY_CORS_HEADERS, false);
  });

  it('serves OPTIONS preflight cleanly on /api/victor/chat and /api/victor/gateway', async () => {
    const chatReq = new NextRequest('https://victor.example.com/api/victor/chat', {
      headers: { origin: 'https://victor.example.com' },
    });
    const chatRes = await chatOptions(chatReq);
    assert.equal(chatRes.status, 200);
    assert.equal(chatRes.headers.get('Access-Control-Allow-Origin'), 'https://victor.example.com');

    const gwReq = new NextRequest('https://victor.example.com/api/victor/gateway', {
      headers: { origin: 'https://victor.example.com' },
    });
    const gwRes = await gatewayOptions(gwReq);
    assert.equal(gwRes.status, 200);
    assert.equal(gwRes.headers.get('Access-Control-Allow-Methods'), 'GET, POST, OPTIONS');
  });

  it('exposes accurate non-secret status metadata on GET /api/victor/gateway', async () => {
    const req = new NextRequest('https://victor.example.com/api/victor/gateway', {
      headers: { origin: 'https://victor.example.com' },
    });
    const res = await gatewayGet(req);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('Access-Control-Allow-Origin'), 'https://victor.example.com');
    const body = (await res.json()) as Record<string, unknown>;
    assert.equal(body.status, 'ONLINE');
    assert.equal(body.authoritativeRoute, '/api/victor/chat');
    assert.equal(body.requiresAuth, true);
    assert.deepEqual(body.supportedTransports, ['json', 'sse']);
  });
});
