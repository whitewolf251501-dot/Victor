import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { authenticateRequest } from '@/lib/victor/gateway-core';

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { user } = await authenticateRequest(request, supabase);

    if (user) {
      const { data: activeSetting } = await supabase
        .from('user_api_settings')
        .select('provider, model_override, is_active')
        .eq('owner_id', user.id)
        .eq('is_active', true)
        .maybeSingle();

      if (activeSetting) {
        const defaultModel =
          activeSetting.provider === 'gemini'
            ? 'gemini-3.5-flash-lite'
            : activeSetting.provider === 'groq'
            ? 'llama-3.3-70b-versatile'
            : activeSetting.provider === 'together'
            ? 'meta-llama/Llama-3-70b-chat-hf'
            : activeSetting.provider === 'mistral'
            ? 'mistral-small-latest'
            : 'gpt-4o-mini';
        return NextResponse.json({
          provider: activeSetting.provider,
          model: activeSetting.model_override || defaultModel,
          hasKey: true,
        });
      }
    }

    // Fallback to environment variables
    if (process.env.GEMINI_API_KEY) {
      return NextResponse.json({
        provider: 'gemini',
        model: process.env.GEMINI_MODEL_NAME || 'gemini-3.5-flash',
        hasKey: true,
      });
    }

    if (process.env.OPENAI_API_KEY) {
      return NextResponse.json({
        provider: 'openai',
        model: process.env.OPENAI_MODEL_NAME || 'gpt-4o-mini',
        hasKey: true,
      });
    }

    return NextResponse.json({
      provider: null,
      model: null,
      hasKey: false,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json({ error: message, hasKey: false }, { status: 500 });
  }
}
