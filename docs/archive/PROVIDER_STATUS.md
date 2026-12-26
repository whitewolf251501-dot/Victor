# PROVIDER STATUS — VICTOR NOCTIS

Last Checked: 2026-12-23

| Provider / Service | Config Source | Status | Observed Result |
|---|---|---|---|
| **Google Gemini (`GEMINI_API_KEY`)** | `.env.local` (set, len=53) | **Degraded (Transient 503)** | Key reaches `generativelanguage.googleapis.com`. `gemini-3.5-flash` returned `HTTP 503 UNAVAILABLE` (high demand). `gemini-2.5-flash` & `gemini-2.0-flash` returned `HTTP 404` (deprecated). |
| **OpenAI / Compatible (`OPENAI_API_KEY`)** | Not configured | **Not Configured** | No fallback OpenAI-compatible key in `.env.local`. |
| **Groq (`GROQ_API_KEY`)** | Not configured | **Not Configured** | No Groq key in `.env.local`. |
| **Brave Search (`BRAVE_SEARCH_API_KEY`)** | Not configured | **Degraded (Fallback active)** | Falls back to DuckDuckGo Instant Answer API. Note: user-saved Brave key in `user_api_settings` is not yet wired to `vic.web.search`. |
| **Resend / Email (`RESEND_API_KEY`)** | Not configured | **Not Configured** | `emailSendAdapter` refuses fake delivery (`EMAIL_PROVIDER_UNCONFIGURED`); `emailDraftAdapter` works locally/DB. |
| **Supabase (`NEXT_PUBLIC_SUPABASE_URL`)** | `.env.local` (`seaicpwexrhauggyvsjl.supabase.co`) | **Broken / Unreachable** | DNS lookup returns `ENOTFOUND` / `NXDOMAIN` (verified against `8.8.8.8`). Live DB, Auth, Storage, and Realtime are blocked until updated. |
