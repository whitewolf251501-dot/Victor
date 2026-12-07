import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { authenticateRequest } from '@/lib/victor/gateway-core';

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { user } = await authenticateRequest(request, supabase);

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const searchParams = request.nextUrl.searchParams;
    const searchQuery = searchParams.get('search')?.trim() ?? '';
    const requestedLimit = Number.parseInt(searchParams.get('limit') ?? '20', 10);
    const limit = Number.isFinite(requestedLimit)
      ? Math.min(50, Math.max(1, requestedLimit))
      : 20;

    if (!searchQuery) {
      const { data, error } = await supabase
        .from('conversations')
        .select('id, owner_id, device_id, title, created_at, updated_at')
        .eq('owner_id', user.id)
        .order('updated_at', { ascending: false })
        .limit(limit);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      return NextResponse.json({ conversations: data ?? [] });
    }

    const sanitizedTerm = searchQuery.replace(/[%_]/g, '');
    const pattern = `%${sanitizedTerm}%`;

    const [titleRes, msgRes] = await Promise.all([
      supabase
        .from('conversations')
        .select('id, owner_id, device_id, title, created_at, updated_at')
        .eq('owner_id', user.id)
        .ilike('title', pattern)
        .order('updated_at', { ascending: false })
        .limit(limit),
      supabase
        .from('messages')
        .select('conversation_id')
        .eq('owner_id', user.id)
        .ilike('content', pattern)
        .limit(50),
    ]);

    if (titleRes.error) {
      return NextResponse.json({ error: titleRes.error.message }, { status: 500 });
    }

    const byId = new Map<string, (typeof titleRes.data)[number]>();
    for (const conv of titleRes.data ?? []) {
      byId.set(conv.id, conv);
    }

    const matchedMsgConvIds = Array.from(
      new Set(
        (msgRes.data ?? [])
          .map((m) => m.conversation_id)
          .filter((id): id is string => Boolean(id) && !byId.has(id))
      )
    );

    if (matchedMsgConvIds.length > 0) {
      const { data: msgConvs, error: msgConvsErr } = await supabase
        .from('conversations')
        .select('id, owner_id, device_id, title, created_at, updated_at')
        .eq('owner_id', user.id)
        .in('id', matchedMsgConvIds)
        .order('updated_at', { ascending: false })
        .limit(limit);

      if (!msgConvsErr && msgConvs) {
        for (const conv of msgConvs) {
          byId.set(conv.id, conv);
        }
      }
    }

    const merged = Array.from(byId.values())
      .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
      .slice(0, limit);

    return NextResponse.json({ conversations: merged, query: searchQuery });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { user } = await authenticateRequest(request, supabase);

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    let body: { title?: string; deviceId?: string } = {};
    try {
      body = await request.json();
    } catch {
      // Body payload is optional
    }

    const title = body.title?.trim() || 'New Directive';
    const insertData: { owner_id: string; title: string; device_id?: string | null } = {
      owner_id: user.id,
      title,
    };

    if (body.deviceId) {
      insertData.device_id = body.deviceId;
    }

    const { data, error } = await supabase
      .from('conversations')
      .insert(insertData)
      .select('id, owner_id, device_id, title, created_at, updated_at')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ conversation: data }, { status: 201 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
