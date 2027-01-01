# CHECKPOINT 5 — GATEWAY REMEDIATION (PROPOSED DIFF)

**Status:** **PROPOSED — NOT APPLIED** (awaiting owner approval).

## 1. Root Cause Confirmed
- Live probe in Checkpoint 4: `GET https://web-kappa-three-yxcipefm7j.vercel.app/api/victor/gateway` returned **HTTP 401**.
- `apps/web/src/middleware.ts:61-65` exempts only `/login`, `/setup`, `/api/auth`, and `POST /api/devices/pair`. It does **not** exempt `GET` (or CORS preflight `OPTIONS`) on `/api/victor/gateway`.
- Inspection of `apps/web/src/app/api/victor/gateway/route.ts:12-59`:
  - `GET` returns **only** static non-secret metadata: `{ name, version, status, authoritativeRoute, requiresAuth: true, supportedTransports }` and enforces `enforceRouteRateLimit` (60 req/min).
  - `OPTIONS` validates CORS origins against `isCorsOriginAllowed()` and returns `{ status: 'ok' }` (or `403` for disallowed origins).
  - `POST` delegates directly to `chatPost(request)` in `apps/web/src/app/api/victor/chat/route.ts`, which independently enforces `authenticateRequest()` (`401` if missing/invalid session or Bearer JWT).

## 2. Exact Proposed Diff (`apps/web/src/middleware.ts`)

```diff
   const isPublicRoute =
     pathname === '/login' ||
     pathname === '/setup' ||
     pathname.startsWith('/api/auth') ||
-    (pathname === '/api/devices/pair' && request.method === 'POST');
+    (pathname === '/api/devices/pair' && request.method === 'POST') ||
+    (pathname === '/api/victor/gateway' &&
+      (request.method === 'GET' || request.method === 'OPTIONS'));
```

## 3. Security Implications
- **Secrets exposed?** **None.** `GET` returns hardcoded non-secret metadata only.
- **Privileged ops exposed?** **None.** `POST`, `PUT`, `PATCH`, `DELETE` remain **blocked** in `middleware.ts` AND `POST` retains its own `authenticateRequest()` check inside `chatPost`.
- **Abuse/DoS protection?** `GET` already enforces `60 req/min` rate limiting via `enforceRouteRateLimit`.
- **Existing tests:** Preserves `M1.1 Gateway CORS & Endpoint Metadata Suite` expectations.
