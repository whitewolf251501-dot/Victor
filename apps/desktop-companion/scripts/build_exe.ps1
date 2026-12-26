$ErrorActionPreference = "Stop"

$cargoBin = Join-Path $env:USERPROFILE ".cargo\bin"
if ((Test-Path (Join-Path $cargoBin "cargo.exe")) -and -not ($env:Path -split ';' | Where-Object { $_ -eq $cargoBin })) {
  $env:Path = "$cargoBin;$env:Path"
}
if (-not (Get-Command cargo -ErrorAction SilentlyContinue)) {
  throw "Rust/Cargo is missing. Install with: winget install Rustlang.Rustup"
}

$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$vswhere = "${env:ProgramFiles(x86)}\Microsoft Visual Studio\Installer\vswhere.exe"
if (-not (Test-Path $vswhere)) {
  throw "MSVC Build Tools are missing (vswhere.exe not found)."
}
$vs = & $vswhere -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
if (-not $vs) {
  throw "MSVC C++ tools were not found."
}
$devcmd = Join-Path $vs "Common7\Tools\VsDevCmd.bat"

Push-Location $root
try {
  if (-not (Test-Path "pet_bundle\animations\idle\001.webp")) {
    Write-Host "[1/3] Generating custom 2D Victor Noctis WebP animation bundle..." -ForegroundColor Cyan
    & cmd.exe /d /s /c ('call "' + $devcmd + '" -arch=amd64 -host_arch=amd64 && cargo run --bin gen-assets')
    if ($LASTEXITCODE -ne 0) { throw "gen-assets failed with exit code $LASTEXITCODE" }
  }

  Write-Host "[2/3] Building release binary dist\victor-companion.exe..." -ForegroundColor Cyan
  & cmd.exe /d /s /c ('call "' + $devcmd + '" -arch=amd64 -host_arch=amd64 && cargo build --release --bin victor-companion')
  if ($LASTEXITCODE -ne 0) { throw "cargo build failed with exit code $LASTEXITCODE" }

  $dist = Join-Path $root "dist"
  New-Item -ItemType Directory -Force -Path $dist | Out-Null
  $exe = Join-Path $dist "victor-companion.exe"
  Copy-Item -Force (Join-Path $root "target\release\victor-companion.exe") $exe

  Write-Host "[3/3] Running --self-test..." -ForegroundColor Cyan
  & $exe --self-test
  if ($LASTEXITCODE -ne 0) { throw "self-test failed with exit code $LASTEXITCODE" }

  Write-Host "BUILD & SELF-TEST PASSED: $exe" -ForegroundColor Green
} finally {
  Pop-Location
}
