# MISSION M0.7 REPORT — API AUTHENTICATION STANDARDIZATION

- **MISSION ID:** `M0.7`
- **MISSION NAME:** API authentication standardization
- **STATUS:** `COMPLETE`
- **OBJECTIVE:** Ensure all authenticated Next.js API routes accept both browser session cookies and `Authorization: Bearer <jwt>` headers from Android/laptop/API clients.
- **INITIAL STATE:** 7 routes (`/api/devices`, `/api/devices/[id]`, `/api/devices/pair`, `/api/plans`, `/api/tasks`, `/api/victor/profile`, `/api/settings/active-provider`) called `supabase.auth.getUser()` directly without `authenticateRequest(request, supabase)`.
- **INVESTIGATION FINDINGS:** `gateway-core.ts` already exported `authenticateRequest()` supporting Bearer JWT validation with cookie fallback; all `/api/victor/*` (except `/profile`) and `/api/settings/api-keys*` already used it.
- **IMPLEMENTATION DETAILS:** Updated all 7 remaining routes to accept `NextRequest` and call `authenticateRequest(request, supabase)`.
- **FILES CHANGED:** [devices/route.ts](file:///D:/Victor/apps/web/src/app/api/devices/route.ts), [devices/[id]/route.ts](file:///D:/Victor/apps/web/src/app/api/devices/[id]/route.ts), [devices/pair/route.ts](file:///D:/Victor/apps/web/src/app/api/devices/pair/route.ts), [plans/route.ts](file:///D:/Victor/apps/web/src/app/api/plans/route.ts), [tasks/route.ts](file:///D:/Victor/apps/web/src/app/api/tasks/route.ts), [victor/profile/route.ts](file:///D:/Victor/apps/web/src/app/api/victor/profile/route.ts), [settings/active-provider/route.ts](file:///D:/Victor/apps/web/src/app/api/settings/active-provider/route.ts)
- **TESTS EXECUTED:** `npm run type-check`, `npm run lint`, `npm run build`
- **ACTUAL RESULTS:** All 25 Next.js routes compiled and type-checked with exit `0`.
- **INTEGRATION VERIFICATION:** Static signature and route compilation verified; live Bearer round-trips to be tested in Phase 1/E2E.
- **REMAINING RISKS:** None identified.
- **EVIDENCE:** Task `321` output (`TYPECHECK_EXIT=0`, `LINT_EXIT=0`, `BUILD_EXIT=0`).
- **GIT CHECKPOINT:** Included in Phase 0 checkpoint commit.
