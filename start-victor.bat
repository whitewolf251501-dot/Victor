@echo off
title Victor Noctis 24/7 Jarvis System
cd /d "%~dp0"

echo ======================================================================
echo   VICTOR NOCTIS 2.0 - JARVIS PERSONAL INTELLIGENCE & EXECUTION HUB
echo ======================================================================
echo.
echo [1/2] Starting 24/7 Universal Gateway & Cyberpunk Command Deck...
start "Victor Web & Gateway" cmd /k "npm run dev --workspace=apps/web"

timeout /t 4 /nobreak >nul

echo [2/2] Launching Victor Native Desktop Companion...
if exist "%~dp0apps\desktop-companion\dist\victor-companion.exe" (
    tasklist /FI "IMAGENAME eq victor-companion.exe" 2>NUL | find /I /N "victor-companion.exe">NUL
    if errorlevel 1 (
        start "" "%~dp0apps\desktop-companion\dist\victor-companion.exe"
    )
) else if exist "D:\Velmora-Intelligence-Commander\package.json" (
    cd /d "D:\Velmora-Intelligence-Commander"
    start "Victor Desktop Companion" cmd /k "npm run start"
)

echo.
echo ======================================================================
echo   Victor Noctis is ONLINE.
echo   - Web Command Deck: http://localhost:3000/dashboard
echo   - Universal 24/7 Gateway: http://localhost:3000/api/victor/gateway
echo   - Desktop Overlay: Floating on screen (Alt+Space to summon/dismiss)
echo   - Android Floating HUD: APK built at apps/android/app/build/outputs/apk/debug/app-debug.apk
echo ======================================================================
pause
