import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { authenticateRequest } from '@/lib/victor/gateway-core';
import { decryptCredential, SecretSanitizer } from '@victor/core';

export async function POST(request: NextRequest) {
  const startTime = Date.now();
  try {
    const supabase = await createClient();
    const { user, error: authError } = await authenticateRequest(request, supabase);

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { provider, base_url, model_override } = body;
    let apiKey = body.api_key;

    if (!provider) {
      return NextResponse.json({ error: 'Provider is required' }, { status: 400 });
    }

    // Load existing DB settings so Test works with saved key, base_url, or model_override
    const { data: setting } = await supabase
      .from('user_api_settings')
      .select('api_key, base_url, model_override')
      .eq('owner_id', user.id)
      .eq('provider', provider)
      .maybeSingle();

    if (!apiKey) {
      if (!setting?.api_key) {
        return NextResponse.json(
          { success: false, error: 'No API key provided or configured.' },
          { status: 400 }
        );
      }
      apiKey = decryptCredential(setting.api_key);
    }

    const effectiveBaseUrl = (base_url ?? setting?.base_url ?? '').trim();
    const effectiveModel = (model_override ?? setting?.model_override ?? '').trim();

    const resolvedBaseUrl =
      effectiveBaseUrl ||
      (provider === 'groq'
        ? 'https://api.groq.com/openai/v1'
        : provider === 'together'
        ? 'https://api.together.xyz/v1'
        : provider === 'mistral'
        ? 'https://api.mistral.ai/v1'
        : 'https://api.openai.com/v1');

    if (provider === 'gemini') {
      const model = effectiveModel || 'gemini-3.5-flash-lite';
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: 'Reply with one word: ready' }] }],
        }),
      });

      const latency_ms = Date.now() - startTime;
      if (!res.ok) {
        const errText = SecretSanitizer.sanitizeString(await res.text());
        return NextResponse.json({
          success: false,
          latency_ms,
          error: `Gemini API error (${res.status}): ${errText}`,
        });
      }

      await supabase
        .from('user_api_settings')
        .update({ is_verified: true, last_verified_at: new Date().toISOString() })
        .eq('owner_id', user.id)
        .eq('provider', provider);

      return NextResponse.json({ success: true, latency_ms });
    } else if (provider === 'brave') {
      const endpoint = 'https://api.search.brave.com/res/v1/web/search?q=test&count=1';
      const res = await fetch(endpoint, {
        headers: {
          Accept: 'application/json',
          'X-Subscription-Token': apiKey,
        },
      });

      const latency_ms = Date.now() - startTime;
      if (!res.ok) {
        const errText = await res.text();
        return NextResponse.json({
          success: false,
          latency_ms,
          error: `Brave API error (${res.status}): ${errText}`,
        });
      }

      await supabase
        .from('user_api_settings')
        .update({ is_verified: true, last_verified_at: new Date().toISOString() })
        .eq('owner_id', user.id)
        .eq('provider', provider);

      return NextResponse.json({ success: true, latency_ms });
    } else {
      // OpenAI-compatible
      const model =
        effectiveModel ||
        (provider === 'groq'
          ? 'llama-3.3-70b-versatile'
          : provider === 'together'
          ? 'meta-llama/Llama-3-70b-chat-hf'
          : provider === 'mistral'
          ? 'mistral-small-latest'
          : 'gpt-4o-mini');
      const cleanBaseUrl = resolvedBaseUrl.replace(/\/+$/, '').replace(/\/chat\/completions$/i, '');
      const endpoint = `${cleanBaseUrl}/chat/completions`;

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model,
          messages: [{ role: 'user', content: 'Reply with one word: ready' }],
          max_tokens: 5,
        }),
      });

      const latency_ms = Date.now() - startTime;
      if (!res.ok) {
        const errText = await res.text();
        let availableHint = '';
        if (res.status === 404) {
          try {
            const modelsRes = await fetch(`${cleanBaseUrl}/models`, {
              headers: { Authorization: `Bearer ${apiKey}` },
            });
            if (modelsRes.ok) {
              const modelsJson = (await modelsRes.json()) as { data?: { id?: string }[] };
              const ids = (modelsJson.data ?? []).map((m) => m.id).filter(Boolean).slice(0, 8);
              if (ids.length > 0) {
                availableHint = ` Available models on this key: ${ids.join(', ')}`;
              }
            }
          } catch {
            // ignore model listing fallback errors
          }
        }
        return NextResponse.json({
          success: false,
          latency_ms,
          error: `${provider} API error (${res.status}) for model "${model}": ${errText}${availableHint}`,
        });
      }

      await supabase
        .from('user_api_settings')
        .update({ is_verified: true, last_verified_at: new Date().toISOString() })
        .eq('owner_id', user.id)
        .eq('provider', provider);

      return NextResponse.json({ success: true, latency_ms });
    }
  } catch (err: unknown) {
    const latency_ms = Date.now() - startTime;
    const message = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json({ success: false, latency_ms, error: message }, { status: 500 });
  }
}
