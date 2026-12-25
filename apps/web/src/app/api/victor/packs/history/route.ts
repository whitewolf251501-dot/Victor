import { NextResponse, type NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { authenticateRequest } from '@/lib/victor/gateway-core'

export const dynamic = 'force-dynamic'

/**
 * Returns real Power Pack / capability execution history from execution_records.
 * Strictly owner-scoped; never fabricates entries.
 */
export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient()
    const { user } = await authenticateRequest(request, supabase)
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const rawLimit = Number(searchParams.get('limit') ?? '30')
    const limit = Number.isFinite(rawLimit) ? Math.min(100, Math.max(1, Math.floor(rawLimit))) : 30
    const capabilityFilter = searchParams.get('capabilityId')?.trim() || null

    let query = supabase
      .from('execution_records')
      .select('execution_id, capability_id, state, authorized, error, error_code, execution_time_ms, evidence, created_at')
      .eq('owner_id', user.id)
      .order('created_at', { ascending: false })
      .limit(limit)

    if (capabilityFilter) {
      query = query.eq('capability_id', capabilityFilter)
    }

    const { data, error } = await query
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({
      history: (data ?? []).map((row: any) => ({
        executionId: row.execution_id,
        capabilityId: row.capability_id,
        state: row.state,
        authorized: Boolean(row.authorized),
        error: row.error ?? null,
        errorCode: row.error_code ?? null,
        executionTimeMs: row.execution_time_ms ?? 0,
        evidence: row.evidence ?? null,
        createdAt: row.created_at,
      })),
      count: (data ?? []).length,
    })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to load execution history.'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
