# VICTOR — MASTER SPRINT EXECUTION PLAN
## Ten Missions · Four Phases · Android-First Living AI Companion

**Document type:** Master implementation and audit instruction pack  
**Project:** Victor / Victor Noctis / Velmora Intelligence Commander  
**Execution model:** One controlled sprint, executed sequentially mission-by-mission  
**Primary target:** Android phone — Redmi Note 12 Pro+ 5G, Android 14  
**Primary experience:** Persistent floating animated wolf companion + voice-first assistant + mobile-landscape control dashboard  
**Status:** Architecture and scope baseline for the sprint

---

# 0. HOW TO USE THIS DOCUMENT

This file contains the master context and ten detailed, copy-ready Master CRISP prompts.

Give the coding agent **one mission prompt at a time**. Do not ask it to execute all ten missions in one uncontrolled operation. The missions form one sprint, but each has a checkpoint, evidence package, and handover.

Recommended sequence:

1. Give the agent the **Global Project Context & Rules**.
2. Execute Mission 0 and review its audit report.
3. Execute Missions 1–9 in order, one at a time.
4. After each mission, inspect the evidence and approve the handover before proceeding.
5. Run Mission 9 only after the preceding missions have passed their acceptance gates.

The agent must work against the actual checked-out project/repository. It must not assume that an earlier audit, report, branch, APK, or ZIP represents the latest state.

## Important workspace instruction

The owner will add the newer animated GLB asset to the project/workspace. **Do not assume its filename or location.** During Mission 0, search the complete accessible project/workspace for GLB/GLTF assets, identify the newest intended Victor character asset, inspect it, and record its exact path, size, format, mesh/skin structure, animation names/counts, dependencies, and compatibility. If multiple candidates exist, report them and ask the owner to identify the intended one rather than silently selecting an uncertain asset.

The project also contains a newer, unfinished dashboard. **Treat that dashboard as an existing product asset to audit and improve, not as something to discard and replace.** Discover its actual location and implementation during Mission 0. Preserve working UI, data flows, components, routes, and backend integrations. Extend missing sections and repair broken wiring. The target is a **mobile landscape dashboard on the phone**, not a laptop-first web dashboard. The web application may remain a development/admin surface if it already exists, but the primary user-facing control centre for this sprint is the Android phone's landscape experience.

---

# 1. PRODUCT VISION — NON-NEGOTIABLE

Victor is not a conventional chatbot with a decorative wolf avatar. Victor is one personal, voice-first AI companion and operating system with:

- A living animated wolf companion that can float over normal Android app usage.
- A natural voice and text conversation experience.
- A shared intelligence core used by the overlay, dashboard, chat, and tools.
- Real conversational continuity and searchable previous conversations.
- Real persistent memory and knowledge retrieval.
- A real tool/capability execution engine connected to authorised actions.
- A secure access and approval model.
- A mobile-landscape dashboard that exposes and manages actual backend capabilities.
- Diagnostics and controlled maintenance workflows so the owner and Victor can manage updates together.

## 1.1 The intended daily experience

1. The user unlocks the phone and Victor can appear as a small floating companion.
2. Victor can remain visible while the user uses other apps, subject to Android overlay and system restrictions.
3. Victor can be hidden and shown on demand. The user can drag and reposition him.
4. Victor has believable character states: sleeping, idle, blinking, waking, listening, thinking, speaking, walking/playing where appropriate, eating/consuming where supported by the asset, and reacting to events.
5. A single tap wakes Victor and opens quick actions.
6. A double tap opens the full Victor dashboard.
7. A long press allows repositioning/dragging without accidentally triggering other gestures.
8. The user can start a conversation by tapping or using an optional hands-free wake-word mode.
9. The user can speak naturally: ask questions, search, open supported apps, draft messages/emails, create prompts, retrieve prior discussions, manage tasks, and invoke other authorised tools.
10. Victor uses the same identity, conversation context, memory, knowledge, tool registry, permissions, and settings from every interface.
11. Victor explains what it did, what it could not do, and why. It never reports an action as successful unless execution was actually verified.
12. Double-tap dashboard provides access to all implemented and available system capabilities, not just a decorative overview.

## 1.2 Core interaction decisions — LOCKED

| Area | Decision |
|---|---|
| Companion presence | Persistent floating companion, with optional hide/show |
| Overlay behaviour | Draggable, repositionable, non-intrusive, recoverable after permitted process/device events |
| Voice | Tap-to-talk plus optional hands-free wake-word mode |
| Action policy | Safe actions may execute directly; external or sensitive actions require approval |
| Primary device | Android phone first |
| Dashboard | Mobile landscape phone dashboard |
| Character | Owner-supplied animated GLB, discovered in workspace |
| Existing dashboard | Audit, preserve, improve, and extend; do not casually replace |
| Backend | Audit and repair existing implementation; preserve working functionality |
| Future devices | Design modularly for future expansion, but do not implement laptop/TV/watch/glasses clients in this sprint |
| Updates | Owner and Victor should be able to diagnose, prepare, review, and manage updates through controlled workflows |

## 1.3 Architecture principle

**One Victor, multiple interfaces, one shared intelligence and data layer.**

The following are interfaces to the same system, not separate assistants:

- Floating companion / overlay
- Voice interaction
- Mobile-landscape dashboard
- Chat and conversation history
- Future device clients

All interfaces must use documented service/API contracts and the same authenticated user identity. Do not duplicate memory, tool execution, permission logic, or conversation state in each UI.

---

# 2. MASTER ARCHITECTURE TARGET

The agent must first map the actual current architecture. This target is the intended destination, not permission to rewrite working systems unnecessarily.

## 2.1 Presentation and interaction layer

### A. Android floating companion
Expected responsibilities:

- Overlay permission onboarding and status.
- Foreground service/lifecycle management where required by Android.
- Floating window creation, positioning, dragging, resizing/scaling if supported, hide/show.
- Touch gesture recognition: single tap, double tap, long press/drag.
- Character renderer and animation playback.
- State display and accessibility affordances.
- Quick action surface.
- Bridge to shared Victor conversation and capability services.
- Resilience to activity changes, app restarts, process recreation, and permission revocation.

Use Android-supported APIs and current platform restrictions. Do not claim the overlay can cover secure system surfaces, every lock-screen state, or every protected app. Clearly document Android/OEM limitations and setup steps.

### B. Mobile-landscape dashboard
The dashboard is the primary full control centre on the phone. It must be designed for landscape phone dimensions, touch interaction, responsive layout, and readable information density.

It should reuse the existing unfinished dashboard wherever possible. Audit it, identify hidden or disconnected functionality, preserve working components, and add only what is missing.

Target sections:

1. **Command Centre** — system status, Victor presence, quick controls, recent activity, alerts.
2. **Intelligence** — configured models/providers, active model, routing/configuration, health, usage where available.
3. **Conversations** — GPT-like chat, searchable history, resume prior threads, attachments if supported, conversation context.
4. **Memory** — stored memories, review/correct/delete workflows, provenance, retrieval status.
5. **Knowledge / RAG** — documents, ingestion jobs, chunking, embedding status, vector index status, retrieval tests and sources.
6. **Database** — Supabase connection health, schema/migration status, safe operational visibility, data integrity.
7. **Tools & Actions** — registry, schemas, enabled state, permission level, execution history, real results and errors.
8. **Access & Security** — user/device identity, sessions, permissions, approvals, audit trail.
9. **Integrations** — provider connections, API configuration, Supabase and other integrations, connection tests.
10. **Settings** — personality, language, voice, appearance, overlay behaviour, animation preferences, wake-word settings, privacy controls.
11. **System Health** — diagnostics, logs, service health, version/build, crash/error summaries, backups/rollback where implemented.
12. **Maintenance / Updates** — inspect status, prepare update plans, review diffs, run approved tests, request approval for protected changes, rollback.

Do not show a feature as active merely because a card or toggle exists. Each displayed state must come from a real source. Distinguish `Connected`, `Disconnected`, `Needs setup`, `Unavailable`, `Degraded`, and `Unknown` accurately.

### C. Chat and voice
The chat workspace must provide:

