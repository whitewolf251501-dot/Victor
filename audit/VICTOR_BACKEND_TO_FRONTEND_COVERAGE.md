# VICTOR BACKEND-TO-FRONTEND COVERAGE MATRIX

**Exact Totals:** **39** API route files discovered (`apps/web/src/app/api/**/route.ts`).  
**Mapping:** `BACKEND ROUTE → METHODS → CALLING CLIENT (WEB / ANDROID / AGENT) → COMPONENT / ACTION → ACCESS STATUS`

---

## 1. Complete 39-Route Coverage Table

| # | API Route | Methods | Web Caller | Android / Agent Caller | User Action / Access Status |
|---:|---|---|---|---|---|
| 1 | `/api/auth/callback` | GET | OAuth redirect | — | Auth callback (**Open redirect bug**) |
| 2 | `/api/auth/owner/change` | POST | `studio/security.tsx:127` | — | Change password & PIN |
| 3 | `/api/auth/owner/lock` | POST | `victor-app.tsx:10` | — | TopBar Lock button |
| 4 | `/api/auth/owner/login` | POST | `login/page.tsx:375`, `live-service.ts:81` | `AuthRepository.kt:186` | Sign-in / PIN |
| 5 | `/api/auth/owner/logout` | POST | `top-bar.tsx:24`, `live-service.ts:96` | `AuthRepository.kt:260` | Sign out (**Android wipes Groq key**) |
| 6 | `/api/auth/owner/recover` | POST | `login/page.tsx:421` | `AuthRepository.kt:164` | Recovery key reset |
| 7 | `/api/auth/owner/setup` | POST | `login/page.tsx:154`, `live-service.ts:68` | `AuthRepository.kt:123` | First-time owner setup |
| 8 | `/api/auth/owner/status` | GET | `login/page.tsx:50`, `live-service.ts:55` | `AuthRepository.kt:63` | Auth bootstrap check |
| 9 | `/api/devices` | GET, POST | `live-service.ts` (`useDevices`) | — *(Android uses direct PostgREST)* | Command → Devices |
| 10 | `/api/devices/pair` | POST | `live-service.ts` (`useDevices`) | `windows-agent/src/agent.ts:63` | Create/claim pairing code (**No Android caller**) |
| 11 | `/api/devices/[id]` | PATCH, DELETE | `live-service.ts` (`useDevices`) | — | Rename / revoke device |
| 12 | `/api/plans` | GET, POST, PATCH | `command/intelligence.tsx:25` (raw JSON button only) | — | **PARTIAL / DEBUG ONLY** — no real Plans UI |
| 13 | `/api/productivity/summary` | GET, POST | `command/intelligence.tsx:25` (raw JSON button only) | — | **PARTIAL / DEBUG ONLY** |
| 14 | `/api/settings/active-provider` | GET | `command/overview.tsx:44`, `studio/integrations.tsx:90` | — | Display active provider |
| 15 | `/api/settings/api-keys` | GET, POST, DELETE | `studio/integrations.tsx:89,210,272,296`, `setup/page.tsx:196`, `live-service.ts:575` | `ChatRepository.kt:105` | Save/delete API keys (**Duplicate web fetch**) |
| 16 | `/api/settings/api-keys/test` | POST | `studio/integrations.tsx:244`, `setup/page.tsx:177` | `ChatRepository.kt:123`, `cockpit.html:396` (broken) | Test provider connection (**SSRF risk**) |
| 17 | `/api/settings/preferences` | GET, POST | `live-service.ts`, `StudioThemeProvider.tsx` (dead) | — | Studio → Preferences |
| 18 | `/api/setup/migrate` | GET, POST | `setup/page.tsx:106` | — | Setup Step 2 (**3 table-probe bugs**) |
| 19 | `/api/tasks` | GET, POST, PATCH, DELETE | `live-service.ts:227,282` | — | Command → My Day / Tasks (**Duplicate fetch**) |
| 20 | `/api/victor/chat` | OPTIONS, POST | `command/chat.tsx:233`, `live-service.ts` | `ChatRepository.kt:192,219,374`, `desktop/index.html:243` | Chat / voice / approval decision |
| 21 | `/api/victor/conversations` | GET, POST | `live-service.ts` (`useConversations`) | `ChatRepository.kt:326` | Conversation list |
| 22 | `/api/victor/conversations/[id]` | GET, PATCH, DELETE | `live-service.ts` | `ChatRepository.kt:350` | Open/rename/delete thread |
| 23 | `/api/victor/gateway` | OPTIONS, GET, POST | Health/CORS alias | External native clients | **NO dedicated UI health caller** (TopBar badge hardcoded!) |
| 24 | `/api/victor/import` | POST | `command/chat.tsx:207`, `ui/file-import-card.tsx:49` | — | Upload PDF/DOCX/XLSX/ZIP |
| 25 | `/api/victor/knowledge` | GET, POST, PATCH, DELETE | `command/knowledge.tsx:44,66,94`, `live-service.ts` | — | Command & Studio → Knowledge |
| 26 | `/api/victor/knowledge/[id]` | GET, PATCH, DELETE | REST alias (no direct web UI caller) | — | External REST consumers only |
| 27 | `/api/victor/memories` | GET, POST | `live-service.ts` | `MemoriesViewModel.kt:79,108` | Command & Studio → Memory |
| 28 | `/api/victor/memories/consolidate` | GET, POST | `command/memory.tsx:28` | — | Manual Consolidate button |
| 29 | `/api/victor/memories/[id]` | GET, PATCH, DELETE | `live-service.ts` | `MemoriesViewModel.kt:133` | Edit / delete memory |
| 30 | `/api/victor/packs` | GET, POST | `studio/power-packs-panel.tsx:23,41,63` | — | Studio → Power Packs |
| 31 | `/api/victor/packs/history` | GET | `command/intelligence.tsx:25` (raw JSON button only) | — | **PARTIAL / DEBUG ONLY** |
| 32 | `/api/victor/proactive` | GET | `command/overview.tsx:43` | — | Command → Overview |
| 33 | `/api/victor/profile` | GET, PATCH | `command/intelligence.tsx:25` (raw JSON button only) | — | **NO profile edit UI** (fallback name drift: `'Commander'` vs `'Shlok'`) |
| 34 | `/api/victor/studio` | GET, POST | `studio/tools-skills.tsx:46,62`, `live-service.ts` | — | Studio settings / custom skills (**Duplicate fetch**) |
| 35 | `/api/victor/sync` | GET | **NO frontend caller found** | **NO Android caller found** | **MISSING FRONTEND ACCESS (unused endpoint)** |
| 36 | `/api/victor/system` | GET, POST | `command/intelligence.tsx:25` (raw JSON button only) | — | **PARTIAL / DEBUG ONLY** (fake checksum) |
| 37 | `/api/victor/tools` | GET, POST | `live-service.ts:476,511,607` | — | Approvals / capabilities / execution log (**Drift: 9 vs 24 device caps**) |
| 38 | `/api/victor/tools/receipt` | POST | — *(Android receipt webhook)* | `ChatRepository.kt:414` | Device verification receipt (internal/device) |
| 39 | `/api/victor/workflows/execute` | POST | **NO frontend caller found** | **NO Android caller found** | **MISSING FRONTEND ACCESS** (`studio/workflows.tsx` is mock!) |

---

## 2. Explicit Coverage Gaps

1. **API routes with ZERO frontend callers:**
   - `POST /api/victor/workflows/execute` (**MISSING FRONTEND ACCESS**)
   - `GET /api/victor/sync` (**MISSING FRONTEND ACCESS**)
   - `GET/PATCH/DELETE /api/victor/knowledge/[id]` (REST alias; web uses `?id=`)
2. **Debug-only access (raw JSON `<pre>` button, no real UI):** `/api/plans`, `/api/productivity/summary`, `/api/victor/packs/history`, `/api/victor/profile`, `/api/victor/system`.
3. **Should be exposed conversationally (not another dashboard):** `/api/victor/sync` status, `/api/victor/memories/consolidate`, `/api/victor/profile` display name, `/api/plans` multi-step progress.
4. **Should remain internal/machine-only:** `/api/victor/tools/receipt`, `/api/auth/callback`, `/api/setup/migrate` (post-setup).
5. **Broken client-side actions (UI calls stub throwing error):**
   - `command/intelligence.tsx` → `saveCapability()` (throws)
   - `studio/security.tsx` → `regenerateRecoveryKey()` (throws)
