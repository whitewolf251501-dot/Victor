import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { NextRequest } from 'next/server';
import {
  GATEWAY_CORS_HEADERS,
  buildGatewayCorsHeaders,
  enforceRouteRateLimit,
  isCorsOriginAllowed,
} from '../src/lib/victor/gateway-core';

const DESKTOP_DIR = path.resolve(process.cwd(), '../desktop');

describe('Legacy Electron Desktop Retirement (C2)', () => {
  it('confirms obsolete apps/desktop directory has been removed', () => {
    assert.equal(fs.existsSync(DESKTOP_DIR), false);
  });
});

describe('Gateway CORS & Rate Limiting', () => {
  it('never emits wildcard Access-Control-Allow-Origin: *', () => {
    assert.equal('Access-Control-Allow-Origin' in GATEWAY_CORS_HEADERS, false);
    assert.equal(GATEWAY_CORS_HEADERS['Vary'], 'Origin');
  });

  it('allows same-origin, configured origins, and headerless native clients while rejecting untrusted origins in production', () => {
    const prevEnv = process.env.NODE_ENV;
    const prevAllowed = process.env.VICTOR_ALLOWED_ORIGINS;
    try {
      (process.env as Record<string, string | undefined>).NODE_ENV = 'production';
      process.env.VICTOR_ALLOWED_ORIGINS = 'https://victor.example.com';

      assert.equal(isCorsOriginAllowed(null, 'https://app.example.com'), true);
      assert.equal(isCorsOriginAllowed('https://app.example.com', 'https://app.example.com'), true);
      assert.equal(isCorsOriginAllowed('https://victor.example.com', 'https://app.example.com'), true);
      assert.equal(isCorsOriginAllowed('https://evil.attacker.com', 'https://app.example.com'), false);
      assert.equal(isCorsOriginAllowed('http://localhost:3000', 'https://app.example.com'), false);

      const allowedReq = new NextRequest('https://app.example.com/api/victor/chat', {
        headers: { origin: 'https://victor.example.com' },
      });
      assert.equal(
        buildGatewayCorsHeaders(allowedReq)['Access-Control-Allow-Origin'],
        'https://victor.example.com'
      );

      const blockedReq = new NextRequest('https://app.example.com/api/victor/chat', {
        headers: { origin: 'https://evil.attacker.com' },
      });
      assert.equal(
        buildGatewayCorsHeaders(blockedReq)['Access-Control-Allow-Origin'],
        undefined
      );
    } finally {
      (process.env as Record<string, string | undefined>).NODE_ENV = prevEnv;
      if (prevAllowed === undefined) delete process.env.VICTOR_ALLOWED_ORIGINS;
      else process.env.VICTOR_ALLOWED_ORIGINS = prevAllowed;
    }
  });

  it('enforces auth-aware per-user rate limits with 429 and Retry-After', () => {
    const routeKey = `test:rate:${Date.now()}`;
    const req = new NextRequest('https://app.example.com/api/victor/chat');

    assert.equal(
      enforceRouteRateLimit(req, { userId: 'user-a', routeKey, maxRequests: 2, windowMs: 60_000 }),
      null
    );
    assert.equal(
      enforceRouteRateLimit(req, { userId: 'user-a', routeKey, maxRequests: 2, windowMs: 60_000 }),
      null
    );

    const limited = enforceRouteRateLimit(req, {
      userId: 'user-a',
      routeKey,
      maxRequests: 2,
      windowMs: 60_000,
    });
    assert.ok(limited !== null);
    assert.equal(limited.status, 429);
    assert.ok(Number(limited.headers.get('Retry-After')) >= 1);
    assert.equal(limited.headers.get('X-RateLimit-Remaining'), '0');

    // Different user has independent quota
    assert.equal(
      enforceRouteRateLimit(req, { userId: 'user-b', routeKey, maxRequests: 2, windowMs: 60_000 }),
      null
    );
  });
});
