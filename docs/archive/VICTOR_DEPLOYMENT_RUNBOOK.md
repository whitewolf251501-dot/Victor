# VICTOR NOCTIS — DEPLOYMENT RUNBOOK

**Date:** 2026-12-08  
**GitHub Origin:** `https://github.com/whitewolf251501-dot/Victor.git` (`whitewolf251501-dot`, branch `main`)  
**Canonical Web Target:** `https://web-kappa-three-yxcipefm7j.vercel.app`  

---

## 1. Prerequisites & Environment Variables

Required in `apps/web/.env.local` (for local run) and Vercel Project Environment Settings (never commit secrets):
- `NEXT_PUBLIC_SUPABASE_URL` — Supabase project URL (`https://seaicpwexrhauggyvsjl.supabase.co`)
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` — Supabase public anon key
- `SUPABASE_SERVICE_ROLE_KEY` — Server-only Supabase service key (used by VTE `AuthorityEngine` & admin routes)
- `GEMINI_API_KEY` — Primary Gemini intelligence key (`gemini-3.5-flash` + `gemini-embedding-001`)
- Optional integrations: `GROQ_API_KEY`, `OPENAI_API_KEY`, `BRAVE_SEARCH_API_KEY`, `RESEND_API_KEY` / `EMAIL_WEBHOOK_URL`, `EMAIL_FROM_ADDRESS`

---

## 2. Database Migration Procedure (Additive & Safe)
1. Ensure backup/snapshot is taken in Supabase Dashboard before applying new schema changes.
2. Apply pending additive migration when authorized:
   - [20261208000001_productivity_mvp.sql](file:///D:/Victor/supabase/migrations/20261208000001_productivity_mvp.sql) (`public.productivity_items` + RLS policies).
   - *Note:* If not yet applied, `ProductivityManager` automatically falls back to `public.tasks` (`[VIC_PROD_V1]` encoding) with zero 500 errors.

---

## 3. Web Build & Staging/Production Deployment
```powershell
# 1. Verify full monorepo checks locally
npm run type-check
npm run lint
Push-Location D:\Victor\packages\core; npx --yes tsx --test test/**/*.test.ts; Pop-Location
Push-Location D:\Victor\apps\web; npx --yes tsx --test test/**/*.test.ts; Pop-Location
npm run build

# 2. Push to origin/main ONLY with explicit owner authorization
# git push origin main

# 3. Deploy Web to Vercel (when authorized)
# vercel --cwd apps/web --prod
```

---

## 4. Android Build & Physical Device Installation (`EXT-001`)
```powershell
# 1. Verify unit tests & assemble debug APK
Push-Location D:\Victor\apps\android
.\gradlew.bat testDebugUnitTest assembleDebug --no-daemon
Pop-Location

# 2. Connect physical Android device (USB Debugging enabled) & verify ADB
adb devices -l

# 3. Install debug APK onto connected device
adb install -r D:\Victor\apps\android\app\build\outputs\apk\debug\app-debug.apk
```
**Post-Install Physical Verification Checklist:**
1. Sign in via Supabase email session inside Android app.
2. Grant `SYSTEM_ALERT_WINDOW` (overlay), `RECORD_AUDIO`, Accessibility Service (optional screen context), and Default Assistant (`VoiceInteractionService`).
3. Verify floating 3D/2D companion drag, tap/double-tap, wake-word, SSE streaming chat, and L3 `Approve`/`Deny` device action execution.