- Conversation list and search.
- New conversation, continue conversation, rename/archive/delete as permitted.
- Message streaming or progressive response where supported.
- Clear loading, interruption, retry, offline and failure states.
- Attachments only where real upload and processing support exists.
- Conversation history persisted and retrievable.
- Shared context with voice and overlay.
- Voice input/output with clear microphone/listening indicators and controls.

## 2.2 Intelligence and orchestration layer

Target logical responsibilities (reuse existing modules where valid):

- Identity/session validation.
- Input normalisation (text, speech transcript, UI action).
- Intent and task interpretation.
- Context assembly from current conversation and authorised memory.
- Knowledge retrieval / RAG.
- Model selection and reasoning.
- Capability/tool planning.
- Permission and approval evaluation.
- Execution dispatch.
- Result verification.
- Conversation response and event publication.
- Audit logging and observability.

Avoid building a second orchestration engine if a working one already exists. Mission 0 must map current modules and identify the smallest safe integration path.

## 2.3 Memory and knowledge layer

Separate these concepts:

- **Conversation history:** messages and threads, with ownership and timestamps.
- **Short-term context:** current conversation/task context.
- **Long-term memory:** explicit or policy-approved durable facts/preferences.
- **Knowledge base:** user-provided documents and indexed knowledge.
- **Retrieval metadata:** chunks, embeddings, source references, scores, timestamps and ingestion state.

RAG is not complete merely because a retriever class or database table exists. Verify the entire pipeline:

1. Ingest source.
2. Extract text.
3. Chunk text.
4. Generate embeddings using a configured provider.
5. Store vectors and metadata.
6. Query embedding generation.
7. Vector retrieval.
8. Optional keyword/hybrid retrieval.
9. Ranking/filtering.
10. Return grounded passages with source references.
11. Handle deletion, re-indexing, provider failure and dimension mismatch.

Never fabricate a retrieval result or cite a document that was not retrieved.

## 2.4 Capability / tool execution layer

Every tool must have a documented contract:

- Stable tool ID and version.
- Description and input schema.
- Output schema.
- Required permissions.
- Risk classification.
- Approval policy.
- Real executor/adapter.
- Timeout and cancellation behaviour.
- Error taxonomy.
- Audit event.
- Tests and verification method.

Execution states must be explicit. At minimum:

- `NOT_IMPLEMENTED`
- `UNAVAILABLE`
- `INVALID_INPUT`
- `REQUIRES_APPROVAL`
- `APPROVAL_DENIED`
- `PENDING`
- `RUNNING`
- `SUCCEEDED`
- `EXECUTION_FAILED`
- `TIMED_OUT`
- `CANCELLED`

`SUCCEEDED` is only valid after the real executor completes and the result is checked. A missing adapter must never return a successful-looking response.

Examples of intended capabilities, subject to Android APIs, provider permissions and available integrations:

- Launch an installed app.
- Open a supported system setting/action.
- Search the web.
- Draft a message.
- Draft an email.
- Copy/save generated text.
- Create prompts.
- Read or create calendar/task data through an authorised integration.
- Retrieve previous conversations.
- Search personal knowledge.
- Run approved diagnostics.
- Manage supported integrations.

Sending messages, sending emails, deleting data, purchases, publishing, sharing private information, changing security settings, and other sensitive/external actions require explicit approval immediately before execution unless a narrowly scoped owner-configured policy explicitly permits them. Never bypass Android permission prompts.

## 2.5 Security and secrets

- Never embed Supabase service-role keys, private provider keys, signing secrets, or backend master credentials in the APK or public client bundle.
- Use server-side secret storage for privileged credentials.
- Use Android secure storage only for appropriate user-scoped tokens/secrets.
- Redact secrets from logs, crash reports, screenshots and generated evidence.
- Apply least privilege and explicit device/user identity.
- Validate every API request server-side.
- Protect destructive operations.
- Record approvals and executions in an auditable way.
- Do not expose raw secret values in dashboard UI. Show masked values, connection status, last-tested time and safe rotation/update workflows.
- Do not silently change security policies or permissions through self-maintenance.

---

# 3. GLOBAL MASTER CRISP RULES — APPLY TO EVERY MISSION

The following rules are binding for all ten mission prompts.

## C — Context
You are working on the existing Victor project. The owner wants a working Android-first personal AI companion, not a mockup or a new unrelated application. Use the actual repository and current workspace as the source of truth.

## R — Role
Act as a senior cross-functional engineering team: Android engineer, frontend engineer, backend/platform engineer, AI/RAG engineer, security engineer, QA engineer, and technical architect. Make decisions based on the code and evidence, not assumptions.

## I — Instructions
1. Inspect before modifying.
2. Preserve working features and existing design decisions unless evidence shows they must change.
3. Do not rebuild or replace the unfinished dashboard wholesale. Audit and improve it.
4. Do not invent files, APIs, database columns, integrations, credentials, animation clips or test results.
5. Search for the owner-supplied GLB; do not assume its name or path.
6. Keep Android phone-first and make the full dashboard mobile-landscape-first.
7. Use shared services/contracts for overlay, dashboard, voice and chat.
8. Implement real behaviour, not static UI controls.
9. Do not report success without observable verification.
10. Ask the owner only when an actual decision, credential, asset ambiguity or external approval blocks safe progress. Otherwise proceed using documented, reversible engineering defaults.
11. Do not delete or overwrite user data, secrets, migrations, assets or working modules without explicit authorisation and a backup/rollback plan.
12. Do not commit, push, publish, deploy, rotate credentials or perform destructive external operations unless specifically authorised.

## S — Scope
Execute only the assigned mission. You may make small prerequisite changes necessary to complete it, but record them. Do not silently start later missions. Do not expand scope into future device clients or unrelated features.

## P — Proof
Every mission must include evidence:
- Files/modules changed.
- Commands run and exit status.
- Tests added and results.
- Screenshots/video/logs where useful.
- API/database evidence with secrets redacted.
- Device evidence for Android behaviour.
- Known limitations and untested cases.
- Acceptance checklist with `PASS`, `FAIL`, `BLOCKED`, or `NOT APPLICABLE`.

## Output format
Every mission must produce:

1. `MISSION_<N>_REPORT.md`
2. `MISSION_<N>_TEST_EVIDENCE.md`
3. Updated architecture/decision documentation if architecture changed.
4. A concise handover: completed, not completed, risks, exact next step.
5. A list of exact commands needed to reproduce verification.

Do not mark a mission complete while a critical acceptance criterion is failed or unverified. A blocked item must remain visibly blocked; do not relabel it complete.

## Definition of evidence
Evidence must be reproducible and tied to the actual current code/build. A screenshot of a UI is not proof that its backend action works. A passing unit test is not proof that the Android overlay works on the physical device. Use the right evidence for each claim.

---

# 4. PHASE AND MISSION DEPENDENCY MAP

| Phase | Mission | Name | Depends on |
|---|---:|---|---|
| I — Foundation | 0 | Repository Audit & Sprint Baseline | None |
| I — Foundation | 1 | Core Integration & Reliability | 0 |
| II — Body | 2 | Wolf Character & Animation Engine | 0, 1 |
| II — Body | 3 | Android Floating Overlay | 1, 2 |
| II — Body | 4 | Companion Interaction System | 2, 3 |
| III — Intelligence | 5 | Voice & Conversational Experience | 1, 4 |
| III — Intelligence | 6 | Brain, Memory & RAG | 1 |
| III — Intelligence | 7 | Capability & Tool Execution Engine | 1, 5, 6 |
| IV — Control Centre | 8 | Mobile-Landscape Dashboard & Management | 1, 6, 7 |
| IV — Release | 9 | Security, E2E Validation & Release | 0–8 |

Missions 5 and 6 may be developed in parallel only if separate owners/agents work on isolated modules and integration contracts are agreed. The default is sequential execution to reduce confusion and integration risk.

---

# PHASE I — FOUNDATION

# MISSION 0 — REPOSITORY AUDIT & SPRINT BASELINE

## MASTER CRISP PROMPT

