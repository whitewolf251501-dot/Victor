# ROADMAP 1 — OWNER APPROVAL QUEUE

**Last Updated:** 1 January 2027 (IST)

### Completed & Live-Verified (No Action Needed)
- **`B1`** (Backup verified), **`B2`** (Phase 3 migration live), **`E1`** (Pushed `815411b` & `9dcd42a`, Vercel prod `gateway` **`HTTP 200`** + security headers), **`BLK-08`** (53 caps + 3 new adapters), **`P1-DESKTOP-PIN`** (in-place remediation), **`D1` Install & Launch** (Xiaomi `89o7dmivnjqwmzf6`, `PID=24058`, 0 crashes).

### Remaining Owner Decisions / Manual Checks Required
1. **`C1`–`C9` (Cleanup):** Approve archiving `combined_pending_migrations.sql` (`C1`) and deleting `apps/desktop/` (`C2`), legacy `(dashboard)/` (`C3`), and unused assets/backups (`C4`–`C9`).
2. **`D1` (Interactive Hardware Acceptance):** On Xiaomi `89o7dmivnjqwmzf6`, grant `SYSTEM_ALERT_WINDOW`, `CALL_PHONE`, `CAMERA`, `READ_CONTACTS` if desired, and test wake word, barge-in, `hi-IN`/`gu-IN` STT, and TTS persistence across app restart.
3. **`D2` (Release Keystore):** Decide keystore location/custody/backup strategy before creating a production signing key (`keytool -genkeypair`).
4. **`E2` (Optional External Keys):** Provide `GROQ_API_KEY`, `BRAVE_SEARCH_API_KEY`, `RESEND_API_KEY`, and/or `OPENAI_API_KEY` via Vercel Dashboard / `.env.local` if you want live secondary LLM / search / email verification. (`GEMINI_API_KEY` is already live.)
5. **`F1` (Memory Deletion Policy):**
   - **Option A — Strict L3 Forever (current):** Every memory delete requires explicit approval; zero automatic deletion.
   - **Option B — 30-Day Soft-Delete:** Deletes mark `deleted_at` (recoverable for 30 days), then `pruneExpiredMemories` permanently purges expired rows.
6. **Authenticated Prod Smoke Test:** Sign in at `https://web-kappa-three-yxcipefm7j.vercel.app/login` to confirm live Gemini chat, SSE streaming, and cross-device sync.
