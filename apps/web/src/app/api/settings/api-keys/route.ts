import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { authenticateRequest } from '@/lib/victor/gateway-core';
import { encryptCredential } from '@victor/core';

const KNOWN_PROVIDERS = [
  { id: 'gemini', name: 'Google Gemini' },
  { id: 'openai', name: 'OpenAI / Compatible' },
  { id: 'groq', name: 'Groq (Llama 3.3)' },
  { id: 'together', name: 'Together AI' },
  { id: 'brave', name: 'Brave Search' },
  { id: 'mistral', name: 'Mistral AI' },
  { id: 'custom', name: 'Custom OpenAI-Compatible' },
];

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { user, error: authError } = await authenticateRequest(request, supabase);

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { data: dbSettings, error: dbError } = await supabase
      .from('user_api_settings')
      .select('id, provider, is_active, is_verified, last_verified_at, base_url, model_override')
      .eq('owner_id', user.id);

    if (dbError && dbError.code !== 'PGRST116') {
      // Table might not exist yet or empty
    }

    const dbMap = new Map<string, any>();
    (dbSettings || []).forEach((s) => dbMap.set(s.provider, s));

    const providers = KNOWN_PROVIDERS.map((p) => {
      const saved = dbMap.get(p.id);
      return {
        name: p.name,
        provider_id: p.id,
        is_configured: Boolean(saved),
        is_active: Boolean(saved?.is_active),
        is_verified: Boolean(saved?.is_verified),
        last_verified_at: saved?.last_verified_at || null,
        base_url: saved?.base_url || null,
        model_override: saved?.model_override || null,
      };
    });

    return NextResponse.json({ providers });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { user, error: authError } = await authenticateRequest(request, supabase);

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { provider, api_key, base_url, model_override, is_active } = body;

    if (!provider) {
      return NextResponse.json({ error: 'Provider is required' }, { status: 400 });
    }

    // If making this active and it's an LLM provider, deactivate any other active LLM provider
    if (is_active && provider !== 'brave') {
      await supabase
        .from('user_api_settings')
        .update({ is_active: false })
        .eq('owner_id', user.id)
        .neq('provider', 'brave');
    }

    // Check if record exists
    const { data: existing } = await supabase
      .from('user_api_settings')
      .select('id, api_key')
      .eq('owner_id', user.id)
      .eq('provider', provider)
      .maybeSingle();

    const rawKey = api_key && api_key.trim().length > 0 ? encryptCredential(api_key.trim()) : existing?.api_key;
    const recordKey = rawKey ? encryptCredential(rawKey) : undefined;
    if (!recordKey) {
      return NextResponse.json({ error: 'API key is required' }, { status: 400 });
    }

    const upsertData: Record<string, any> = {
      owner_id: user.id,
      provider,
      api_key: recordKey,
      updated_at: new Date().toISOString(),
    };

    if (base_url !== undefined) upsertData.base_url = base_url;
    if (model_override !== undefined) upsertData.model_override = model_override;
    if (is_active !== undefined) upsertData.is_active = is_active;

    const { error: upsertError } = await supabase
      .from('user_api_settings')
      .upsert(upsertData, { onConflict: 'owner_id,provider' });

    if (upsertError) {
      return NextResponse.json({ error: upsertError.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { user, error: authError } = await authenticateRequest(request, supabase);

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { provider } = body;

    if (!provider) {
      return NextResponse.json({ error: 'Provider is required' }, { status: 400 });
    }

    const { error: deleteError } = await supabase
      .from('user_api_settings')
      .delete()
      .eq('owner_id', user.id)
      .eq('provider', provider);

    if (deleteError) {
      return NextResponse.json({ error: deleteError.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
