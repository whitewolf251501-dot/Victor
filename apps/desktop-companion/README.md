# Victor Noctis — Native Desktop Companion

Lightweight, transparent, always-on-top Windows desktop companion built with **Rust + Win32 (`UpdateLayeredWindow`) + embedded 2D RGBA WebP animation sequences**. Completely independent of Victor's backend, memory, voice, and authentication.

## Features
- Pure native Win32 process (no Electron, WebView, Python, or Qt runtime).
- Single-instance named mutex (`Local\VictorNoctisDesktopCompanion`).
- Per-Monitor DPI-Aware v2 with multi-monitor work-area clamping.
- Lazy state decoding with LRU cache eviction (keeps `idle` + up to 2 active states decoded).
- Drag anywhere with mirrored horizontal running gait (`running-right` / `running-left`).
- Remembered window position in `%LOCALAPPDATA%\VictorCompanion\state.json`.
- English system-tray & right-click menu: all states, Visible, Pause, Reduced Motion, Click-Through, Return Home, Exit.
- Auto-hiding layered notification toast bubble (`WS_EX_NOACTIVATE | WS_EX_TRANSPARENT`).
- Loopback-only (`127.0.0.1:47821`) token-authenticated HTTP/JSON bridge.
- Enforces Victor's **AC-04 invariant**: `success` requires `verifiedExecutionId`.

## Build & Self-Test
```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\build_exe.ps1
```

## Replacing / Upgrading 2D Artwork (Android-Reusable Format)
Every animation state lives under `pet_bundle/animations/<state>/001.webp ... 012.webp` on a shared `256x320` transparent RGBA canvas described by `pet_bundle/desktop_pet.json`.
To swap in higher-fidelity hand-drawn or custom-illustrated 2D wolf frames, replace the WebP files with matching dimensions (or update `frameWidth`/`frameHeight` in `desktop_pet.json`) and re-run `scripts/build_exe.ps1`. The same manifest and WebP frame folders can be reused directly on Android.

## Local Loopback Bridge API
Token file: `%LOCALAPPDATA%\VictorCompanion\bridge.token` (regenerated on every launch).
Header required on all `POST` endpoints: `X-Victor-Bridge-Token: <token>`.

- `GET  http://127.0.0.1:47821/v1/health`
- `POST http://127.0.0.1:47821/v1/state` — `{ "state": "listening|thinking|speaking|notification|success|error|offline|idle", "verifiedExecutionId"?: "...", "caption"?: "...", "ttlMs"?: 4500 }`
- `POST http://127.0.0.1:47821/v1/notify` — `{ "title": "...", "body"?: "...", "ttlMs"?: 5000 }`
- `POST http://127.0.0.1:47821/v1/window` — `{ "action": "show|hide|home|pause|resume|reduced-motion|click-through" }`

## Rollback
1. Exit from tray menu or run `Stop-Process -Name victor-companion -ErrorAction SilentlyContinue`.
2. Delete `D:\Victor\apps\desktop-companion\` and `%LOCALAPPDATA%\VictorCompanion\`.
