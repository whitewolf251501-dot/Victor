# VICTOR EXACT DELETION MANIFEST (REQUIRES OWNER APPROVAL)

**Policy:** No destructive/irreversible deletion of apps, legacy trees, or backup directories was executed autonomously. Each item below was verified obsolete or dead via static import/reference checks.

| # | Item Path | Type | Size / Count | Reason Proven Obsolete | Defect ID | Safe to Delete? |
|---:|---|---|---|---|---|---|
| 1 | `apps/desktop/` | Directory (Electron app) | 7 files | Broken build (`noEmit: true`), literal `Owner PIN: 1234`, fake Supabase/pgvector/key-save cockpit | `CRIT-04`, `SEC-08` | **YES** (after confirming no personal dependency) |
| 2 | `apps/web/src/app/(dashboard)/` | Directory (legacy layout + 6 stubs) | 7 files | Redirect-only stubs; layout still runs auth + `profiles` query | `RED-01` | **YES** (after confirming no external bookmarks require `/chat`, `/dashboard`, etc. — or keep thin `next.config.ts` redirects) |
| 3 | `apps/web/src/components/navigation/` | Directory (`sidebar`, `mobile-nav`, `RadialCommandMenu`) | 3 files | Only imported by legacy `(dashboard)/layout.tsx` | `RED-01` | **YES** |
| 4 | `apps/web/src/components/control-studio/StudioThemeProvider.tsx` | File | 1 file | Only imported by legacy `(dashboard)/layout.tsx` | `RED-01` | **YES** |
| 5 | `apps/web/src/components/victor/Wolf3DScene.tsx` | File | 1 file | 0 imports across `apps/web/src` | `RED-02` | **YES** |
| 6 | `apps/web/public/retargeted_animations.glb` | Asset | **13.9 MB** | Only referenced by dead `Wolf3DScene.tsx` (Android/desktop have own copies) | `RED-02` | **YES** |
| 7 | `apps/web/src/app/dashboard-custom.css` | Stylesheet | ~52 KB | Dead legacy CSS imported at `globals.css:243` | `RED-04` | **YES** (remove `@import` line simultaneously) |
| 8 | `apps/web/src/hooks/useNetworkStatus.ts`, `useVictorState.ts` | Files | 2 files | 0 imports (`useNetworkStatus` also leaks timer) | `RED-05` | **YES** |
| 9 | `apps/web/package.json` deps: `@react-three/drei`, `@react-three/fiber`, `three`, `@types/three`, `class-variance-authority` | npm deps | 5 packages | 0 active imports once `Wolf3DScene.tsx` removed | `RED-03` | **YES** |
| 10 | `apps/desktop-companion/pet_bundle_phase35_backup/` | Backup dir | 109 files | Old Phase 3.5 rollback backup | `RED-10` | **YES** (after owner confirms no rollback needed) |
| 11 | `apps/desktop-companion/dist/victor-companion-phase35.exe`, `victor-companion-phase36.exe` | Old binaries | 2 files | Superseded by `victor-companion.exe` | `RED-10` | **YES** |
| 12 | `apps/desktop-companion/tools/glb_render/.chrome-profile/` | Browser cache | ~260 files | Local Chrome profile clutter | `RED-10` | **YES** |
| 13 | `supabase/migrations/combined_pending_migrations.sql` | SQL file | 514 lines | Duplicate combined file inside active `migrations/` dir (risk of double execution) | Architecture note | **MOVE** to `supabase/archive/` (do not delete history) |
