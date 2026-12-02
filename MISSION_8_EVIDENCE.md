# MISSION 8 EVIDENCE — FUNCTIONAL CONTROL CENTRE

**Status:** **TESTED** (Control Centre dashboard repaired across all 12 sections: payload mismatches fixed, real Approve/Deny VTE actions wired, live Integrations API-key CRUD & test connected, persistent preferences synced, and live subsystem telemetry rendered; interactive browser session check against deployed Supabase pending runtime verification)  
**Date:** 2026-12-02

---

## 1. Root Causes Resolved (`BLK-014`)
1. `dashboard/page.tsx` read `data.reply` instead of `data.response` on quick chat submission, causing every command response to fall back to `"Task acknowledged, boss."`.
2. RAG results rendered `r.source` / `r.content` instead of `HybridRetriever`'s actual `r.chunk?.documentId`, `r.combinedScore`, and `r.chunk?.content`.
3. Pending approval `Approve` / `Deny` buttons had no click handlers, read non-existent `app.action`, and capabilities filtered by wrong categories (`knowledge`, `productivity`, `media`).
4. Devices section read `device_name`/`device_uuid`/`platform` instead of SQL `name`/`id`/`type`/`status`.
5. Integrations rendered a static 4-row array (`'••••••••••••••••'`) instead of querying/configuring `/api/settings/api-keys` + `/api/settings/api-keys/test`.
6. Voice/Wake-Word/Companion Scale settings did not persist anywhere, and Health / Core Subsystems Matrix hardcoded `18ms`, `24h+`, and static `"Online"` statuses.

---

## 2. Changed & Added Files
- [preferences/route.ts](file:///D:/Victor/apps/web/src/app/api/settings/preferences/route.ts): Added authenticated `GET` and `POST` preferences route storing `voiceRate`, `voicePitch`, `voiceLanguage`, `wakeWordEnabled`, and `companionScale` in Supabase Auth `user_metadata.victor_preferences` (supports both Web cookie and Android Bearer sessions).
- [dashboard/page.tsx](file:///D:/Victor/apps/web/src/app/(dashboard)/dashboard/page.tsx):
  - Fixed `handleQuickSubmit` to persist `activeConversationId` and read `data.response`.
  - Fixed RAG result rendering (`r.chunk?.content`, `r.combinedScore`, `r.matchType`).
  - Wired `handleApprovalDecision` (`POST /api/victor/tools` `{ token, decision }`) to `Approve`/`Deny` buttons, aligned capability categories (`memory`, `device`, `communication`, `search`, `capability`, `task`, `system`, `conversation`), and rendered real authority levels `L0`–`L4`.
  - Aligned Devices card to Postgres `name`, `id`, `type`, `last_seen`, `status`.
  - Replaced static Integrations rows with live `/api/settings/api-keys`, `/api/settings/api-keys/test`, and `/api/settings/api-keys?provider=...` DELETE controls.
  - Added companion 3D scale slider + persistent `Save & Sync Settings` button backed by `/api/settings/preferences`.
  - Replaced hardcoded latency/uptime/subsystem statuses with live `systemHealth` API fields and labeled the Control Centre as optional companion tooling.

---

## 3. Verification Output (Observed)
1. `npm run type-check`: **EXIT 0** (`3/3` packages pass).
2. `npm test`: **EXIT 0** (`@victor/core`: `158/158` pass across `23` suites).
3. `npm run build`: **EXIT 0** (`4/4` packages pass; Next.js `25/25` routes including `/dashboard` and `/api/settings/preferences` built cleanly).

---

## 4. Remaining Blockers
- Live interactive browser verification against an active Supabase user session and Android physical device remains pending Mission 9 environment availability (`BLK-018`).
