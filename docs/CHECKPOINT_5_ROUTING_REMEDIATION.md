# CHECKPOINT 5 — SETUP ROUTING REMEDIATION (PROPOSED DIFF)

**Status:** **PROPOSED — NOT APPLIED** (awaiting owner approval).

## 1. Root Cause Confirmed
- `apps/web/src/app/setup/page.tsx:608` renders the `"Skip to Chat →"` button calling `router.push('/chat')`.
- `/chat` is a legacy redirect stub under `apps/web/src/app/(dashboard)/chat/page.tsx` that executes an extra layout auth check + `profiles` DB query before redirecting to `/command`.
- Line 219 (`handleTestAndActivateAi`) was already updated to `router.push('/command')` in Checkpoint 1; line 608 was missed.

## 2. Exact Proposed Diff (`apps/web/src/app/setup/page.tsx`)

```diff
                   <button
                     type="button"
-                    onClick={() => router.push('/chat')}
+                    onClick={() => router.push('/command')}
                     className="px-4 py-2 bg-[#1a1a24] hover:bg-[#252533] text-xs font-mono rounded-lg border border-[#2a2a3a]"
                   >
-                    Skip to Chat →
+                    Skip to Command →
                   </button>
```

## 3. Security & Regression Implications
- **Security:** None — `/command` is protected by both `middleware.ts` and its own Server Component `supabase.auth.getUser()` check.
- **Benefit:** Eliminates 2 redundant auth checks + 1 wasted `profiles` query and removes the last active reference to `app/(dashboard)/` so the legacy tree can safely be removed under the deletion checklist.
