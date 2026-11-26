# Victor Noctis 2.0 - Jarvis Unified Runner
$host.UI.RawUI.WindowTitle = "Victor Noctis 24/7 Jarvis System"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "======================================================================" -ForegroundColor Cyan
Write-Host "  VICTOR NOCTIS 2.0 - JARVIS PERSONAL INTELLIGENCE & EXECUTION HUB   " -ForegroundColor White
Write-Host "======================================================================" -ForegroundColor Cyan
Write-Host ""

Write-Host "[1/2] Starting 24/7 Universal Gateway & Cyberpunk Command Deck..." -ForegroundColor Yellow
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$Root'; npm run dev --workspace=apps/web"

Start-Sleep -Seconds 4

Write-Host "[2/2] Launching Desktop Frameless Floating Companion Overlay..." -ForegroundColor Yellow
if (Test-Path "D:\Velmora-Intelligence-Commander\package.json") {
    Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location 'D:\Velmora-Intelligence-Commander'; npm run start"
}

Write-Host ""
Write-Host "======================================================================" -ForegroundColor Green
Write-Host "  Victor Noctis is ONLINE." -ForegroundColor Green
Write-Host "  - Command Deck:           http://localhost:3000/dashboard" -ForegroundColor White
Write-Host "  - Universal 24/7 Gateway: http://localhost:3000/api/victor/gateway" -ForegroundColor White
Write-Host "  - Desktop Overlay:        Floating on screen (Alt+Space)" -ForegroundColor White
Write-Host "  - Android Floating HUD:   apps/android/app/build/outputs/apk/debug/app-debug.apk" -ForegroundColor White
Write-Host "======================================================================" -ForegroundColor Green
