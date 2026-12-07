# VICTOR NOCTIS — CANONICAL TECHNICAL ARCHITECTURE

**Last Updated:** 2026-12-07  
**Workspace Root:** `D:\Victor`  
**Architectural Invariant:** One unified `@victor/core` + `@victor/shared` intelligence, memory, capability, and VTE boundary shared across Living Companion, Command Centre, and Victor Control Studio.

---

## 1. Three Connected Environments

| Environment | Primary Surfaces | Shared Core Integration |
|---|---|---|
| **A. Living Companion** | Android floating overlay (`VictorOverlayService`, `WolfOverlay3DView`), Android Default Assistant (`VictorVoiceInteractionService`, `VictorVoiceInteractionSessionService`), Web 3D Wolf (`Wolf3DCompanion`, `VictorWolf`), Offline Wake Word (`WakeWordEngine` + Vosk), Voice I/O (`VoiceInputManager`, `VoiceOutputManager`) | Calls `/api/victor/chat`, `/api/victor/tools/receipt`, `/api/victor/conversations` via Bearer JWT (`ChatRepository.kt`, `gateway-core.ts`) |
| **B. Command Centre** | Web `/chat`, `/dashboard` (12 operational tabs), `/memories`, `/settings`; Android `ChatScreen`, `MemoriesScreen`, `ControlDeckScreen` (landscape WebView embedding `/dashboard`) | Calls `/api/victor/*`, `/api/settings/*`, `/api/devices*`, `/api/plans`, `/api/tasks` backed by `@victor/core` and Supabase Postgres |
| **C. Victor Control Studio** | Foundations in parallel (`CS.01`–`CS.06`), full UI completed in Phase 5 | Must operate directly on shared `@victor/core` configuration, `user_api_settings`, `user_metadata` preferences, `prompts`, `memories`, `knowledge_documents`, `capabilities`, `plans` |

---

## 2. Eight Underlying Systems (Preserved)

1. **System 01 — Interaction & Input Processing:** `IntentClassifier`, `VoiceInputManager`, Web `useVoiceInput`, `VictorVoiceInteractionService`, `VictorOverlayService`
2. **System 02 — Intelligence Core:** `ModelRouter`, `GeminiProvider` (default `gemini-3.5-flash`), `OpenAICompatibleProvider` (Groq/OpenAI/Together/Mistral), `personality.ts`
3. **System 03 — Memory System:** `MemoryManager`, `memory-retriever.ts`, `MemoryExtractor`, Supabase `memories` table + `SecretSanitizer`
4. **System 04 — Knowledge System:** `KnowledgeIngestor` (SHA-256 dedup, 500-char chunking), `MultiProviderEmbeddingService` (`gemini-embedding-001` / OpenAI), `HybridRetriever` (keyword + cosine over `double precision[]`), `web-search.adapter.ts`
5. **System 05 — Capability & Tool Fabric:** `CapabilityRegistry`, `BUILTIN_CAPABILITIES` (25 capabilities L0–L4), `BUILTIN_ADAPTERS` (11 server adapters), `CapabilityInvoker`, `SchemaValidator`, Android `DeviceActionExecutor` (9 device capabilities)
6. **System 06 — Victor Trust & Execution Engine (VTE):** `AuthorityEngine`, `ApprovalManager` (SHA-256 `payloadHash`, 300s TTL, atomic conditional `consumed_at`), `IdempotencyManager`, `ExecutionStateMachine`, `ResultVerifier`, `SecretSanitizer`, `LocalAgentAuthenticator`
7. **System 07 — Shared Infrastructure:** Supabase Auth (cookie + Bearer JWT via `authenticateRequest()`), Postgres + RLS, `devices`, `device_pairing_requests`, `device_sessions`, `user_api_settings`, `conversations`, `messages`, `conversation_summaries`, `tasks`, `plans`, `plan_steps`
8. **System 08 — Output & Response:** `CompanionStateController`, `Wolf3DScene` / `VictorWolf` / `WolfOverlay3DView` + `retargeted_animations.glb` (1,457 vertices, 66 joints, 178 animations), `VoiceOutputManager`, Web `useVoiceOutput`, PWA offline service worker (`sw.js`)

---

## 3. Canonical Data & Execution Flow

1. **Client Request** (Web cookie or Android Bearer JWT) arrives at `middleware.ts` -> `/api/victor/chat` (or `/api/victor/gateway` CORS proxy).
2. **Authentication** resolves `user` via `authenticateRequest(request, supabase)` and builds `IdentityContext`.
3. **Directive Routing:**
   - Explicit L3 confirmation/denial -> `AuthorityEngine.confirmApproval()` + atomic `ApprovalManager.consumeApproval()` -> server `CapabilityInvoker` or signed Android `ActionPayload` envelope -> `/api/victor/tools/receipt` verification.
   - Explicit memory commands (`remember`, `forget`, `what do you remember`, `correct`) -> `MemoryManager` CRUD.
   - Action intents -> `AuthorityEngine.evaluateOperation()` -> L4 denied, L3 staged in `pending_approvals` (`pendingAction` + `approvalToken`), L0–L2 executed or dispatched.
   - Conversational / vision queries -> `resolveModelRouter()` -> `assembleIntelligenceContext()` (`HybridRetriever` memories + knowledge + `ConversationManager` summary + `ContextAssembler` budget) -> `ModelRouter` (non-streaming JSON or SSE stream) -> `persistMessageSafe()` -> async `extractMemoriesFromMessage()`.
