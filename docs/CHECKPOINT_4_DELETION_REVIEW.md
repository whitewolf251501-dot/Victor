# CHECKPOINT 4 — DELETION MANIFEST REVIEW

**Mode:** Strictly Read-Only static reference verification. **Zero deletions executed.**

| # | Item Path | Verified References | Classification | Risk / Notes |
|---:|---|---|---|---|
| 1 | `apps/desktop/` (Electron, 7 files) | Legacy broken app (`noEmit: true`, hardcoded PIN `1234`) | **DELETE** | Zero web/Android deps; confirm no personal shortcut relies on it. |
| 2 | `apps/web/src/app/(dashboard)/` (7 files) | Only referenced by `setup/page.tsx:608` (`router.push('/chat')`) and dead legacy nav components | **ARCHIVE / DELETE** | First change `setup/page.tsx:608` to `/command` (or add `next.config.ts` redirect rules for `/chat`, `/dashboard`, `/memories`, `/productivity`, `/settings`, `/studio`). |
| 3 | `apps/web/src/components/navigation/` (3 files) | Only imported by dead `app/(dashboard)/layout.tsx` | **DELETE** | Delete together with item #2. |
| 4 | `apps/web/src/components/control-studio/StudioThemeProvider.tsx` | Only imported by dead `app/(dashboard)/layout.tsx` | **DELETE** | Delete together with item #2. |
| 5 | `apps/web/src/components/victor/Wolf3DScene.tsx` | Referenced only inside dead `hooks/useVictorState.ts` | **DELETE** | Delete together with items #6 and #8. |
| 6 | `apps/web/public/retargeted_animations.glb` (13.9 MB) | Referenced only by dead `Wolf3DScene.tsx` | **DELETE** | Android & desktop-companion keep their own copies; saves 13.9 MB public asset weight. |
| 7 | `apps/web/src/app/dashboard-custom.css` (~52 KB) | Imported only by `apps/web/src/app/globals.css:243` | **DELETE** | Remove `@import` line in `globals.css` in the same commit & run `next build`. |
| 8 | `apps/web/src/hooks/useNetworkStatus.ts`, `useVictorState.ts` | Zero active imports outside themselves | **DELETE** | Safe (`useNetworkStatus` also leaks timeout). |
| 9 | `apps/web/package.json` deps: `@react-three/drei`, `@react-three/fiber`, `three`, `@types/three`, `class-variance-authority` | Zero active imports outside dead `Wolf3DScene.tsx` | **DELETE** | Uninstall after deleting item #5; run `npm run build`. |
| 10 | `apps/desktop-companion/pet_bundle_phase35_backup/` (109 files) | Historical Phase 3.5 backup | **ARCHIVE / DELETE** | Confirm no rollback needed to Phase 3.5 before deleting. |
| 11 | `apps/desktop-companion/dist/victor-companion-phase35.exe`, `victor-companion-phase36.exe` | Superseded by `victor-companion.exe` | **DELETE** | Keep `victor-companion.exe`. |
| 12 | `apps/desktop-companion/tools/glb_render/.chrome-profile/` | Local Chrome cache (~260 files) | **DELETE** | Safe generated cache clutter. |
| 13 | `supabase/migrations/combined_pending_migrations.sql` | **0** code references | **ARCHIVE** | Move to `supabase/archive/` (do not delete history; prevents accidental duplicate run). |