### C — Context
We are beginning the Victor single sprint. The project may contain multiple repositories, Android code, web/dashboard code, backend services, shared packages, database migrations, documentation, build artefacts and several character assets. There is a newer unfinished dashboard that must be preserved and improved. The owner will add a newer animated GLB asset to the workspace. The exact asset path is not known in advance.

The goal of this mission is to establish the factual baseline. Do not implement major features yet.

### R — Role
Act as principal architect and independent auditor across Android, frontend, backend, AI/RAG, database, security, 3D assets, QA and release engineering.

### I — Instructions

#### 0.1 Discover the actual project
- Identify the active workspace root and every relevant repository/package.
- Record repository remotes, branch, commit, working-tree state and uncommitted changes.
- Identify package managers, build systems, frameworks, runtime versions and entry points.
- Identify Android application IDs, minimum/target SDK, signing/build variants and current APK locations if present.
- Identify backend deployment/runtime structure and environment-variable names, but never reveal secret values.
- Identify database provider, migrations, schema definitions, storage and authentication.
- Identify existing test suites, CI workflows and build scripts.
- Do not assume that similarly named folders are the same project. Map ownership and boundaries.

#### 0.2 Audit the Android application
Inspect:
- Manifest and permissions.
- Activities, services, receivers, navigation and lifecycle.
- Current chat/voice/avatar UI.
- API client, authentication and endpoint configuration.
- Local storage and secure storage.
- Background work and notifications.
- Overlay implementation, if any.
- Gesture handling.
- Build configuration and dependency health.
- Current app behaviour and known device issues.

Classify each relevant requirement:
`EXISTS_AND_WORKS`, `EXISTS_BUT_BROKEN`, `PARTIALLY_IMPLEMENTED`, `NOT_IMPLEMENTED`, `UNKNOWN`.

#### 0.3 Audit the unfinished dashboard
- Locate the dashboard the owner recently added.
- Identify its framework, routes, components, layout, state management and backend/API connections.
- Map every existing screen, panel, widget, navigation item and control.
- Identify features hidden behind navigation, disabled controls, incomplete pages, placeholder cards, TODOs, disconnected API calls and duplicated components.
- Trace each displayed feature to its actual backend implementation.
- Record what works and must be preserved.
- Record missing sections that need to be added.
- Determine the safest way to adapt it to a mobile landscape phone viewport.
- Do not replace its design system or rebuild it from scratch without evidence and explicit owner approval.

#### 0.4 Inspect the GLB/GLTF character assets
Search the entire accessible workspace for `.glb`, `.gltf`, related textures, animation files and rigging assets. For each candidate record:
- Exact path and filename.
- File size and format.
- glTF version and extensions.
- Scene, node, mesh, material, skin and joint counts.
- Animation clip count and exact clip names.
- Animation channels, target nodes and duration per clip where tooling permits.
- External dependencies/textures.
- Whether animations are embedded or separate.
- Renderer/runtime compatibility and likely Android performance considerations.
- Licensing/provenance only if documentation exists; do not invent it.

If multiple candidates exist, identify the best technical candidate and explain why. If owner intent is ambiguous, ask which one to use. Do not silently choose based only on modification time.

#### 0.5 Audit backend intelligence
Trace actual code paths for:
- Authentication and session validation.
- Chat request and response.
- Model/provider routing.
- Conversation persistence and history.
- Memory CRUD and retrieval.
- Knowledge ingestion and retrieval.
- Embedding generation and vector storage.
- Tool registry and executor adapters.
- Approval and permission enforcement.
- Logging and observability.
- Settings and integration management.

For every major feature, identify the UI entry point, API route, service/module, data store, executor/provider and tests. Mark disconnected or dead-end code.

#### 0.6 Audit security
Inspect:
- Client-exposed environment variables.
- Secret handling and accidental key exposure.
- Auth checks on API routes.
- Database row-level security/policies where available.
- User/device ownership checks.
- Approval bypass risks.
- Logging of sensitive values.
- Dangerous fallback behaviour, including false success.
- Dependency and configuration risks.

Do not print secret values into reports.

#### 0.7 Produce a traceability matrix
For every requested product capability, record:
- Requirement.
- Current implementation.
- Exact code location.
- Dependency.
- Status.
- Verification evidence available.
- Gap.
- Planned mission.

Include at least:
- Persistent overlay.
- Hide/show and drag.
- Single/double tap.
- GLB rendering and animation playback.
- Sleeping/idle/listening/speaking/walking/consuming states where asset supports them.
- Voice input/output.
- Hands-free wake-word option.
- Chat and conversation history.
- Long-term memory.
- RAG and embeddings.
- Database/Supabase.
- Tool registry and real execution.
- Approval workflow.
- App launching.
- Message/email drafting.
- Mobile landscape dashboard.
- Integrations/API settings.
- Diagnostics and controlled updates.

#### 0.8 Establish baseline commands
Run safe, non-destructive checks:
- Dependency installation only if safe and lockfiles are respected.
- Static analysis/lint.
- Existing unit tests.
- Existing integration tests where configured.
- Android build.
- Web/dashboard build.
- Backend type-check/build.
- Migration validation if available.

Do not deploy, migrate production, rotate secrets, or alter user data.

### S — Scope
Audit and baseline only. Do not begin the full implementation of Missions 1–9. Small safe tooling fixes are allowed only if required to run the audit; record them separately.

### P — Proof / Deliverables
Create:
- `VICTOR_MASTER_BASELINE.md`
- `VICTOR_REQUIREMENT_TRACEABILITY.md`
- `VICTOR_REPOSITORY_MAP.md`
- `VICTOR_DASHBOARD_AUDIT.md`
- `VICTOR_CHARACTER_ASSET_AUDIT.md`
- `MISSION_0_REPORT.md`
- `MISSION_0_TEST_EVIDENCE.md`

Include actual commands, results, screenshots where available, exact GLB path and animation inventory, and a ranked blocker list.

### Acceptance gate
Mission 0 passes only when:
- Active project/repository boundaries are known.
- Dashboard is located and mapped.
- GLB candidate(s) are identified and inspected.
- Android/backend/dashboard data flows are mapped.
- Existing features are classified without guesswork.
- Baseline build/test results are recorded.
- Risks and dependencies for all later missions are explicit.

If any source or asset is inaccessible, mark it `BLOCKED` and explain exactly what is missing.

---

# MISSION 1 — CORE INTEGRATION & RELIABILITY

## MASTER CRISP PROMPT

### C — Context
Mission 0 established the actual codebase and gaps. Victor's interfaces must share one reliable identity, API contract and intelligence service. Repair integration before adding more UI.

### R — Role
Act as senior platform/backend and Android integration engineer.

### I — Instructions

#### 1.1 Define the canonical system boundaries
Based on the actual repository, document:
- Android client responsibilities.
- Backend/API responsibilities.
- Shared core/package responsibilities.
- Database responsibilities.
- Dashboard responsibilities.
- External provider/integration responsibilities.

Do not introduce duplicate services if existing modules can be repaired.

#### 1.2 Repair authentication end-to-end
- Trace the actual Android authentication mechanism.
- Trace backend session/token validation.
- Ensure the token type sent by Android is the token type expected by the backend.
- Ensure user identity is derived and validated server-side.
- Remove reliance on emulator-only host defaults for physical-device production use.
- Provide environment-specific configuration for emulator, physical-device development and production.
- Use HTTPS in production.
- Handle expired sessions, refresh, logout, revocation and unauthorised responses.
- Do not hardcode tokens or secrets.

#### 1.3 Standardise API contracts
For chat, history, memory, tools, settings, health and integrations:
- Define request/response schemas.
- Define error codes and status semantics.
- Add schema validation.
- Add versioning or a compatible evolution strategy.
- Add request IDs/correlation IDs.
- Define timeout, retry and cancellation rules.
- Ensure errors are surfaced to the UI in understandable form without leaking secrets.

#### 1.4 Establish shared client service layer
- Create or repair a single API client.
- Centralise auth headers, base URL, timeouts, serialization and error mapping.
- Avoid each screen making its own ad-hoc network requests.
- Add offline/connection state.
- Ensure retries do not duplicate non-idempotent actions.
- Add safe request cancellation.

