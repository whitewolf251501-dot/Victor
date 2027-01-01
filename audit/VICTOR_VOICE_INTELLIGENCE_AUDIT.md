# VICTOR VOICE & INTELLIGENCE OPTIMIZATION AUDIT

## 1. Current Voice Pipeline Reality

| Surface | STT | LLM Transport | TTS | Barge-In | Multilingual (EN/Hinglish/GU) | Critical Defects |
|---|---|---|---|---|---|---|
| **Web (`apps/web`)** | Web Speech API (`useVoiceInput.ts`, `850ms` silence / `450ms` final) | `POST /api/victor/chat` (fake sentence-split SSE!) | Web Speech Synthesis (`useVoiceOutput.ts`, `rate: 1.02, pitch: 0.96`) | Partial (manual cancel) | Browser-dependent (`webkitSpeechRecognition`) | Chromium-only; no true streaming; doc drift (`AGENTS.md` claims 1.5s, 0.9/0.85) |
| **Android (`apps/android`)** | Vosk offline wake word (`en-IN` only) + Android `SpeechRecognizer` (1.5s silence) | `POST /api/victor/chat` (30s SSE total timeout!) | Android `TextToSpeech` | **Broken** (wake word stuck paused!) | **Broken** (`VoiceInputManager.kt:172-180` forces `hi`/`gu` → `en-IN`!) | Sign-out wipes Groq key; TTS settings lost on restart; `speak()` fails before async `onInit`; 1.2s debounce |
| **Electron (`apps/desktop`)** | Web Speech API (`lang = 'en-US'`) | Hardcoded `localhost:3000` (no auth) | `speechSynthesis` | **None** | **English-only** | Broken build (`noEmit: true`) |

**Current End-to-End Turn Latency (Estimated Breakdown):**
`Silence wait (850–1500ms)` + `Auth double RTT (~150–400ms)` + `Embedding + Memory + RAG JS scan (~300–1500ms)` + `Full non-streaming LLM + up to 4 tool steps (1500–4500ms+ timeout!)` + `TTS init/first audio (200–600ms)` ≈ **3.0s – 8.5s+** per spoken turn.

---

## 2. Voice-First Provider & Open-Source Comparison (2025–2026 Research)

| Option | Architecture | E2E Latency | Accuracy & Multilingual (EN / HI / GU) | Streaming & Barge-In | Hardware / Offline | Cost & Free Tier | Privacy & Integration |
|---|---|---|---|---|---|---|---|
| **Gemini Live API** | Native Speech-to-Speech (WebSocket) | **Sub-second** (eliminates STT→LLM→TTS round trips) | **70–88+ langs**, automatic code-mixing (Hinglish!) | Full streaming + native barge-in + Duplex option | Cloud only (no offline) | ~$3/1M audio in (~$0.005/min), ~$12/1M audio out (~$0.018/min); limited AI Studio free tier. Context accumulates across turns. | Google cloud; **lowest friction** (Victor already uses Gemini!) |
| **OpenAI Realtime API** | Native Speech-to-Speech (WebRTC / WS) | **200–500ms** | Strong EN/HI, weaker GU vs Gemini | Full streaming + native barge-in | Cloud only | Flagship: ~$0.06–0.12/min; Mini: ~$0.02–0.05/min (cached). Paid only. | OpenAI cloud; higher cost than Gemini Live |
| **Groq Whisper v3 Turbo + Orpheus TTS** | Fast STT + LLM + TTS pipeline | ~600–1200ms combined | Whisper v3 Turbo: strong EN/HI/GU; Orpheus TTS: English-focused | Fast streaming; app-managed barge-in | Cloud only | Whisper Turbo: **$0.04/hr**; Whisper v3: **$0.111/hr**; Orpheus: ~$22/1M chars. Generous dev free tier. | Groq cloud; keeps existing Victor tool/VTE pipeline intact |
| **Kokoro TTS (82M)** | Local neural TTS | **<180ms GPU**; slower on CPU | Native EN + **Hindi**; limited Gujarati (community only) | Sentence-chunked streaming | ~300–350 MB, 2–4 GB RAM, <2 GB VRAM (GPU ideal); **Offline** | Free / open-source | 100% local/private; moderate setup |
| **Piper TTS (ONNX)** | Ultra-light local VITS TTS | Very fast on **CPU** | Community `.onnx` voices for **Hindi & Gujarati** | Sentence-by-sentence streaming | **50–120 MB/voice**, <512 MB RAM; **Offline** (Raspberry Pi / edge) | Free / open-source | 100% local/private; less natural than Kokoro |

---

## 3. Recommended Voice-First Architecture for Victor

**Primary Mode (Online): Hybrid Unified Speech-to-Speech + VTE Tool Bridge**
- **Primary engine:** **Gemini Live API** (WebSocket via short-lived ephemeral token minted by authenticated Victor API route — never expose master key on client!). Eliminates STT → HTTP → LLM → TTS round trips, delivers sub-second barge-in, native English/Hinglish/Gujarati code-mixing, and costs **~$0.023/min** (~3–5× cheaper than OpenAI Realtime flagship).
- **Critical constraint:** Route every tool call / memory write / L3 approval from the Live session through Victor's existing `@victor/core` `AuthorityEngine` & `CapabilityInvoker` so voice **never** bypasses VTE security or memory truth.
- **Secondary / Cheap Fallback (Pipeline Mode):** **Groq Whisper Large v3 Turbo STT** ($0.04/hr) → **true token-streaming LLM** (Gemini Flash / Groq) → **Kokoro TTS** (EN/HI) or **Piper TTS** (GU/offline CPU).
- **Text Interaction:** Always preserved as first-class fallback in `/command` Chat and Android `ChatScreen`.
- **Offline Wake Word:** Keep Vosk on Android (fix `VoiceSessionCoordinator` barge-in resume bug first!).

---

## 4. Immediate Fixes Before Adopting Live Audio
1. Replace fake sentence-split SSE (`chat/route.ts:1205`) with true token streaming.
2. Fix Android wake-word resume after `interruptSpeech()` (`VoiceSessionCoordinator.kt:125-203`).
3. Load persisted TTS settings on Android `VoiceOutputManager.initialize()` (`:46-55`).
4. Remove forced `hi`/`gu` → `en-IN` override (`VoiceInputManager.kt:172-180`).
5. Raise Android SSE timeout (`ChatRepository.kt:70`) and fix `ModelRouter` 4.5s timeout (`gateway-core.ts:206`).
