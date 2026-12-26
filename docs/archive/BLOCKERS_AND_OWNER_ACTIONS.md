# BLOCKERS AND OWNER ACTIONS — VICTOR

| ID | Blocker | Type | Exact Owner Action Required |
|---|---|---|---|
| **BLK-018 (PARTIAL)** | Physical phone `89o7dmivnjqwmzf6` connected & cold-launched (`652ms`, `0` crashes); interactive sign-in & spoken/MediaProjection test pending | Hardware / Owner UI | Sign in on `LoginScreen` on `89o7dmivnjqwmzf6` and run manual mic + TTS + MediaProjection vision check. |
| **BLK-ELEC (RESOLVED)** | Electron binary installed (`node_modules\.bin\electron.cmd`) & startup verified (`ELECTRON_ALIVE_AFTER_3S=True`) | Resolved | Optional: launch interactively (`npm --workspace=@victor/desktop run start`) to visually verify `petWindow` / `cockpitWindow`. |
| **BLK-LLM-LIVE** | Live `generateWithTools()` completion not executed | Cost / Policy | Run `npx tsx apps/web/scripts/live-tool-smoke.ts` or test tool calling in `/command` once authorized. |
| **BLK-VERCEL** | Vercel production redeploy (`prj_ku1SQcGcZF0exQwM37XAsdcZ83mo`) | Authorization | Authenticate Vercel CLI under `team_JnDsls4Vy1GxMM27EhQZ1BYq` and authorize deploy. |