#### 1.5 Database and migration reliability
- Inspect migrations before applying anything.
- Validate migration ordering and compatibility.
- Verify expected tables, constraints, indexes and policies.
- Verify RLS/user ownership where Supabase is used.
- Keep privileged credentials server-side.
- Add safe health checks that do not expose data.
- Do not apply destructive migrations to production without explicit approval and backup.

#### 1.6 Remove false-success behaviour
Search all capability and integration fallback paths:
- Missing executor must return `NOT_IMPLEMENTED` or `UNAVAILABLE`.
- Invalid request must return `INVALID_INPUT`.
- A permission gate must return `REQUIRES_APPROVAL`.
- An executor failure must return `EXECUTION_FAILED`.
- Only a real, verified operation may return `SUCCEEDED`.
- Remove any fallback that fabricates `{executed: true}` or equivalent.

#### 1.7 Observability
Implement or repair:
- Structured logs.
- Correlation IDs.
- Service health.
- API latency/error reporting.
- Safe redaction of tokens, keys, message contents and personal data.
- Diagnostics accessible to the dashboard through authorised endpoints.

### S — Scope
Core reliability and contracts only. Do not build the complete overlay, dashboard or tool marketplace in this mission.

### P — Proof / Deliverables
Create:
- `MISSION_1_REPORT.md`
- `MISSION_1_TEST_EVIDENCE.md`
- Updated API contract documentation.
- Auth flow diagram.
- Data flow diagram.
- List of removed false-success paths.
- Build/test output and redacted request/response evidence.

### Acceptance gate
- Android can authenticate to the actual configured backend.
- Physical-device configuration is documented and not emulator-only.
- Chat request/response works end-to-end.
- Database health and ownership protections are verified.
- Errors are accurately represented.
- No missing executor can claim success.
- Existing working flows remain functional.

---

# PHASE II — GIVE VICTOR A BODY

# MISSION 2 — WOLF CHARACTER & ANIMATION ENGINE

## MASTER CRISP PROMPT

### C — Context
Victor's character asset is supplied by the owner and must be discovered in the workspace. The asset may contain many animation clips. The character must be rendered as a real animated 3D character, not a static SVG/canvas approximation presented as 3D.

### R — Role
Act as a real-time 3D character, Android rendering and animation systems engineer.

### I — Instructions

#### 2.1 Validate the selected asset
Use Mission 0's asset report. Confirm exact path, hash, file size, mesh/skin/rig structure, material and animation inventory. Re-validate the asset before implementation. If the owner has added a newer file since Mission 0, compare candidates and confirm the intended one.

Do not rename or overwrite the original asset. Keep an untouched source copy and use a documented optimised runtime copy if required.

#### 2.2 Select the rendering strategy
Evaluate the project's existing renderer and Android compatibility. Choose a maintainable real-time rendering approach supported by the current application and device. Document:
- Runtime/library and version.
- GLB loading path.
- Animation playback API.
- Material/texture handling.
- Lighting/camera strategy.
- Lifecycle/context recovery.
- Performance/memory implications.
- Fallback behaviour if 3D loading fails.

Do not choose a renderer solely because it is fashionable. Prove it can load the supplied model and play its clips on the target Android device.

#### 2.3 Build the character runtime
Implement:
- Asset loader and cache.
- Renderer/view surface.
- Camera framing and scale.
- Lighting and material configuration.
- Animation controller.
- Animation state machine.
- Cross-fade/blending where supported.
- Animation interruption and priority.
- Pause/resume on lifecycle changes.
- Resource disposal and memory management.
- Loading/error/fallback state.

#### 2.4 Create semantic animation mapping
Do not expose 178 clips as random UI buttons. Build a semantic mapping layer, for example:

| Victor state | Candidate animation category |
|---|---|
| Sleeping | Sleeping/rest |
| Idle | Idle/subtle idle |
| Waking | Wake/stretch |
| Listening | Listening/attentive |
| Thinking | Thoughtful/idle variant |
| Speaking | Talking/speech gesture |
| Walking | Walk |
| Playing | Play/dance/gesture |
| Eating | Consume/eat, if semantically appropriate |
| Greeting | Greeting/wave |
| Celebrating | Celebration/dance |
| Error/unavailable | Calm neutral state |

Actual clip names must come from the supplied asset. Do not assume these names exist. Map only clips that are present and visually verified. If no appropriate clip exists, use a graceful existing idle state; do not fabricate an animation.

#### 2.5 State and transition logic
- Define allowed states and transitions.
- Prevent incompatible animations from playing simultaneously.
- Give critical interaction states priority over ambient animations.
- Return to idle/sleep when interaction ends according to policy.
- Ensure speaking animation synchronises reasonably with TTS activity.
- Ensure listening state matches microphone activity.
- Ensure the model does not appear frozen when a clip is missing or renderer is recovering.

#### 2.6 Optimise for the target phone
Measure:
- Initial load time.
- Frame rate under normal use.
- Memory use.
- Thermal/battery behaviour during sustained use.
- Texture and model size.
- Animation transition smoothness.
- Rendering when the app is backgrounded or overlay is hidden.

Use asset optimisation only when visual quality remains acceptable. Keep source asset intact.

### S — Scope
Character rendering and animation runtime. Do not implement the Android overlay service in this mission.

### P — Proof / Deliverables
Create:
- `MISSION_2_REPORT.md`
- `MISSION_2_TEST_EVIDENCE.md`
- Final selected asset path and hash.
- Animation inventory and semantic mapping.
- Renderer architecture.
- Device capture showing the actual GLB.
- Video showing at least sleeping, idle, waking, listening, speaking and available locomotion/interaction states.
- Performance measurements and known limitations.

### Acceptance gate
- The supplied GLB loads on the target phone.
- Real animation clips play.
- Transitions are stable and not just a static avatar with pulsing effects.
- State changes can be triggered programmatically.
- Lifecycle and resource handling are safe.
- Missing clips fail gracefully.
- Performance is measured and acceptable for the device.

---

# MISSION 3 — ANDROID FLOATING COMPANION OVERLAY

## MASTER CRISP PROMPT

### C — Context
The character runtime from Mission 2 must become a persistent, non-intrusive Android companion that can float over normal app usage. The owner wants optional hide/show as well as persistent presence.

### R — Role
Act as senior Android systems engineer specialising in services, overlays, lifecycle, permissions and OEM compatibility.

### I — Instructions

#### 3.1 Implement correct Android overlay permission flow
- Declare only the required permissions.
- Explain why overlay permission is needed.
- Provide an in-app onboarding flow that directs the user to Android's system permission page.
- Detect whether permission is granted or revoked.
- Never silently bypass system permission.
- Provide a clear disabled state if permission is unavailable.

#### 3.2 Build companion lifecycle architecture
Use Android-supported service/lifecycle patterns appropriate to the target SDK:
- Companion service/controller.
- Overlay window manager.
- Notification and foreground-service behaviour where required.
- Start/stop/show/hide commands.
- Recovery after permitted process/activity lifecycle events.
- Resource cleanup.
- Permission revocation handling.
- Boot/startup behaviour only if explicitly enabled and permitted.
- User-visible stop control.

Do not create an invisible or deceptive background process.

#### 3.3 Build floating window
- Render the real wolf character from Mission 2.
- Support position persistence.
- Support drag and reposition.
- Prevent the companion from blocking essential screen controls.
- Provide configurable size/scale if practical.
- Provide a compact quick-action surface.
- Provide hide/show controls.
- Respect screen orientation and display-size changes.
- Ensure overlay touch events do not consume the entire screen.

#### 3.4 Android and OEM compatibility
Test the actual target phone and Android version. Document:
- Overlay permission steps.
- Battery optimisation/background restrictions.
- Notification behaviour.
- Startup/restart limitations.
- App-specific restrictions.
- Behaviour over normal apps.
- Limitations over secure/system surfaces and lock screen.

Do not promise universal overlay availability. If Xiaomi background management prevents persistence under a particular setting, explain the exact user setup needed and provide graceful recovery.

