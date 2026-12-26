# VICTOR MISSION 08 AUDIT

**Date:** 2026-12-09  
**Device:** Xiaomi Redmi Note 12 Pro+ 5G (`89o7dmivnjqwmzf6`, Android 14 / HyperOS V816)  
**Scope:** Root-cause audit of the 9 real-device findings reported from physical testing.

---

## 1. Root Causes Identified

1. **Floating Companion HTTP 401 (`VictorOverlayService` + `VicSessionManager` + `ChatRepository`)**:
   - `VicSessionManager.resolveValidAccessToken` (`apps/android/app/src/main/java/com/velmora/vic/core/SupabaseClient.kt`) did not proactively check `session.expiresAt` before sending requests.
   - When `auth.currentSessionOrNull()` was `null` in a background `Service` context (or `auth.refreshCurrentSession()` returned without updating `currentSessionOrNull()`), `resolveValidAccessToken(forceRefresh = true)` fell through to `getAccessToken(context)` and returned the **same expired token** (`refreshedToken == initialToken`), causing `ChatRepository.executeWithAuthRetry` to skip the retry and surface `HTTP 401`.
   - `ChatRepository.syncGroqKeyToBackend` also called `resolveBearerToken()` once without `executeWithAuthRetry`.
2. **Floating Companion Invisible Rendering (`WolfOverlay3DView.kt`)**:
   - `WolfOverlay3DView` mounted a `WebView` (`LAYER_TYPE_HARDWARE`, `Color.TRANSPARENT`) inside `VictorOverlayService`'s `TYPE_APPLICATION_OVERLAY` window. On HyperOS Android 14, translucent WebGL `Surface` compositing inside a service overlay fails to draw visibly while `Window #13` (`330x330`) still intercepts single-tap/double-tap gestures. `FallbackWolfCanvasView` was initialized `View.GONE` and only shown on `onModelError`/`onContextLost`.
3. **Memory Persistence Mismatch (`chat/route.ts` + `ChatRepository.kt`)**:
   - `ChatRepository.prepareMessageRequest` prepended `[CURRENT APP: ...]` / `[User Personality Directive: ...]` lines onto `message`, which broke `^remember...` anchoring in `parseExplicitMemoryCommand`.
   - `scheduleAutoMemoryExtraction` was unawaited (`void`), allowing Vercel serverless to freeze/terminate the invocation before the `memories` insert completed.
   - Live Supabase `memories` query confirmed only `{"content":"my test code","category":"instruction"}` (from `"You up?? I askedyou to remember my test code"` at `05:02:27 UTC`), while `"Orion-7"` had not persisted as a separate memory record.
4. **Device Action Responses (`chat/route.ts` + `ChatViewModel.kt` + `DeviceActionExecutor.kt`)**:
   - `chat/route.ts:779` returned `"Dispatching ${actionIntent.actionName} to your device..."` as the assistant message.
   - `ChatRepository.sendMessageStream` dropped `action`, `pendingAction`, and `approvalToken` from the SSE `done` frame.
   - `ChatViewModel` spoke `payload.response` before device execution and did not update the assistant message bubble with `execOutcome.summary`.
   - `DeviceActionExecutor.executeSetReminder` opened `CalendarContract.Events.CONTENT_URI` with only `TITLE`, omitting `EXTRA_EVENT_BEGIN_TIME`, `EXTRA_EVENT_END_TIME`, and `EVENT_TIMEZONE`.
5. **Response Latency (15–20s) & Verbose AI Tone**:
   - `chat/route.ts` called `createUserEmbeddingService` and `resolveModelRouter` sequentially, executing `loadUserApiSettings` **twice** per request.
   - `assembleIntelligenceContext` blocked every turn on `embedder.embedText(query)` (~`1,543ms` measured on `gemini-embedding-001`), even for 1–3 word greetings.
   - `ChatViewModel` re-fetched full conversation history (`loadMessages`) after every completed SSE stream.
   - `packages/core/src/personality.ts` lacked explicit 1–3 sentence brevity and anti-preamble rules.
