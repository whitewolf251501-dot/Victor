# VICTOR PERFORMANCE REPORT

**Date:** 2026-12-09  
**Baseline Measured Latency:**
- `gemini-3.5-flash` direct generation: `2,848 ms`
- `gemini-embedding-001` direct embedding: `1,543 ms`
- Observed end-to-end Android turn before Mission 08: ~`15,000–20,000 ms`

---

## 1. Eliminated Bottlenecks

| Bottleneck | Before | After (Code-Level) |
|---|---|---|
| `user_api_settings` DB query | 2 sequential queries (`createUserEmbeddingService` + `resolveModelRouter`) | **1 query** via `resolveUserIntelligenceDeps` |
| Query embedding (`gemini-embedding-001`) | Blocking (`~1,543 ms`) on **every** message | **Skipped** for short turns (`<= 3` words); **1,200 ms** timeout cap on longer turns |
| Post-stream Android history refetch | `loadMessages(resolvedConvId)` HTTP round-trip after every `sendMessageStream` | **Eliminated** (streamed message already in `_uiState.messages`) |
| Prompt verbosity | Open-ended paragraph responses increasing generation token count | **1–3 crisp sentences** default in `personality.ts` |

---

## 2. Live Hosted Before/After Status

- **Before:** Measured on Redmi Note 12 Pro+ 5G against `https://web-kappa-three-yxcipefm7j.vercel.app` (~15–20s).
- **After:** Local workspace build/tests verified; **live hosted end-to-end re-timing is pending** deployment of the updated backend to Vercel (not deployed per no-deploy-without-authorization rule).