#### 3.5 Privacy and safety
- Make microphone state separate from overlay presence.
- Do not start microphone capture merely because the overlay starts.
- Show visible recording/listening indication.
- Provide immediate stop/mute control.
- Do not capture screen contents unless a separate explicit, supported permission and feature are implemented.

### S — Scope
Implement overlay presence, lifecycle and basic controls. Detailed gestures and personality logic are Mission 4.

### P — Proof / Deliverables
Create:
- `MISSION_3_REPORT.md`
- `MISSION_3_TEST_EVIDENCE.md`
- Permission/onboarding screenshots.
- Physical-device video showing Victor floating over at least two unrelated apps.
- Drag/reposition and hide/show evidence.
- Process/lifecycle recovery tests.
- Battery/notification notes.
- Known Android/OEM limitations.

### Acceptance gate
- Victor appears as a real floating character over normal apps.
- User can hide and show him.
- User can drag and reposition him.
- Overlay permission is handled correctly.
- Service has clear user-visible controls.
- No hidden microphone behaviour.
- No unacceptable touch blocking.
- Physical-device evidence exists.

---

# MISSION 4 — COMPANION INTERACTION & PERSONALITY

## MASTER CRISP PROMPT

### C — Context
The overlay and character runtime now exist. This mission makes Victor feel interactive and gives the locked gesture model.

### R — Role
Act as Android interaction designer and companion behaviour engineer.

### I — Instructions

#### 4.1 Implement gestures reliably
- Single tap: wake Victor if sleeping; show quick actions or open the companion interaction surface.
- Double tap: open the mobile-landscape dashboard.
- Long press: enter drag/reposition mode.
- Drag: move companion without accidental tap activation.
- Outside tap: dismiss transient quick-action panel where appropriate.
- Hide/show: accessible through quick actions and dashboard.
- Add configurable gesture sensitivity only if needed.

Avoid gesture conflicts. Use a deliberate tap/double-tap timing policy. Long press must not trigger single tap on release. Provide accessible alternatives for users who cannot use precise gestures.

#### 4.2 Quick actions
Create a small, context-aware quick-action surface, such as:
- Talk to Victor.
- New chat.
- Open dashboard.
- Search.
- Create a note/prompt.
- Recent conversation.
- Hide companion.
- Settings/voice mute.

Only display actions that are actually available. Do not add inert shortcuts.

#### 4.3 Companion state coordination
Connect UI events to the semantic animation state machine:
- Sleeping.
- Idle.
- Waking.
- Listening.
- Thinking.
- Speaking.
- Working/executing.
- Success.
- Needs approval.
- Error/unavailable.
- Optional play/eat/walk/celebration states when appropriate.

Animation must reflect actual system state. For example, do not show a success celebration before the tool result is verified.

#### 4.4 Personality and non-intrusive behaviour
- Short natural reactions.
- Friendly, respectful, mature personality.
- Avoid constant unsolicited speech.
- Do not interrupt other app usage without a meaningful reason and user permission.
- Provide quiet/Do Not Disturb behaviour.
- Make animation and sound intensity configurable.
- Keep the companion visually small and unobtrusive by default.

#### 4.5 Shared state
The overlay, dashboard and chat must share:
- Current conversation/task context.
- Listening/speaking status.
- Pending approval state.
- Notifications and execution state.
- Character preferences.
- User identity/session.

### S — Scope
Gesture, quick action and character-state coordination. Do not implement full voice engine or tool engine here.

### P — Proof / Deliverables
Create:
- `MISSION_4_REPORT.md`
- `MISSION_4_TEST_EVIDENCE.md`
- Gesture test matrix.
- Physical-device video demonstrating single tap, double tap, long press, drag, quick actions and hide/show.
- Animation-to-state test evidence.
- Accessibility and interruption policy notes.

### Acceptance gate
- Gestures work consistently.
- No accidental double execution.
- Double tap opens the dashboard.
- Quick actions are functional.
- Character behaviour reflects real system state.
- Companion remains non-intrusive.

---

# PHASE III — GIVE VICTOR INTELLIGENCE AND HANDS

# MISSION 5 — VOICE & CONVERSATIONAL EXPERIENCE

## MASTER CRISP PROMPT

### C — Context
Victor must support natural voice conversation and conventional chat. Voice is a first-class interface, not a decorative microphone button. Tap-to-talk and optional hands-free wake-word mode are both required, subject to Android platform constraints.

### R — Role
Act as speech systems, conversational UX and Android integration engineer.

### I — Instructions

#### 5.1 Voice input
- Implement tap-to-talk.
- Request microphone permission in context.
- Show clear listening state.
- Provide start, stop, cancel and retry.
- Handle speech recognition errors, silence, network failure and language selection.
- Support English, Hinglish and Gujarati to the extent supported by selected speech providers.
- Preserve the recognised transcript for user review where appropriate.
- Never treat an uncertain transcript as a high-risk command without confirmation.

#### 5.2 Optional hands-free mode
- Make it opt-in and disabled by default until configured.
- Explain microphone/background behaviour.
- Use a supported wake-word strategy compatible with Android foreground/background restrictions.
- Show a persistent, understandable microphone/listening indicator when applicable.
- Provide immediate pause/disable control.
- Respect Android permission and OEM battery constraints.
- Do not claim continuous wake-word availability if the chosen implementation cannot reliably provide it.

#### 5.3 Voice output
- Implement TTS or selected voice provider.
- Allow voice selection and speech rate where supported.
- Support interruption/stop.
- Avoid overlapping speech.
- Sync character speaking animation to actual TTS playback.
- Handle audio focus and route changes.

#### 5.4 Shared conversation engine
- Voice and text must use the same conversation service.
- Preserve thread identity and context.
- Allow user to switch from speaking to typing mid-conversation.
- Show transcripts and responses.
- Support streaming/progressive output if the backend supports it.
- Handle cancellation and retries safely.
- Store conversation history using the same persistence path as chat.

#### 5.5 Natural intent handling
Victor should understand requests such as:
- “Open WhatsApp.”
- “Draft a message to …”
- “Write an email about …”
- “Search the web for …”
- “Create a Google Flow prompt for …”
- “Find what we discussed about Victor's architecture.”
- “Remember this preference.”
- “Open my previous conversation.”
- “Help me plan today's work.”

The voice layer should interpret and route requests; it must not pretend that every requested capability is available. Tool execution is Mission 7.

#### 5.6 Conversation workspace
Ensure the chat experience has:
- New conversation.
- Conversation list.
- Search.
- Resume.
- Rename/archive/delete where supported.
- Clear message roles and timestamps.
- Loading, error, retry and cancellation.
- Attachment support only if real upload/processing exists.
- Shared voice/text context.

### S — Scope
Voice and conversational interface. Tool execution remains Mission 7; use typed contracts or clearly marked stubs that return unavailable, never fake success.

### P — Proof / Deliverables
Create:
- `MISSION_5_REPORT.md`
- `MISSION_5_TEST_EVIDENCE.md`
- Voice architecture and provider configuration docs.
- Physical-device video: tap-to-talk, transcription, spoken response, interruption and character sync.
- Language test results.
- Hands-free opt-in, indicator, pause and battery test evidence if implemented.
- Conversation persistence/reopen evidence.

### Acceptance gate
- Tap-to-talk works on the physical phone.
- TTS response works and can be interrupted.
- Voice and text share conversation context.
- History persists and can be reopened.
- Permissions and microphone state are transparent.
- Hands-free mode is either proven functional or clearly marked unavailable with a documented reason.

---

# MISSION 6 — BRAIN, MEMORY & REAL RAG

## MASTER CRISP PROMPT

### C — Context
Victor's memory and RAG must be real, persistent and testable. A memory table, chunking helper or retriever class alone does not prove the pipeline works.

### R — Role
Act as senior AI platform, retrieval, database and data integrity engineer.

### I — Instructions

#### 6.1 Map and preserve existing implementation
Use Mission 0/1 findings. Preserve valid schemas and code. Do not create duplicate memory systems or tables without a migration plan.

