import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { authenticateRequest } from '@/lib/victor/gateway-core';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(
  request: NextRequest,
  context: RouteContext
) {
  try {
    const { id: conversationId } = await context.params;
    const supabase = await createClient();
    const { user } = await authenticateRequest(request, supabase);

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Verify conversation ownership
    const { data: conversation, error: convError } = await supabase
      .from('conversations')
      .select('id, owner_id, device_id, title, created_at, updated_at')
      .eq('id', conversationId)
      .eq('owner_id', user.id)
      .maybeSingle();

    if (convError || !conversation) {
      return NextResponse.json(
        { error: 'Conversation not found or unauthorized.' },
        { status: 404 }
      );
    }

    // Fetch messages belonging to this conversation
    const { data: messages, error: msgError } = await supabase
      .from('messages')
      .select('id, conversation_id, owner_id, role, content, device_id, created_at')
      .eq('conversation_id', conversationId)
      .eq('owner_id', user.id)
      .order('created_at', { ascending: true });

    if (msgError) {
      return NextResponse.json({ error: msgError.message }, { status: 500 });
    }

    return NextResponse.json({
      conversation,
      messages: messages ?? [],
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  context: RouteContext
) {
  try {
    const { id: conversationId } = await context.params;
    const supabase = await createClient();
    const { user } = await authenticateRequest(request, supabase);

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = (await request.json().catch(() => ({}))) as { title?: string };
    const title = body.title?.trim();
    if (!title) {
      return NextResponse.json({ error: 'Title cannot be empty.' }, { status: 400 });
    }

    const { data, error } = await supabase
      .from('conversations')
      .update({ title: title.slice(0, 120), updated_at: new Date().toISOString() })
      .eq('id', conversationId)
      .eq('owner_id', user.id)
      .select('id, owner_id, device_id, title, created_at, updated_at')
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    if (!data) {
      return NextResponse.json({ error: 'Conversation not found or unauthorized.' }, { status: 404 });
    }

    return NextResponse.json({ conversation: data });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  context: RouteContext
) {
  try {
    const { id: conversationId } = await context.params;
    const supabase = await createClient();
    const { user } = await authenticateRequest(request, supabase);

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { error } = await supabase
      .from('conversations')
      .delete()
      .eq('id', conversationId)
      .eq('owner_id', user.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, deletedId: conversationId });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
