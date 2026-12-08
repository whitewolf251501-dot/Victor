import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { authenticateRequest } from '@/lib/victor/gateway-core';
import {
  ProductivityManager,
  ProactiveAssistantEngine,
  evaluateCronIntervalDue,
} from '@victor/core';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { user, error: authError } = await authenticateRequest(request, supabase);

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const manager = new ProductivityManager(supabase, user.id);
    const items = await manager.listItems();
    const suggestions = ProactiveAssistantEngine.generateSuggestions(items);

    const lastDigestRun = user.user_metadata?.victor_last_proactive_at as string | undefined;
    const dailyDigestDue = evaluateCronIntervalDue({
      intervalMinutes: 720,
      lastRunAt: lastDigestRun,
    });

    return NextResponse.json({
      suggestions,
      automationStatus: {
        dailyDigestDue,
        lastProactiveAt: lastDigestRun ?? null,
      },
      generatedAt: new Date().toISOString(),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
