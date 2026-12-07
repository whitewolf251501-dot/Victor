# MISSION M0.6 REPORT — VTE REPLAY PROTECTION AND CAPABILITY CONSISTENCY

- **MISSION ID:** `M0.6`
- **MISSION NAME:** VTE replay protection and capability consistency
- **STATUS:** `COMPLETE`
- **OBJECTIVE:** Eliminate TOCTOU approval replay races in Supabase mode, preserve audit context, and align L3 capability tiers between `@victor/core` and Android.
- **INITIAL STATE:** `ApprovalManager.consumeInSupabase` and `/api/victor/chat` + `/api/victor/tools` updated `consumed_at` without `.is('consumed_at', null)` in the `UPDATE`; `AuthorityEngine.logAudit` computed unused `sanitizedParams`; `DeviceActionExecutor` and `OfflineDirectiveFallback` allowed `vic.app.launch` as L2 without approval despite `BUILTIN_CAPABILITIES` defining it as L3; `executeSendNotification` had no retry wait for async `NotificationManager`.
- **INVESTIGATION FINDINGS:** Confirmed `mission5-adapters.test.ts` mock `chain.eq()` mutated rows eagerly before `then()`, masking `UPDATE` predicate semantics.
- **IMPLEMENTATION DETAILS:**
  1. Added atomic conditional `UPDATE` predicates (`.is('consumed_at', null).is('denied_at', null)` + `.select('token')`) in `ApprovalManager` (`confirmInSupabase`, `consumeInSupabase`, `denyInSupabase`) with backward-compatible builder checks.
  2. Routed device approval consumption in `chat/route.ts` and `tools/route.ts` through `authorityEngine.getApprovalManager().consumeApproval(...)` and added `pendingAction` to LLM-inferred `modelActionIntent` L3 responses.
  3. Included bounded sanitized param summary in `AuthorityEngine.logAudit`.
  4. Added `"vic.app.launch"` to `DeviceExecutionPolicy.L3_CAPABILITIES`, removed offline `vic.app.launch` bypass from `OfflineDirectiveFallback.kt`, added bounded active-notification poll in `executeSendNotification`, and updated `ExecutionMission5Test.kt` + `SecurityMission7Test.kt`.
  5. Fixed `mission5-adapters.test.ts` mock `update` timing and added concurrent race consumption test.
- **FILES CHANGED:** [approval-manager.ts](file:///D:/Victor/packages/core/src/vte/approval-manager.ts), [authority-engine.ts](file:///D:/Victor/packages/core/src/vte/authority-engine.ts), [mission5-adapters.test.ts](file:///D:/Victor/packages/core/test/vte/mission5-adapters.test.ts), [chat/route.ts](file:///D:/Victor/apps/web/src/app/api/victor/chat/route.ts), [tools/route.ts](file:///D:/Victor/apps/web/src/app/api/victor/tools/route.ts), [DeviceActionExecutor.kt](file:///D:/Victor/apps/android/app/src/main/java/com/velmora/vic/execution/DeviceActionExecutor.kt), [OfflineDirectiveFallback.kt](file:///D:/Victor/apps/android/app/src/main/java/com/velmora/vic/reliability/OfflineDirectiveFallback.kt), [ExecutionMission5Test.kt](file:///D:/Victor/apps/android/app/src/test/java/com/velmora/vic/execution/ExecutionMission5Test.kt), [SecurityMission7Test.kt](file:///D:/Victor/apps/android/app/src/test/java/com/velmora/vic/security/SecurityMission7Test.kt)
- **TESTS EXECUTED:** `npx --yes tsx --test test/**/*.test.ts` (uncached); `.\gradlew.bat testDebugUnitTest --no-daemon`.
- **ACTUAL RESULTS:** `@victor/core`: `159/159` passed across `23` suites (`CORE_TEST_EXIT=0`); Android: `29/29` passed across `6` suites (`GRADLE_ALL_EXIT=0`).
- **INTEGRATION VERIFICATION:** Concurrent race test passes against stateful mock; live Postgres concurrency check pending live DB session.
- **REMAINING RISKS:** `audit_log` RLS still requires `SUPABASE_SERVICE_ROLE_KEY` for server inserts.
- **EVIDENCE:** Task `347` and Task `348` outputs.
- **GIT CHECKPOINT:** Included in Phase 0 checkpoint commit.