#### 6.2 Conversation persistence
- Persist conversations and messages with correct user ownership.
- Preserve order, timestamps, roles and metadata.
- Implement pagination.
- Support search where appropriate.
- Support resume/continue.
- Handle edits/deletion/archive according to policy.
- Ensure voice and text use the same records.
- Prevent cross-user access.

#### 6.3 Memory lifecycle
Implement:
- Explicit memory creation.
- Retrieval by relevance.
- Memory review.
- Correction/update.
- Deletion.
- Provenance/source tracking.
- Created/updated timestamps.
- User ownership.
- Memory categories and confidence only where justified.
- User controls for what is remembered.
- No automatic storage of sensitive information without an appropriate explicit policy/consent.

Memory must be distinguishable from raw conversation history. The assistant must not claim to remember something unless it can retrieve it from a valid source.

#### 6.4 Complete the RAG pipeline
Verify and implement each stage:
1. File/document intake.
2. Type and size validation.
3. Text extraction.
4. Chunking with source metadata.
5. Embedding generation using configured provider.
6. Embedding dimension/version tracking.
7. Persistent vector storage.
8. Query embedding generation.
9. Similarity search.
10. Hybrid keyword/vector retrieval if selected.
11. Filtering and ranking.
12. Grounded context assembly.
13. Source attribution in answer metadata/UI.
14. Re-indexing and deletion.
15. Provider outage and partial-ingestion handling.

If Supabase/pgvector is used:
- Verify extension and schema.
- Verify vector dimensions.
- Verify indexes and RPC/function contracts.
- Verify RLS and user scoping.
- Verify migrations on a safe test database first.

Do not assume pgvector exists. Confirm it from the actual database/migrations and runtime.

#### 6.5 Retrieval evaluation
Create a small evaluation dataset from non-sensitive test documents and expected answers. Measure:
- Relevant source retrieval.
- Precision/recall where feasible.
- Empty-result behaviour.
- Hallucination resistance.
- User isolation.
- Deleted-source exclusion.
- Embedding mismatch and provider failure.
- Latency.

#### 6.6 Dashboard APIs
Expose real, authorised operations for:
- Memory list/review/update/delete.
- Conversation history/search.
- Knowledge document list/status.
- Ingestion jobs.
- Embedding/index health.
- Retrieval test interface.
Do not expose unrestricted database access to the client.

### S — Scope
Conversation continuity, memory and RAG. Do not implement the complete dashboard UI here.

### P — Proof / Deliverables
Create:
- `MISSION_6_REPORT.md`
- `MISSION_6_TEST_EVIDENCE.md`
- Memory data model.
- RAG pipeline diagram.
- Migration/schema evidence.
- Embedding provider and dimension documentation.
- Test document and retrieval evaluation results.
- Evidence of memory create/retrieve/update/delete.
- Evidence of conversation search and resume.
- User-isolation tests.

### Acceptance gate
- Conversation history persists correctly.
- Memory can be created, retrieved, corrected and deleted.
- Embeddings are genuinely generated and stored.
- Vector retrieval is genuinely executed.
- Answers can cite retrieved sources.
- User data isolation is tested.
- Failure cases are explicit and safe.

---

# MISSION 7 — REAL CAPABILITY & TOOL EXECUTION ENGINE

## MASTER CRISP PROMPT

### C — Context
Victor needs real hands. The user should be able to request actions naturally by voice or text. The tool engine must be secure, extensible, observable and honest. It must not claim actions succeeded when no real executor ran.

### R — Role
Act as senior agent orchestration, Android automation, API integration and security engineer.

### I — Instructions

#### 7.1 Establish the central tool contract
For each capability define:
- Tool ID/version.
- Description.
- Input schema.
- Output schema.
- Risk category.
- Required scopes/permissions.
- Approval policy.
- Executor adapter.
- Timeout/cancellation.
- Error mapping.
- Audit record.
- Tests.

Use one central registry and dispatch path. Avoid UI-specific direct execution that bypasses security policy.

#### 7.2 Execution lifecycle
Implement:
1. Interpret user intent.
2. Select candidate tool.
3. Validate input.
4. Check user/device identity.
5. Evaluate permission and risk.
6. Request approval if required.
7. Execute via real adapter.
8. Verify result.
9. Persist execution event.
10. Return truthful result to conversation/UI.
11. Update companion state only from actual execution state.

Approval must be bound to the exact action, parameters, target and expiry. If parameters change, obtain approval again.

#### 7.3 Initial practical tools
Implement only tools that can be genuinely supported in the current Android/backend environment.

Potential first set:
- Launch installed Android app through supported intents.
- Open a URL.
- Search web through configured search integration.
- Draft message text.
- Draft email text.
- Copy generated text to clipboard with user action where needed.
- Create a note/task only if a real persistence integration exists.
- Search/retrieve conversation history.
- Search the user's knowledge base.
- Run authorised Victor diagnostics.
- Inspect configured integration status.
- Prepare a Google Flow or other prompt as text.

Do not claim access to private WhatsApp chats, contacts, email inboxes, calendar, files or other app data unless a supported, authorised connector/API actually exists. Opening an app is not the same as reading its private contents.

#### 7.4 Approval model
Default policy:
- Safe local read-only action: may run directly if permission exists.
- Open app or URL: may run directly.
- Draft content: may prepare directly.
- Send/post/share/delete/purchase or externally visible action: explicit approval.
- Sensitive personal data access: explicit scope and permission.
- Security/account/credential changes: explicit approval and re-authentication where appropriate.
- Destructive database operation: explicit approval, preview and backup/rollback plan.

The approval UI must show:
- What Victor intends to do.
- Target/recipient/destination.
- Exact content or parameters where relevant.
- Consequences.
- Approve, deny and cancel controls.

#### 7.5 Android action adapters
Use Android-supported APIs. Handle:
- App not installed.
- Intent unavailable.
- Permission denied.
- Activity launch failure.
- Unsupported action.
- OEM restrictions.
- Cancellation and timeout.

Do not use accessibility services or broad device-control privileges as a shortcut. If an accessibility service is genuinely necessary, document the user-facing reason, scope, safeguards and platform-policy implications, and ask the owner before enabling it.

#### 7.6 Tool execution history
Persist:
- Request/intent.
- Tool selected.
- Redacted parameters.
- Approval status.
- Execution status.
- Result summary.
- Timestamp/duration.
- Failure details.
- Correlation ID.

Avoid storing sensitive content unnecessarily.

#### 7.7 Dashboard contract
Expose authorised endpoints for tool list, status, permission policy, pending approvals, execution history and safe tests. UI must not invent tool availability.

### S — Scope
Build the core tool engine and a practical initial set. Do not build a large public marketplace or unrestricted autonomous agent system.

### P — Proof / Deliverables
Create:
- `MISSION_7_REPORT.md`
- `MISSION_7_TEST_EVIDENCE.md`
- Tool registry and schema docs.
- Permission/risk matrix.
- Execution lifecycle diagram.
- Real adapter tests.
- Physical-device evidence for app launch and draft workflows.
- Approval/denial evidence.
- False-success regression tests.
- Audit-log examples with secrets redacted.

### Acceptance gate
- At least the agreed initial tools execute through real adapters.
- Missing adapters never report success.
- Approval is enforced server-side or in the trusted execution boundary.
- Approval applies to exact action parameters.
- Results are verified and logged.
- Voice and text can invoke the same tools.
- Unsupported requests receive truthful explanations.

---

# PHASE IV — CONTROL CENTRE & RELEASE

# MISSION 8 — IMPROVE EXISTING DASHBOARD INTO MOBILE-LANDSCAPE CONTROL CENTRE

## MASTER CRISP PROMPT

### C — Context
There is an existing newer dashboard that is unfinished and may hide or fail to expose backend functionality. The owner wants to improve it, preserve working parts, add missing sections, and make it the phone's full control centre in landscape orientation. It must not be treated as a laptop-first web dashboard.

This mission is an **audit-and-extend** task, not a greenfield redesign.

### R — Role
Act as senior mobile product designer, frontend engineer and full-stack integration engineer.

### I — Instructions

