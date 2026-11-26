# VICTOR DASHBOARD AUDIT & PRESERVATION PLAN
**Date:** 2026-11-26  
**Auditor:** Senior Mobile Product Designer & Full-Stack Integration Engineer  
**Source Asset:** `.scratch_dashboard` & `C:\Users\shlok\Downloads\victor-dashboard (1).zip`  
**Target:** Android Phone Mobile-Landscape Control Centre  

---

## 1. Discovered Dashboard Inventory & Status

| Screen / Component | Discovered Location | Real Backend Integration Status | Preservation & Improvement Plan |
|---|---|---|---|
| **Command Center (Home)** | `components/dashboard/dashboard-home.tsx` | Partially Wired (`/api/settings/active-provider`, `/api/victor/memories`) | **Preserve & Extend**: Surface live companion state, pending approvals, recent activity, system health. |
| **Conversations / Chat** | `components/dashboard/chat-page.tsx` | Fully Wired (`/api/victor/chat`, `/api/victor/conversations`) | **Preserve**: Retain GPT-style chat thread, voice auto-submit, wolf avatar reactivity. |
| **Memory Management** | `components/dashboard/memory-page.tsx` | Wired (`/api/victor/memories` CRUD) | **Preserve & Extend**: Add provenance badge, relevance search test, and category filters. |
| **Knowledge / Files (RAG)**| `components/dashboard/files-page.tsx` | Static UI (mock document list) | **Improve**: Connect to document chunking, embedding generation, and vector retrieval test endpoints. |
| **Tasks & Plans** | `components/dashboard/tasks-page.tsx` | Partially Wired (`/api/plans`, `/api/tasks`) | **Preserve**: Wire DAG execution timeline and step progress events. |
| **Tools & Capabilities** | `components/dashboard/tools-page.tsx` | Partially Wired (19 capabilities in registry) | **Improve**: Display authority level L0-L4, live status, and approval request modal. |
| **Settings & Integrations**| `components/dashboard/settings-page.tsx`| Wired (`/api/settings/api-keys`, active provider) | **Preserve**: Masked API key display, rotation flow, TTS rate & voice personality sliders. |
| **3D Wolf Companion** | `components/dashboard/victor-wolf.tsx` | Functional WebGL with fallback | **Preserve**: Dynamic animation clip triggering from speech/thinking states. |
| **Workspace Navigation** | `components/dashboard/workspace-shell.tsx`| Responsive sidebar + command modal | **Adapt**: Adapt into phone landscape rail navigation with full touch responsiveness. |

---

## 2. Mobile Landscape Adaptations Needed for Android Phone
1. **Viewport Tuning:** Ensure viewport meta handles safe areas (`viewport-fit=cover`, notched screen landscape padding).
2. **Compact Navigation Rail:** In phone landscape (e.g. 915x412 on Redmi Note 12 Pro+), replace wide desktop sidebar with a 56px compact navigation rail with icon tooltips or collapsible drawer.
3. **Touch Density:** All interactive buttons and cards maintain a minimum 48x48dp touch target with active tactile feedback.
4. **Orientation Resilience:** Ensure layout smoothly switches between portrait companion controls and full landscape command deck.
