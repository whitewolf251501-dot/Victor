# VICTOR REPOSITORY ARCHITECTURE MAP
**Generated:** 2026-11-26  
**Auditor:** Principal Cross-Functional Engineering Team  

---

## 1. Monorepo Structure

```
D:\Victor/
├── package.json              # Monorepo root (npm workspaces, turbo scripts)
├── turbo.json                # Turborepo task pipelines (build, test, lint, type-check)
├── tsconfig.base.json        # Base TypeScript config
├── retargeted_animations.glb # 13.9 MB GLB character asset with 178 animations
├── .scratch_dashboard/       # Source dashboard asset unpacked from victor-dashboard.zip
├── apps/
│   ├── android/              # Native Android Companion Application
│   │   ├── build.gradle.kts  # App level gradle (SDK 34, Jetpack Compose, Ktor, Supabase-kt)
│   │   ├── src/main/
│   │   │   ├── AndroidManifest.xml
│   │   │   ├── java/com/velmora/vic/
│   │   │   │   ├── MainActivity.kt
│   │   │   │   ├── VicApplication.kt
│   │   │   │   ├── overlay/VictorOverlayService.kt    # Floating overlay window & gesture handler
│   │   │   │   ├── setup/PermissionSetupActivity.kt   # System alert window & permissions
│   │   │   │   ├── accessibility/VictorAccessibilityService.kt
│   │   │   │   ├── chat/                              # Chat screen, viewmodel, wolf avatar
│   │   │   │   ├── voice/                             # SpeechRecognizer & TextToSpeech
│   │   │   │   ├── memories/                          # Synchronized memory browser
│   │   │   │   ├── device/                            # Persistent device UUID & heartbeat
│   │   │   │   └── core/                              # Ktor client, Supabase singleton, VicConfig
│   └── web/                  # Next.js 15 Full-Stack Web & Dashboard Application
│       ├── package.json
│       ├── src/
│       │   ├── app/
│       │   │   ├── (auth)/login/
│       │   │   ├── (dashboard)/
│       │   │   │   ├── dashboard/page.tsx             # Unified mobile command deck
│       │   │   │   ├── chat/page.tsx                  # Web conversation view
│       │   │   │   ├── memories/page.tsx              # Memory CRUD
│       │   │   │   └── settings/page.tsx              # AI and system settings
│       │   │   ├── api/                               # 18 API routes (chat, memories, devices, etc.)
│       │   │   └── setup/                             # DB migration runner
│       │   ├── components/
│       │   │   ├── dashboard/                         # Transplanted rich dashboard panels
│       │   │   ├── victor/                            # Wolf3DScene.tsx, wolf-3d-companion.tsx
│       │   │   └── navigation/                        # Sidebar & mobile nav
│       │   └── hooks/                                 # useVoiceInput, useVoiceOutput, useVictorState
├── packages/
│   ├── core/                 # Shared Business Logic & Intelligence
│   │   ├── src/
│   │   │   ├── intelligence/                          # Gemini provider & Victor personality
│   │   │   ├── vte/                                   # AuthorityEngine (L0-L4), approvals, audits
│   │   │   ├── memory/                                # Postgres vector + keyword memory manager
│   │   │   ├── capabilities/                          # Registry, 19 built-in capabilities, invoker
│   │   │   ├── conversation/                          # Context assembler & session management
│   │   │   └── access/                                # Device registry, pairing, auth guard
│   └── shared/               # Universal TypeScript Contracts & Type Definitions
│       ├── src/
│       │   ├── contracts/                             # Capability, memory, and task contracts
│       │   └── types/                                 # Database, identity, execution, intelligence
└── supabase/
    └── migrations/           # Versioned Postgres SQL migrations (profiles, devices, memories, vte)
```

---

## 2. Shared Layer Boundaries & Data Flow

1. **Android Client (`apps/android`)**  
   Communicates over authenticated HTTP/JSON with Next.js API routes (`/api/victor/*`) and directly with Supabase for realtime event sync.
2. **Next.js Web & API (`apps/web`)**  
   Hosts the mobile-landscape control center, serves 3D assets, handles voice synthesis/recognition on web, and runs API routes backed by `@victor/core`.
3. **Core Engine (`packages/core`)**  
   Houses all intelligence, VTE authority gates (L0–L4), memory indexing, capability registry, and adapter invocation. Completely decoupled from UI frameworks.
4. **Shared Types (`packages/shared`)**  
   Single source of truth for schemas, payload validation, and database entity types.