#### 8.1 Re-audit before editing
- Locate the existing dashboard and compare it with Mission 0's audit.
- Inspect current changes made since Mission 0.
- Identify existing components, routes, state, APIs and design tokens.
- Re-test each existing section.
- Identify hidden backend functions and capabilities not surfaced by the UI.
- Create a preserve/repair/extend/deprecate matrix.
- Preserve working design and functionality.

Do not replace the dashboard merely because a new design is easier to code. Only replace an individual component when it is demonstrably broken, inaccessible, unmaintainable or incompatible with mobile landscape; document the reason.

#### 8.2 Mobile landscape-first design
Design and implement for a phone held horizontally:
- Correct safe-area handling.
- Responsive layout across supported landscape dimensions.
- Touch-friendly controls.
- Readable typography and density.
- Navigation suitable for a phone, such as a compact wheel, rail, tabs or another existing design pattern.
- No desktop-only hover dependencies.
- No tiny controls.
- Proper keyboard/input handling.
- Scroll behaviour that works on phone.
- Clear loading, empty, error and offline states.
- Smooth but restrained transitions.
- Respect system bars and orientation changes.

Do not force landscape orientation globally unless the owner explicitly approves it. The dashboard itself should support and guide landscape use while the companion remains suitable for portrait usage.

#### 8.3 Preserve the existing dashboard identity
- Retain its existing visual language where it works.
- Retain working components and data flows.
- Improve hierarchy, spacing, navigation and responsiveness.
- Add missing sections without duplicating existing ones.
- Keep the character/companion visible where appropriate, but do not let decoration crowd the controls.
- Ensure dashboard navigation works with touch.

#### 8.4 Implement actual management sections
Connect each section to the real backend/API contract.

**Command Centre**
- Victor online/offline/degraded state.
- Companion visibility and animation state.
- Voice/microphone status.
- Active model and connection status where available.
- Pending approvals.
- Recent conversations and actions.
- Alerts and system health.

**Intelligence**
- Model/provider configuration.
- Active model and routing.
- Connection/test status.
- Configuration controls only where safe and supported.
- Never expose private provider keys.

**Conversations**
- GPT-style chat.
- New conversation.
- Searchable history.
- Resume previous discussion.
- Rename/archive/delete as supported.
- Voice/text continuity.
- Attachment handling only where functional.

**Memory**
- Browse, search and inspect stored memory.
- Edit/correct/delete with confirmation.
- Show source/provenance and timestamps.
- Show retrieval status.
- Distinguish memory from conversation history.

**Knowledge / RAG**
- Add/upload supported documents.
- Ingestion status and errors.
- Chunk/embedding/index status.
- Retrieval test.
- Source references.
- Re-index/delete with confirmation.

**Database**
- Connection and health state.
- Migration/schema version where available.
- Safe data operation status.
- No unrestricted raw SQL console in the client.
- No privileged secret exposure.

**Tools & Actions**
- Tool registry.
- Availability and enabled state.
- Permission/risk level.
- Pending approvals.
- Execution history and verified outcomes.
- Safe tool test actions.

**Access & Security**
- Authenticated user/device status.
- Session status.
- Permissions and scopes.
- Approval policy.
- Audit events.
- Revoke device/session where supported.

**Integrations**
- Provider list and connection state.
- Supabase connection management.
- API configuration workflows.
- Masked secret status and rotation workflows.
- Test connection.
- Last successful check.
- Error details safe for display.

**Settings**
- Victor personality/response style.
- Language.
- Voice and speech rate.
- Wake-word settings and microphone privacy.
- Companion scale/position/visibility.
- Animation and sound preferences.
- Notification/quiet behaviour.
- Theme and dashboard preferences.

**System Health & Maintenance**
- App/backend version.
- Build information.
- Service health.
- Recent errors and diagnostics.
- Export diagnostic bundle with secrets redacted.
- Update check and staged update workflow.
- Review changes, approve and rollback where supported.

#### 8.5 Functional wiring rules
For every button, toggle, card and form:
- Identify the API/service it calls.
- Implement loading, success, error and disabled states.
- Validate input.
- Enforce auth and permissions.
- Confirm destructive actions.
- Reflect persisted state after reload.
- Do not use local-only fake state for server-backed settings.
- Do not mark integrations connected without a successful connection check.
- Do not show tools as executable without a real adapter.

#### 8.6 Dashboard and overlay integration
- Double-tap companion opens the dashboard.
- Dashboard can control companion visibility, position reset, voice and character preferences.
- Dashboard displays current companion state.
- Pending approvals can be reviewed from dashboard and companion.
- Both use the same API and shared state.
- Returning to the companion preserves active conversation where appropriate.

#### 8.7 Accessibility and reliability
- Touch target sizes.
- Contrast and focus states.
- Screen-reader labels for key actions.
- Landscape/portrait transition handling.
- Slow-network behaviour.
- Empty states and recoverable errors.
- Avoid unnecessary high-frequency polling.

### S — Scope
Improve the existing dashboard into the phone's mobile-landscape control centre. Do not create a separate laptop-first dashboard project. Do not implement future device clients.

### P — Proof / Deliverables
Create:
- `MISSION_8_REPORT.md`
- `MISSION_8_TEST_EVIDENCE.md`
- Dashboard preserve/repair/extend matrix.
- Screen inventory and navigation map.
- API-to-screen wiring matrix.
- Physical-device screenshots/video in landscape.
- Evidence for every functional section.
- Tests for persistence, loading, errors, permission and destructive confirmation.
- List of backend functions still not exposed and why.

### Acceptance gate
- Existing useful dashboard functionality is preserved.
- Dashboard works on the phone in landscape.
- Double-tap opens it.
- All displayed controls have real behaviour.
- Backend features are surfaced accurately.
- Conversations, memory, RAG, tools, integrations and settings are manageable.
- No fake connected/healthy/executed states.
- UI remains usable on the target phone.

---

# MISSION 9 — SECURITY, END-TO-END VALIDATION & RELEASE

## MASTER CRISP PROMPT

### C — Context
Missions 0–8 have been implemented. This is the independent release gate. Do not assume prior mission reports are correct. Re-test the actual integrated build on the physical target phone and against the configured backend/test environment.

### R — Role
Act as independent release manager, security reviewer, Android QA lead, backend QA lead and adversarial E2E tester.

### I — Instructions

#### 9.1 Verify source and build provenance
- Record repository commit and working-tree status.
- Record build variant, application ID, version name/code and build timestamp.
- Record dependency versions.
- Build from the current source.
- Ensure no unreviewed local-only code is omitted.
- Verify signing configuration without exposing signing secrets.
- Generate checksums for release artefacts.

#### 9.2 Physical-device E2E test matrix
Test on the actual target Android phone.

**Companion**
- Fresh install.
- First launch.
- Overlay permission onboarding.
- Start/stop.
- Hide/show.
- Drag/reposition.
- Persistence after activity changes.
- Recovery after process termination/restart where permitted.
- Behaviour after permission revocation.
- Notification controls.
- Battery/background restrictions.

**Character**
- GLB loads.
- Sleeping/idle/wake.
- Listening/thinking/speaking.
- Walk/play/eat/other mapped clips where available.
- State interruption and transitions.
- Rotation/size changes.
- Renderer recovery.
- Frame rate and memory.

**Gestures**
- Single tap.
- Double tap.
- Long press.
- Drag.
- Gesture conflicts.
- Accessibility alternatives.

**Voice and chat**
- Microphone permission.
- Tap-to-talk.
- Speech recognition.
- TTS.
- Stop/interruption.
- Language handling.
- Offline/network failure.
- Conversation persistence.
- Search and resume.
- Hands-free opt-in and visible indicator if implemented.

**Brain and RAG**
- Memory create/retrieve/update/delete.
- Conversation history.
- Document ingest.
- Embedding generation.
- Vector retrieval.
- Grounded source display.
- Empty result.
- Provider failure.
- User isolation.
- Deleted document exclusion.

**Tools**
- App launch.
- Web search.
- Draft message/email.
- Prompt creation.
- Approval required.
- Approval denied.
- Approved execution.
- Missing tool.
- Invalid input.
- Timeout/failure.
- Verified success.
- Execution history.

