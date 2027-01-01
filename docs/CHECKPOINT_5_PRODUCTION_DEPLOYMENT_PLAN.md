# CHECKPOINT 5 — PRODUCTION DEPLOYMENT & SMOKE-TEST PLAN

**Status:** **PROPOSED — NOT DEPLOYED** (awaiting owner approval).  
**Target Vercel Project:** `web` (`prj_ku1SQcGcZF0exQwM37XAsdcZ83mo`, Node `24.x`, `https://web-kappa-three-yxcipefm7j.vercel.app`)

## 1. Pre-Deployment Checklist
1. Apply approved `middleware.ts` diff ([CHECKPOINT_5_GATEWAY_REMEDIATION.md](CHECKPOINT_5_GATEWAY_REMEDIATION.md)) and `setup/page.tsx:608` diff ([CHECKPOINT_5_ROUTING_REMEDIATION.md](CHECKPOINT_5_ROUTING_REMEDIATION.md)).
2. Re-run locally: `npm run type-check`, `npm run test`, `npm run build` — require exit `0` on all three.
3. Confirm required env vars from `.env.example` are configured in Vercel (**Settings → Environment Variables**): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `VICTOR_CREDENTIAL_KEY`, plus optional `GROQ_API_KEY`, `BRAVE_SEARCH_API_KEY`, `RESEND_API_KEY`, `EMAIL_WEBHOOK_URL`.
4. Commit clean branch/changeset (do NOT commit `.env.local` or unintended files) and deploy via Vercel Git push or `vercel --prod`.

## 2. Ten-Point Production Smoke-Test Sequence
| # | Check | Request / Action | Expected Pass Result |
|---:|---|---|---|
| 1 | **Gateway endpoint** | `GET /api/victor/gateway` (unauth) | `HTTP 200` with `{ status: "ONLINE", requiresAuth: true }`, zero secrets |
| 2 | **Configuration endpoint** | `GET /api/victor/config` (auth vs unauth) | Unauth: `401`. Auth: `200` with `version`, 17 config sections, `immutablePolicies`, `roadmap2Activated: false` |
| 3 | **Chat endpoint** | `POST /api/victor/chat` (auth vs unauth) | Unauth: `401`. Auth: real reply + incremental SSE chunks on casual greeting |
| 4 | **Command interface** | Browser open `/command` (auth) | Loads cleanly, URL `?ws=&m=` updates, `TopBar` badge shows `Online`, zero console errors |
| 5 | **Authentication** | Owner login, screen lock, unlock, logout | HttpOnly cookie issued; locked screen blocks `/api/*`; logout clears session |
| 6 | **LLM inference** | Send real question in Chat | Genuine response from configured Gemini/Groq model within timeout (no fallback loop) |
| 7 | **Memory persistence** | `remember ...` → reload → query → `forget ...` | Save verified in DB; `forget` triggers **L3 approval prompt** (does not bypass!) |
| 8 | **Tool execution** | Run `vic.web.search` (if Brave set) & Workflows `"Run workflow"` | Real output / receipt verification; zero fake `ok: true` completions |
| 9 | **Error handling** | Offline test / invalid doc ID / bad JSON | `sw.js` returns `503` offline; UI shows real error message (never infinite `"Loading…"`) |
| 10 | **Production security** | Check response headers, OAuth `next=//evil.com`, SSRF `base_url=http://127.0.0.1` | `X-Frame-Options: DENY`, `nosniff`, open redirect blocked, SSRF rejected `400` |

## 3. Rollback Plan
In Vercel Dashboard (**Deployments**), promote the previous known-good deployment instantly (zero DB mutation required for web rollback).
