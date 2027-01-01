# Android Release Signing Guide (`D2` — Preparation Only)

**Status:** Documentation ready. **No production keystore has been generated, moved, or stored.** Awaiting explicit owner custody decision.

## 1. Keystore Requirements
- **Format:** PKCS12 (`.jks` / `.p12`) generated locally by the owner using JDK 17 `keytool`.
- **Algorithm / Key Size:** RSA `4096`-bit (or `2048`-bit minimum), validity `10000` days.
- **Alias:** e.g., `victor-release`.
- **NEVER commit** any `.jks`, `.p12`, `.keystore`, or `keystore.properties` file to Git. Keep outside `D:\Victor` (e.g., encrypted password manager + offline USB backup).

## 2. Owner Generation Command (Run Only After Custody Decision)
```powershell
keytool -genkeypair -v `
  -keystore "$env:USERPROFILE\.victor-signing\victor-release.jks" `
  -storetype PKCS12 `
  -alias victor-release `
  -keyalg RSA -keysize 4096 -validity 10000
```

## 3. Custody, Backup & Recovery Rules
1. Store the `.jks` file in **at least two** encrypted offline locations (e.g., password manager attachment + encrypted backup drive).
2. Store the keystore password and key password separately inside a password manager — never in `.env.local`, Git, or CI logs.
3. Record the **SHA-256 certificate fingerprint** (safe to document) for future upgrade verification.
4. Losing the release keystore prevents in-place upgrades over existing release installations.

## 4. Verification Command (After Signing)
```powershell
apksigner verify --verbose --print-certs app-release.apk
```
*(Current verified artifact is debug-only: `apps/android/app/build/outputs/apk/debug/app-debug.apk`, `71,345,286` bytes, SHA-256 `7C6ED9D684E5967E7CDF5F4EB2EE04ED0EFA24B8A4E5CE2A810DF1710408F7B6`.)*
