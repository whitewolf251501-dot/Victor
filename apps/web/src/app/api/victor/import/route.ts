import { NextResponse, type NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { KnowledgeIngestor, parseUploadedDocument } from '@victor/core'
import { authenticateRequest, createUserEmbeddingService } from '@/lib/victor/gateway-core'
import { DEFAULT_STUDIO_STATE, normalizeStudioState, type VictorStudioState } from '@/lib/victor/studio-config'
import { extractText } from 'unpdf'
import { extractDocText, extractDocxText, extractPdfFirstJpegBase64, extractPdfText, extractXlsxText, extractZipEntries } from '@/lib/victor/zip-bundle'
import { parseSkillMarkdown } from '@/lib/victor/skill-parser'

export const dynamic = 'force-dynamic'

export type ImportTarget = 'auto' | 'knowledge' | 'skill' | 'tool' | 'workflow'

interface ImportedItemResult {
  path: string
  title: string
  routedTo: 'knowledge' | 'skill' | 'tool' | 'workflow' | 'skipped'
  status: 'imported' | 'skipped' | 'error'
  appliedSkill?: string
  detail?: string
}

function classifyBundlePath(
  filePath: string,
  content: string,
  explicitTarget: ImportTarget,
): 'knowledge' | 'skill' | 'tool' | 'workflow' {
  if (explicitTarget !== 'auto') return explicitTarget
  const lower = filePath.toLowerCase()
  const base = lower.split('/').pop() ?? lower

  if (
    base === 'skill.md' ||
    lower.includes('/skills/') ||
    lower.startsWith('skills/') ||
    lower.includes('.skill.') ||
    (lower.endsWith('.md') && /^---\s*\n[\s\S]*?\b(name|skill|triggers?):/i.test(content))
  ) {
    return 'skill'
  }
  if (
    lower.includes('/tools/') ||
    lower.startsWith('tools/') ||
    base === 'tool.json' ||
    base.endsWith('.tool.json')
  ) {
    return 'tool'
  }
  if (
    lower.includes('/workflows/') ||
    lower.startsWith('workflows/') ||
    base === 'workflow.json' ||
    base.endsWith('.workflow.json')
  ) {
    return 'workflow'
  }
  return 'knowledge'
}

async function extractDocumentText(filename: string, mimeType: string | undefined, bytes: Uint8Array): Promise<{
  title: string
  content: string
  mimeType: string
}> {
  const ext = filename.includes('.') ? filename.split('.').pop()!.toLowerCase() : ''
  const cleanTitle = filename.split('/').pop()?.replace(/\.[^/.]+$/, '').trim() || filename

  if (ext === 'docx') {
    const content = extractDocxText(bytes)
    if (!content) throw new Error('No readable text found in .docx file.')
    return { title: cleanTitle, content, mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }
  }
  if (ext === 'doc') {
    const content = extractDocText(bytes)
    if (!content) throw new Error('No readable text found in .doc file.')
    return { title: cleanTitle, content, mimeType: 'application/msword' }
  }
  if (ext === 'xlsx') {
    const content = extractXlsxText(bytes)
    if (!content) throw new Error('No readable cells found in .xlsx file.')
    return { title: cleanTitle, content, mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }
  }
  if (ext === 'pdf') {
    let text = ''
    try {
      const result = await extractText(bytes, { mergePages: true })
      text = (typeof result.text === 'string' ? result.text : '').trim()
    } catch {
      text = extractPdfText(bytes)
    }
    if (!text || text.length < 10) {
      throw new Error('Could not extract text from this PDF (it may be a scanned image-only PDF).')
    }
    return { title: cleanTitle, content: text, mimeType: 'application/pdf' }
  }

  return parseUploadedDocument({ filename: filename.split('/').pop() || filename, mimeType, bytes })
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const { user } = await authenticateRequest(request, supabase)
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const formData = await request.formData()
    const uploaded = formData.get('file')
    if (!uploaded || !(uploaded instanceof File)) {
      return NextResponse.json({ error: 'Upload requires a file field.' }, { status: 400 })
    }

    const rawTarget = String(formData.get('target') ?? 'auto').toLowerCase()
    const target: ImportTarget =
      rawTarget === 'knowledge' || rawTarget === 'skill' || rawTarget === 'tool' || rawTarget === 'workflow'
        ? rawTarget
        : 'auto'

    const bytes = new Uint8Array(await uploaded.arrayBuffer())
    const isZip = uploaded.name.toLowerCase().endsWith('.zip') || uploaded.type === 'application/zip'

    const candidates: { path: string; bytes: Uint8Array; mimeType?: string }[] = isZip
      ? extractZipEntries(bytes).map((e) => ({ path: e.path, bytes: e.bytes }))
      : [{ path: uploaded.name, bytes, mimeType: uploaded.type }]

    if (candidates.length === 0) {
      return NextResponse.json({ error: 'No readable files found in archive.' }, { status: 400 })
    }

    const embedder = await createUserEmbeddingService(supabase, user.id)
    const ingestor = new KnowledgeIngestor(supabase as any)
    const storedStudio = (user.user_metadata?.victor_studio ?? null) as Partial<VictorStudioState> | null
    const studio = normalizeStudioState(storedStudio, DEFAULT_STUDIO_STATE)
    const uiSettings = { ...(studio.uiSettings ?? {}) } as Record<string, any>
    const customSkills: any[] = Array.isArray(uiSettings.customSkills) ? [...uiSettings.customSkills] : []
    const customTools: any[] = Array.isArray(uiSettings.customTools) ? [...uiSettings.customTools] : []
    const workflows: any[] = Array.isArray(studio.workflows) ? [...studio.workflows] : []

    let studioDirty = false
    const results: ImportedItemResult[] = []
    const previews: string[] = []
    let extractedImageBase64: string | null = null

    for (const item of candidates.slice(0, 60)) {
      try {
        const parsed = await extractDocumentText(item.path, item.mimeType, item.bytes)
        if (previews.length < 3) {
          previews.push(`--- ${item.path} ---\n${parsed.content.slice(0, 6000)}`)
        }
        const dest = classifyBundlePath(item.path, parsed.content, target)

        if (dest === 'knowledge') {
          const lowerPath = item.path.toLowerCase()
          const appliedSkill = lowerPath.endsWith('.pdf')
            ? 'unpdf'
            : lowerPath.endsWith('.docx') || lowerPath.endsWith('.doc')
              ? 'docx-reader'
              : lowerPath.endsWith('.xlsx')
                ? 'xlsx-analyzer'
                : lowerPath.endsWith('.csv')
                  ? 'csv-analyzer'
                  : undefined
          await ingestor.ingestDocument({
            ownerId: user.id,
            title: parsed.title,
            content: parsed.content,
            sourceUri: item.path,
            mimeType: parsed.mimeType,
            embedder: embedder.isConfigured() ? embedder : undefined,
          })
          results.push({ path: item.path, title: parsed.title, routedTo: 'knowledge', status: 'imported', appliedSkill })
        } else if (dest === 'skill') {
          const parsedSkill = parseSkillMarkdown(parsed.content, parsed.title)
          const existingIdx = customSkills.findIndex(
            (s) => String(s?.name || '').toLowerCase() === parsedSkill.name.toLowerCase(),
          )
          const id =
            existingIdx >= 0 && customSkills[existingIdx]?.id
              ? customSkills[existingIdx].id
              : `skill-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
          const nextSkill = {
            id,
            name: parsedSkill.name,
            version: parsedSkill.version,
            description: parsedSkill.description,
            triggers: parsedSkill.triggers,
            inputs: parsedSkill.inputs,
            tools: parsedSkill.tools,
            permissions: parsedSkill.permissions,
            outputFormat: parsedSkill.outputFormat,
            failureHandling: parsedSkill.failureHandling,
            hasTestCases: parsedSkill.hasTestCases,
            instructions: parsedSkill.instructions,
            source: item.path,
            enabled: true,
            addedAt: new Date().toISOString(),
          }
          if (existingIdx >= 0) {
            customSkills[existingIdx] = nextSkill
          } else {
            customSkills.push(nextSkill)
          }
          studioDirty = true
          results.push({ path: item.path, title: parsedSkill.name, routedTo: 'skill', status: 'imported' })
        } else if (dest === 'tool') {
          const id = `tool-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
          customTools.push({
            id,
            name: parsed.title,
            description: parsed.content.slice(0, 180),
            definition: parsed.content,
            source: item.path,
            enabled: true,
            addedAt: new Date().toISOString(),
          })
          studioDirty = true
          results.push({ path: item.path, title: parsed.title, routedTo: 'tool', status: 'imported' })
        } else if (dest === 'workflow') {
          const id = `wf-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
          let parsedWf: any = null
          try {
            parsedWf = JSON.parse(parsed.content)
          } catch {
            parsedWf = null
          }
          workflows.push({
            id: parsedWf?.id || id,
            name: parsedWf?.name || parsed.title,
            enabled: true,
            trigger: parsedWf?.trigger || 'manual',
            nodes: Array.isArray(parsedWf?.nodes) ? parsedWf.nodes : [],
            source: item.path,
          })
          studioDirty = true
          results.push({ path: item.path, title: parsedWf?.name || parsed.title, routedTo: 'workflow', status: 'imported' })
        }
      } catch (err: unknown) {
        if (!extractedImageBase64 && item.path.toLowerCase().endsWith('.pdf')) {
          extractedImageBase64 = extractPdfFirstJpegBase64(item.bytes)
          if (extractedImageBase64) {
            results.push({
              path: item.path,
              title: item.path.split('/').pop() || item.path,
              routedTo: 'knowledge',
              status: 'imported',
              detail: 'Image-only PDF: extracted page image for Victor Vision.',
            })
            continue
          }
        }
        results.push({
          path: item.path,
          title: item.path.split('/').pop() || item.path,
          routedTo: 'skipped',
          status: 'error',
          detail: err instanceof Error ? err.message : 'Unsupported or unreadable file.',
        })
      }
    }

    if (studioDirty) {
      const nextStudio = normalizeStudioState(
        {
          workflows,
          uiSettings: {
            ...uiSettings,
            customSkills,
            customTools,
          },
        },
        studio,
      )
      await supabase.auth.updateUser({
        data: { victor_studio: nextStudio },
      })
    }

    const importedCount = results.filter((r) => r.status === 'imported').length
    return NextResponse.json({
      ok: importedCount > 0 || Boolean(extractedImageBase64),
      importedCount,
      totalFiles: results.length,
      results,
      extractedPreview: previews.join('\n\n').slice(0, 9000),
      extractedImageBase64,
    })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Import failed.'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
