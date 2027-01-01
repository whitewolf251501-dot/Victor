# VICTOR APPROVALS, PERMISSIONS & AUTONOMY AUDIT

## 1. Current VTE State vs. Reality

- **Engine:** `AuthorityEngine` + `ApprovalManager` (`packages/core/src/vte/`). 5-minute TTL, SHA-256 `payloadHash`, single-use `consumed_at` guard in Supabase `pending_approvals`.
- **Critical Bugs & Bypasses Found:**
  1. **`chat/route.ts:911` (`forget X`)** hard-deletes memories directly — **bypasses `vic.memory.delete` (L3)**.
  2. **`tool-orchestrator.ts:1322`** routes `vic.task.list`, `vic.task.update`, `vic.task.complete`, and `vic.skill.execute` straight to `skill-engine.ts` — **bypasses `BUILTIN_CAPABILITIES`, `AuthorityEngine`, and `audit_log`**.
  3. **`apps/windows-agent/src/cli.ts:242-254`** `POST /v1/action` uses `async () => body.approved === true` — caller with `agent.token` can **self-approve** actions with no human prompt.
  4. **`authority-engine.ts:144-174`** returns temporary UUID synchronously while creating real UUID inside async `createApproval()`.
  5. **`idempotency-manager.ts:18-20`** is 100% in-memory despite accepting `supabase` client — no cross-instance replay protection.
  6. **`command/intelligence.tsx:46-54`** renders fake Approval toggles that unconditionally throw.
  7. **No undo / soft-delete / rollback** for memory deletes, task deletes, file writes, or emails.
  8. **Audit log failures silently swallowed** (`authority-engine.ts:563-595`).

---

## 2. Recommended Permission Classification (L0–L3)

*(Preserves Victor's L4 Prohibited hard-deny boundary; reduces unnecessary friction without weakening security.)*

| Level | Policy | Actions Belonging Here | Change from Current |
|---|---|---|---|
| **LEVEL 0 — Read-Only (Auto)** | Auto-allowed, audited lightly | `vic.memory.read`, `vic.conversation.read`, `vic.device.status`, `vic.device.info`, `vic.web.search`, `vic.web.fetch`, `vic.task.list`, document parsing (`unpdf`, `docx`, `xlsx`, `csv`) | Register `vic.task.list` in VTE |
| **LEVEL 1 — Reversible, Low-Risk (Auto)** | Auto-execute with undo/soft-delete or draft-only | `vic.message.draft`, **`vic.whatsapp.send`** (only opens pre-filled intent — user still taps Send!), `vic.search.prepare`, `vic.memory.save`, `vic.memory.update` (with history), `vic.file.write` **new file inside `.victor-workspace` sandbox**, `vic.app.launch` (allowlisted safe apps: Calendar, Calculator, Maps, Music) | Reclassify `vic.whatsapp.send` (was L3), safe `vic.app.launch` (was L3), new sandboxed `vic.file.write` (was L3) |
| **LEVEL 2 — External / Consequential (Confirm once per exact action or scoped rule)** | Prompt user with exact payload summary; 5-min single-use token | `vic.email.send`, `vic.message.send`, `vic.call.make`, `vic.file.write` overwriting existing file, `vic.memory.delete` (if soft-delete 30-day bin added), `vic.app.launch` (banking/sensitive apps) | Keep explicit confirm; add soft-delete so accidental deletes are reversible |
| **LEVEL 3 — Destructive / Financial / Security-Sensitive / Irreversible** | Mandatory explicit owner confirm + fresh auth/PIN if sensitive; never auto | Permanent hard delete (`vic.memory.delete` hard, `vic.task.delete`), `vic.terminal.execute`, `vic.system.reboot`, Windows Agent shell/file outside workspace, API key changes | Enforce `forget X` through this path (or soft-delete L1/L2) |
| **PROHIBITED (Legacy L4 — Always Deny)** | Hard deny always, never attempt | `vic.system.wipe_audit_log`, `vic.system.admin`, `vic.auth.bypass`, `vic.data.export.all` | Unchanged |

---

## 3. Eliminating Friction Without Sacrificing Security
1. **Fix `emailSendAdapter` receipt** (`communication.adapter.ts`) so owners don't re-send already-sent emails thinking they failed.
2. **Add 30-day soft-delete (`deleted_at`)** on `memories` and `productivity_items` to turn terrifying irreversible deletes into calm, reversible actions with one-click Undo.
3. **Remove non-functional Approval toggles** in `command/intelligence.tsx` and replace with clear L0–L4 badges + link to Studio Security.
4. **Fix `forget X` bypass** and wire `vic.task.*` + `vic.skill.execute` through `AuthorityEngine` so every action shares one unified, auditable policy.
5. **Persist `IdempotencyManager` to `idempotency_records`** so approved actions never execute twice across serverless retries.
