import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { MemoryConsolidator, MemoryManager } from '@victor/core';
import { authenticateRequest } from '@/lib/victor/gateway-core';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { user } = await authenticateRequest(request, supabase);

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const memoryManager = new MemoryManager(supabase, user.id);
    const report = await MemoryConsolidator.consolidateOwnerMemories({
      memoryManager,
      dryRun: true,
    });

    return NextResponse.json({ report, dryRun: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { user } = await authenticateRequest(request, supabase);

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = (await request.json().catch(() => ({}))) as {
      threshold?: number;
      dryRun?: boolean;
    };
    const threshold =
      typeof body.threshold === 'number' && Number.isFinite(body.threshold)
        ? Math.min(0.98, Math.max(0.5, body.threshold))
        : 0.78;

    const memoryManager = new MemoryManager(supabase, user.id);
    const report = await MemoryConsolidator.consolidateOwnerMemories({
      memoryManager,
      threshold,
      dryRun: Boolean(body.dryRun),
    });

    return NextResponse.json({ report, dryRun: Boolean(body.dryRun) });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
