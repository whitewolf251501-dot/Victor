import { NextResponse, type NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import {
  BUILTIN_CAPABILITIES,
  CapabilityRegistry,
  PowerPackManager,
  validatePackManifest,
  type InstalledPackState,
  type PackVerificationContext,
} from '@victor/core'
import { authenticateRequest, loadUserApiSettings } from '@/lib/victor/gateway-core'
import { normalizeStudioState, type VictorStudioState } from '@/lib/victor/studio-config'
import { loadStudioState, saveStudioState } from '@/lib/victor/studio-store'
import { extractZipEntries } from '@/lib/victor/zip-bundle'

export const dynamic = 'force-dynamic'

async function buildLiveVerificationContext(
  supabase: Awaited<ReturnType<typeof createClient>>,
  ownerId: string,
): Promise<PackVerificationContext> {
  const settings = await loadUserApiSettings(supabase, ownerId)
  const hasLlmProvider =
    settings.some((s) => s.provider !== 'brave' && Boolean(s.api_key)) ||
    Boolean(process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY || process.env.GROQ_API_KEY)

  const hasEmbeddingProvider =
    settings.some((s) => (s.provider === 'gemini' || s.provider === 'openai') && Boolean(s.api_key)) ||
    Boolean(process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY)

  const hasEmailDelivery = Boolean(process.env.RESEND_API_KEY || process.env.EMAIL_WEBHOOK_URL)

  let hasDatabase = false
  try {
    const { error } = await supabase.from('memories').select('id', { head: true, count: 'exact' }).eq('owner_id', ownerId)
    hasDatabase = !error
  } catch {
    hasDatabase = false
  }

  return {
    registry: new CapabilityRegistry(BUILTIN_CAPABILITIES),
    hasDatabase,
    hasLlmProvider,
    hasEmbeddingProvider,
    hasEmailDelivery,
  }
}

async function loadManagerFromUser(
  supabase: Awaited<ReturnType<typeof createClient>>,
  user: { id: string; user_metadata?: Record<string, any> },
): Promise<{
  studio: VictorStudioState
  manager: PowerPackManager
}> {
  const studio = await loadStudioState(supabase, user)
  const savedPacks = Array.isArray(studio.uiSettings?.powerPacks)
    ? (studio.uiSettings.powerPacks as InstalledPackState[])
    : []
  return { studio, manager: new PowerPackManager(savedPacks) }
}

async function saveManagerToUser(
  supabase: Awaited<ReturnType<typeof createClient>>,
  ownerId: string,
  studio: VictorStudioState,
  manager: PowerPackManager,
) {
  const nextStudio = normalizeStudioState(
    {
      uiSettings: {
        ...(studio.uiSettings ?? {}),
        powerPacks: manager.listPacks(),
      },
    },
    studio,
  )
  await saveStudioState(supabase, ownerId, nextStudio)
}

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient()
    const { user } = await authenticateRequest(request, supabase)
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { manager } = await loadManagerFromUser(supabase, user)
    const ctx = await buildLiveVerificationContext(supabase, user.id)
    const packs = manager.verifyAll(ctx)
    return NextResponse.json({ packs })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to load Power Packs.'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const { user } = await authenticateRequest(request, supabase)
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { studio, manager } = await loadManagerFromUser(supabase, user)
    const ctx = await buildLiveVerificationContext(supabase, user.id)
    const contentType = request.headers.get('content-type') ?? ''

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData()
      const file = formData.get('file')
      if (!file || !(file instanceof File)) {
        return NextResponse.json({ error: 'Upload requires a .zip pack file.' }, { status: 400 })
      }
      if (!file.name.toLowerCase().endsWith('.zip')) {
        return NextResponse.json({ error: 'Power Pack installer requires a .zip archive.' }, { status: 400 })
      }

      const bytes = new Uint8Array(await file.arrayBuffer())
      const entries = extractZipEntries(bytes)
      const manifestEntry = entries.find(
        (e) => e.path === 'victor-pack.json' || e.path.endsWith('/victor-pack.json'),
      )
      if (!manifestEntry) {
        return NextResponse.json(
          { error: 'Invalid Power Pack archive: missing victor-pack.json manifest.' },
          { status: 400 },
        )
      }

      const rawManifest = JSON.parse(new TextDecoder('utf-8').decode(manifestEntry.bytes))
      const manifest = validatePackManifest(rawManifest)
      const installed = manager.installOrUpdate(manifest)
      const verified = manager.verifyPack(installed.manifest.id, ctx)
      await saveManagerToUser(supabase, user.id, studio, manager)

      return NextResponse.json({ pack: verified, packs: manager.verifyAll(ctx) })
    }

    const body = await request.json()
    const action = String(body?.action ?? '')
    const packId = String(body?.packId ?? '')

    if (!packId) {
      return NextResponse.json({ error: 'packId is required.' }, { status: 400 })
    }

    if (action === 'activate') {
      manager.activate(packId, ctx)
    } else if (action === 'deactivate') {
      manager.deactivate(packId)
    } else if (action === 'configure') {
      manager.configure(packId, (body?.config ?? {}) as Record<string, unknown>)
      manager.verifyPack(packId, ctx)
    } else if (action === 'verify') {
      manager.verifyPack(packId, ctx)
    } else if (action === 'remove') {
      manager.remove(packId)
    } else {
      return NextResponse.json({ error: `Unsupported action: ${action}` }, { status: 400 })
    }

    const packs = manager.verifyAll(ctx)
    await saveManagerToUser(supabase, user.id, studio, manager)
    return NextResponse.json({ packs })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Power Pack operation failed.'
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
