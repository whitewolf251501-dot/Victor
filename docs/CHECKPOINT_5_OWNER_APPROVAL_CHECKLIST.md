# CHECKPOINT 5 — OWNER APPROVAL CHECKLIST

**Rule:** Reply with the numbered item IDs you approve (e.g., `"Approve A1, A2, C1"`). Unapproved items will **NOT** be executed. **Roadmap 2 remains LOCKED** regardless until all 5 gates pass.

---

### A. Small Code Fixes (Reversible, Low Risk)
- [ ] **`A1`** Apply `apps/web/src/middleware.ts` diff to allow unauthenticated `GET`/`OPTIONS` `/api/victor/gateway` ([CHECKPOINT_5_GATEWAY_REMEDIATION.md](CHECKPOINT_5_GATEWAY_REMEDIATION.md)).
- [ ] **`A2`** Apply `apps/web/src/app/setup/page.tsx:608` diff (`'/chat'` → `'/command'`, [CHECKPOINT_5_ROUTING_REMEDIATION.md](CHECKPOINT_5_ROUTING_REMEDIATION.md)).

### B. Supabase Database Operations (High Sensitivity — Back Up First)
- [ ] **`B1`** Verify `pgvector` availability (`SELECT * FROM pg_available_extensions WHERE name = 'vector';`) and confirm manual DB backup taken.
- [ ] **`B2`** Apply `supabase/migrations/20261231000001_phase3_pgvector_and_hardening.sql` ([CHECKPOINT_5_SUPABASE_EXECUTION_PLAN.md](CHECKPOINT_5_SUPABASE_EXECUTION_PLAN.md)).

### C. Deletion & Archive Operations (`CHECKPOINT_4_DELETION_REVIEW.md`)
- [ ] **`C1` [ARCHIVE]** Move `supabase/migrations/combined_pending_migrations.sql` → `supabase/archive/combined_pending_migrations.sql`.
- [ ] **`C2` [DELETE]** `apps/desktop/` (broken Electron app, 7 files, literal PIN `1234`).
- [ ] **`C3` [DELETE]** `apps/web/src/app/(dashboard)/` + `components/navigation/` + `StudioThemeProvider.tsx` *(only after **`A2`** is applied)*.
- [ ] **`C4` [DELETE]** `apps/web/src/components/victor/Wolf3DScene.tsx` + `apps/web/public/retargeted_animations.glb` (13.9 MB) + unused hooks `useNetworkStatus.ts`, `useVictorState.ts`.
- [ ] **`C5` [DELETE]** `apps/web/src/app/dashboard-custom.css` (~52 KB) + remove `@import` line in `globals.css:243`.
- [ ] **`C6` [DELETE]** Unused npm deps in `apps/web/package.json`: `@react-three/drei`, `@react-three/fiber`, `three`, `@types/three`, `class-variance-authority`.
- [ ] **`C7` [DELETE]** `apps/desktop-companion/pet_bundle_phase35_backup/` (109 files).
- [ ] **`C8` [DELETE]** `apps/desktop-companion/dist/victor-companion-phase35.exe`, `victor-companion-phase36.exe`.
- [ ] **`C9` [DELETE]** `apps/desktop-companion/tools/glb_render/.chrome-profile/` (~260 cache files).

### D. Android Device Operations
- [ ] **`D1`** Install rebuilt `app-debug.apk` (`SHA-256: 7C6ED9D684E5967E7CDF5F4EB2EE04ED0EFA24B8A4E5CE2A810DF1710408F7B6`) in-place on Xiaomi `89o7dmivnjqwmzf6` (`adb install -r`, [CHECKPOINT_5_ANDROID_INSTALLATION_PLAN.md](CHECKPOINT_5_ANDROID_INSTALLATION_PLAN.md)).
- [ ] **`D2`** Decision on release keystore creation & backup (`MF-06`).

### E. Vercel Production Deployment
- [ ] **`E1`** Deploy verified Checkpoint 1–5 changes to Vercel production and execute the 10-point smoke test ([CHECKPOINT_5_PRODUCTION_DEPLOYMENT_PLAN.md](CHECKPOINT_5_PRODUCTION_DEPLOYMENT_PLAN.md)).
- [ ] **`E2`** Decision on adding optional `GROQ_API_KEY`, `BRAVE_SEARCH_API_KEY`, and `RESEND_API_KEY` in Vercel / `.env.local`.

### F. Policy Decision
- [ ] **`F1`** Retain strict **L3 approval** on `vic.memory.delete` (current) **OR** switch to 30-day soft-delete `deleted_at` as L1/L2 (after `B2` applied).