**Dashboard**
- Landscape entry.
- All sections open.
- Data loads from real APIs.
- Controls persist.
- Errors display correctly.
- Pending approval flow.
- Settings and integrations.
- System health.
- Conversation continuity with overlay.

#### 9.3 Security test matrix
- Unauthenticated API requests.
- Expired/revoked token.
- Wrong user/device.
- Cross-user database access.
- RLS failures.
- Secret exposure in client bundles/logs.
- Approval bypass attempts.
- Parameter tampering after approval.
- Replay/duplicate action.
- Destructive action without confirmation.
- Prompt injection attempting to override tool policy.
- Untrusted retrieved document attempting to issue instructions.
- Sensitive data in diagnostics/export.

#### 9.4 Performance and reliability
Measure:
- App cold start.
- Overlay startup.
- GLB load time.
- Frame rate.
- Memory use.
- Battery/thermal behaviour.
- Voice response latency.
- Chat response latency.
- Dashboard navigation/rendering.
- API error rate in test runs.
- Recovery after connectivity loss.

Use measured results. Do not invent target-device performance figures. Report the test conditions.

#### 9.5 Fix and retest
- Classify issues as blocker, critical, major, minor or cosmetic.
- Fix blockers and critical issues before release.
- Fix major issues where practical; otherwise document owner decision and mitigation.
- Re-run affected tests after each fix.
- Do not hide failed tests.

#### 9.6 Release
- Build release APK.
- Verify installation and launch on target device.
- Verify update/upgrade path if applicable.
- Verify configuration and secret handling.
- Produce rollback instructions.
- Provide setup guide for overlay, microphone, notifications and OEM battery settings.
- Do not publish or deploy externally without owner approval.

### S — Scope
Integrated validation, hardening, release build and documentation. No new feature scope unless required to fix a release blocker.

### P — Proof / Deliverables
Create:
- `MISSION_9_REPORT.md`
- `MISSION_9_TEST_EVIDENCE.md`
- `VICTOR_FINAL_SYSTEM_AUDIT.md`
- `VICTOR_RELEASE_NOTES.md`
- `VICTOR_ANDROID_SETUP_GUIDE.md`
- Release APK and checksum.
- Test matrix with PASS/FAIL/BLOCKED.
- Screenshots/video of key E2E flows.
- Security findings and remediation status.
- Performance report.
- Rollback instructions.
- Remaining known limitations.

### Acceptance gate
Release is approved only if:
- No open blocker or critical security issue remains.
- Core companion, voice, chat, memory, tool and dashboard flows pass.
- Actual target-device evidence exists.
- No false-success execution paths remain.
- Secrets are protected.
- All incomplete capabilities are explicitly disclosed.
- Owner has reviewed and approved the release.

---

# 5. FINAL PRODUCT ACCEPTANCE CHECKLIST

This is the overall definition of Victor being useful for daily use.

## Living companion
- [ ] Actual animated GLB is used.
- [ ] Floating overlay works over normal apps.
- [ ] User can hide/show and reposition Victor.
- [ ] Single tap, double tap and long press work.
- [ ] Sleeping, idle, wake, listening and speaking states work.
- [ ] Additional character animations are mapped where appropriate.
- [ ] Character reacts to actual system events.

## Voice and conversation
- [ ] Tap-to-talk works.
- [ ] Optional hands-free mode is transparent and controllable, or clearly marked unavailable.
- [ ] Victor speaks responses.
- [ ] Voice and text share context.
- [ ] Chat works like a proper conversational workspace.
- [ ] Previous conversations can be searched and resumed.

## Brain and memory
- [ ] Persistent memory works.
- [ ] Memory can be reviewed, corrected and deleted.
- [ ] RAG ingestion and embeddings work.
- [ ] Vector/hybrid retrieval works.
- [ ] Retrieved sources are traceable.
- [ ] User data is isolated.

## Hands and tools
- [ ] Real tool registry exists.
- [ ] Real adapters execute.
- [ ] App launching works where supported.
- [ ] Message/email drafting works.
- [ ] Sensitive/external actions require approval.
- [ ] Execution results are verified.
- [ ] Failed/unavailable tools never claim success.

## Dashboard
- [ ] Existing dashboard is preserved and improved.
- [ ] Phone landscape layout works.
- [ ] Double tap opens it.
- [ ] Intelligence is manageable.
- [ ] Conversations and history work.
- [ ] Memory and RAG are manageable.
- [ ] Database status is real.
- [ ] Tools and approvals are manageable.
- [ ] Access/security is visible.
- [ ] Integrations and API configuration work safely.
- [ ] Settings persist.
- [ ] Health and maintenance functions work.

## Security and maintainability
- [ ] No privileged secrets in client.
- [ ] Auth and user ownership enforced.
- [ ] Approval policy enforced at trusted boundary.
- [ ] Logs redact sensitive information.
- [ ] Diagnostics are reproducible.
- [ ] Updates are reviewable and reversible.
- [ ] Documentation matches implementation.

---

# 6. SPRINT EXECUTION CONTROL

## 6.1 Mission handover template

At the end of every mission, the agent must provide:

```text
MISSION:
STATUS: PASS / FAIL / BLOCKED

COMPLETED:
- ...

FILES CREATED / MODIFIED:
- ...

TESTS RUN:
- Command:
- Result:
- Evidence:

PHYSICAL DEVICE TESTS:
- ...

KNOWN LIMITATIONS:
- ...

RISKS:
- ...

OWNER DECISIONS REQUIRED:
- ...

NEXT MISSION READINESS:
- READY / NOT READY

EXACT NEXT ACTION:
- ...
```

## 6.2 Change management
- Keep changes scoped to the current mission.
- Prefer small, reviewable commits/patches.
- Do not discard existing uncommitted user work.
- Do not rewrite project history.
- Do not push to remote unless authorised.
- Back up before schema or data changes.
- Maintain migration and rollback plans.
- Update docs when contracts or architecture change.
- Keep a changelog of decisions and deviations.

## 6.3 Stop conditions
Stop and report rather than guessing if:
- The intended repository cannot be identified.
- The intended GLB is ambiguous.
- A required credential or external account permission is unavailable.
- A destructive change has no safe rollback.
- The existing dashboard contains uncommitted owner work that would be overwritten.
- A platform limitation makes the requested behaviour impossible as specified.
- A security boundary cannot be enforced.
- A test cannot be performed but would be necessary to claim completion.

## 6.4 No fake completion
The following are not proof of completion:
- A button that only changes local state.
- A dashboard card showing a hardcoded “Connected” label.
- A tool returning `{executed: true}` without running an executor.
- A memory UI that does not persist data.
- A RAG UI without embeddings and retrieval.
- A GLB viewer that does not play real animation clips.
- A voice button that does not capture and process speech.
- A successful web build presented as proof of Android overlay behaviour.
- A screenshot presented as proof of backend execution.

---

# 7. FINAL INSTRUCTION TO THE CODING AGENT

You are not being asked to create a new chatbot, a decorative wolf screen, or a disconnected dashboard. You are being asked to turn the existing Victor project into the owner's practical, daily-use personal AI companion.

The owner gets stressed when the project becomes fragmented or overloaded with unexplained technical choices. Therefore:

- Work phase-by-phase and mission-by-mission.
- Explain decisions in plain language alongside technical documentation.
- Do not overwhelm the owner with a list of speculative technologies.
- Make the smallest sound architectural decision that achieves the required behaviour.
- Keep one source of truth for project status.
- Report exactly what works, what does not, and what evidence proves it.
- Do not claim completion based on code presence alone.
- Preserve the existing unfinished dashboard and improve it.
- Discover and use the owner's newly supplied animated GLB.
- Prioritise the actual Android phone experience.
- Keep future expansion possible without implementing every future device now.

**The final goal is simple to describe: Victor should live on the owner's phone, talk naturally, remember useful context, perform authorised daily tasks, and provide a complete mobile-landscape control centre for managing his own intelligence and capabilities.**

Build that real system. Prove it. Then call it Victor.
