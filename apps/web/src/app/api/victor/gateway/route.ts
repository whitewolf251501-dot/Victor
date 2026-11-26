import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import {
  GeminiProvider,
  ModelRouter,
  buildSystemPrompt,
  retrieveRelevantMemories,
  formatMemoriesForPrompt,
  getOrCreateConversation,
  getRecentMessages,
} from '@victor/core';
import type { IdentityContext, DeviceId, OwnerId, SessionId } from '@victor/shared';

export const dynamic = 'force-dynamic';

// CORS response helper
function corsResponse(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    },
  });
}

export async function OPTIONS() {
  return corsResponse({ status: 'ok' });
}

export async function GET() {
  return corsResponse({
    name: 'Victor Noctis Gateway',
    version: '2.0.0',
    status: 'ONLINE',
    systems: {
      interaction: 'Active',
      intelligence: 'Gemini Provider Neutral',
      memory: 'Postgres Vector + Keyword',
      vte: 'L0-L4 Authority Engine',
    },
    supportedDevices: ['desktop', 'mobile', 'watch', 'tv', 'glasses', 'cli'],
  });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const message = body.message?.trim() || body.prompt?.trim();
    const deviceType = body.device || body.deviceType || 'universal';
    const conversationIdParam = body.conversationId;

    if (!message) {
      return corsResponse({ error: 'Message content is required' }, 400);
    }

    const supabase = await createClient();

    // Authenticate (Session Cookie or Bearer Token or Master Fallback)
    const authHeader = request.headers.get('authorization');
    let user = null;

    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.substring(7);
      const { data: userData } = await supabase.auth.getUser(token);
      user = userData?.user ?? null;
    }

    if (!user) {
      const { data: sessionData } = await supabase.auth.getUser();
      user = sessionData?.user ?? null;
    }

    const ownerId = (user?.id ?? '00000000-0000-0000-0000-000000000001') as OwnerId;
    const deviceId = `vic-gateway-${deviceType}` as DeviceId;

    const identityContext: IdentityContext = {
      ownerId,
      deviceId,
      sessionId: `gateway-${Date.now()}` as SessionId,
      actorType: 'owner',
      scopes: ['*'],
      roles: ['owner'],
      authMethod: 'token',
      correlationId: `corr-${Date.now()}`,
      issuedAt: new Date().toISOString(),
    };

    // 1. Memory retrieval
    let memoryContext = '';
    try {
      const relevant = await retrieveRelevantMemories(supabase as any, ownerId, message, 5);
      memoryContext = formatMemoriesForPrompt(relevant);
    } catch {
      // Memory failure shouldn't block response
    }

    // 2. Intelligence Core with Master System Prompt
    const apiKey = process.env.GEMINI_API_KEY;
    const gemini = new GeminiProvider(apiKey || undefined);

    const router = new ModelRouter({
      primary: gemini,
    });

    const systemPrompt = buildSystemPrompt({
      ownerName: user?.user_metadata?.display_name || 'Commander',
      memories: memoryContext,
      deviceType: deviceType || 'universal',
    });

    // 3. Conversation persistence
    let conversationId = conversationIdParam;
    let recentMessages: any[] = [];
    if (user) {
      try {
        const conv = await getOrCreateConversation(supabase as any, ownerId, conversationIdParam);
        conversationId = conv.id;
        recentMessages = await getRecentMessages(supabase as any, conv.id, 6);
      } catch {
        // Fallback gracefully
      }
    }

    const historyWithCurrent: any[] = [
      ...recentMessages,
      {
        id: 'msg-current',
        conversationId: conversationId || 'conv-gateway',
        role: 'user',
        content: message.trim(),
        deviceId,
        createdAt: new Date().toISOString(),
      },
    ];

    // 4. Generate AI response
    const response = await router.generateResponse(historyWithCurrent, systemPrompt);
    const reply = response.content?.trim() || 'Standing by, Commander.';

    // 5. Persist messages if user session exists
    if (user && conversationId) {
      try {
        await supabase.from('messages').insert([
          {
            conversation_id: conversationId,
            sender_type: 'user',
            content: message,
            device_id: deviceId,
          },
          {
            conversation_id: conversationId,
            sender_type: 'assistant',
            content: reply,
            device_id: deviceId,
          },
        ]);
      } catch {
        // Logging failure non-critical
      }
    }

    return corsResponse({
      success: true,
      reply,
      state: 'idle',
      device: deviceType,
      conversationId,
      timestamp: new Date().toISOString(),
    });
  } catch (err: any) {
    return corsResponse(
      {
        success: false,
        error: err?.message || 'Gateway processing error',
        state: 'error',
      },
      500
    );
  }
}
