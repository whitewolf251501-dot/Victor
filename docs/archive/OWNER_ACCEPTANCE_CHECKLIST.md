# OWNER ACCEPTANCE CHECKLIST — VICTOR

Run these checks personally after signing in and connecting hardware/credentials:

- [ ] **1. Live LLM Tool Calling (Web `/command` or `live-tool-smoke.ts`):**
  - Run `npx tsx apps/web/scripts/live-tool-smoke.ts` (when authorized) or test in `/command`:
  - Ask a normal question -> verify direct answer without tool execution.
  - Ask for a web search -> verify `vic_web_search` executes and cites real results.
  - Ask to send an email (`vic_email_send`) -> verify L3 approval prompt appears and nothing sends until you approve.
- [x] **2. Electron Desktop (`apps/desktop`) Runtime & Startup:**
  - Electron binary installed and `ELECTRON_ALIVE_AFTER_3S=True` verified; visually inspect `petWindow` / `cockpitWindow` via `npm --workspace=@victor/desktop run start`.
- [ ] **3. Physical Android Device (`BLK-018`):**
  - Connect phone via USB (`adb devices -l`), install debug APK, sign in on `LoginScreen`, and test manual mic + TTS + MediaProjection vision capture.
- [ ] **4. Windows Background Agent (`apps/windows-agent`):**
  - Pair agent via `/api/devices/pair` and verify allowlisted `file.read` / `shell.exec` + `audit.jsonl`.
- [ ] **5. Production Deploy (When Authorized):**
  - Authorize Vercel team `team_JnDsls4Vy1GxMM27EhQZ1BYq` deploy and re-run smoke checks on `/login`, `/api/auth/owner/status`, and `/api/victor/chat`.
