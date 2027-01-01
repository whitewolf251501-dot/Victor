# VIC VOICE SPECIFICATION

**Target Qualities:** Distinctive male character voice, deep/mid-low register, raspy texture, fast expressive delivery, mischievous energy, natural Hindi + English + code-switching (Hinglish), low latency, interruptible speech, persistent settings.

**Legal & Ethical Rule:** Rocket's Hindi dub is **energy/character inspiration only**. Never scrape copyrighted film audio, download unofficial voice packs, or clone an actor without explicit permission.

## Evaluated Legal Options (Cloud & Open-Source)
| Option | Hindi / EN / Code-Switch | License / Terms | Hardware / Notes |
|---|---|---|---|
| **Gemini Live API** | 70–88+ langs, native code-mixing | Google Cloud / AI Studio ToS (commercial/API) | Cloud only; ~$0.023/min; server-minted ephemeral token |
| **OpenAI Realtime API** | Strong EN/HI | OpenAI API ToS | Cloud only; higher cost (~$0.06–0.12/min flagship) |
| **Groq Whisper v3 Turbo + Orpheus TTS** | Whisper: EN/HI/GU ($0.04/hr); Orpheus: EN-focused | Groq API ToS / Apache-2.0 weights (check provider) | Cloud only; dev free tier |
| **Kokoro TTS (82M)** | Native EN + Hindi; limited Gujarati | Apache-2.0 open weights | ~300–350 MB, 2–4 GB RAM, <2 GB VRAM GPU ideal; offline |
| **Piper TTS (ONNX)** | Community Hindi & Gujarati `.onnx` (AI4Bharat datasets) | MIT engine; verify per-voice dataset license (CC-BY/Apache) | 50–120 MB/voice, <512 MB RAM, CPU-first offline |

## Architecture
- **Configurable provider abstraction:** Gemini Live (primary online pilot) + modular pipeline fallback (Groq Whisper + streaming LLM + Kokoro/Piper TTS).
- **Persistent settings:** voice ID, speed/rate, pitch, language (`auto`, `en-IN`, `hi-IN`, `gu-IN`), barge-in sensitivity stored in central config (Phase 6).
