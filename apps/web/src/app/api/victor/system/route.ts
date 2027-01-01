import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { CapabilityRegistry, BUILTIN_CAPABILITIES } from '@victor/core';
import { authenticateRequest } from '@/lib/victor/gateway-core';

export async function GET(request: NextRequest) {
  const startTime = Date.now();
  const supabase = await createClient();
  const { user, error: authError } = await authenticateRequest(request, supabase);

  if (authError || !user) {
    return NextResponse.json({ error: 'Unauthorized: Valid session required.' }, { status: 401 });
  }

  let dbStatus: 'healthy' | 'degraded' | 'offline' = 'healthy';
  let dbLatency = 0;
  let memoriesCount = 0;
  let devicesCount = 0;
  let activeProviderName: string | null = null;
  let activeModelName: string | null = null;

  try {
    const dbStart = Date.now();
    const [memRes, devRes, keyRes] = await Promise.all([
      supabase
        .from('memories')
        .select('*', { count: 'exact', head: true })
        .eq('owner_id', user.id),
      supabase
        .from('devices')
        .select('*', { count: 'exact', head: true })
        .eq('owner_id', user.id),
      supabase
        .from('user_api_settings')
        .select('provider, model_override')
        .eq('owner_id', user.id)
        .eq('is_active', true)
        .maybeSingle(),
    ]);
    dbLatency = Date.now() - dbStart;

    if (memRes.error) {
      dbStatus = 'degraded';
    } else {
      memoriesCount = memRes.count ?? 0;
    }

    devicesCount = devRes.count ?? 0;

    if (keyRes.data) {
      activeProviderName = keyRes.data.provider;
      activeModelName = keyRes.data.model_override;
    }
  } catch {
    dbStatus = 'offline';
  }

  const hasProvider = Boolean(
    activeProviderName || process.env.GEMINI_API_KEY || process.env.GROQ_API_KEY || process.env.OPENAI_API_KEY
  );
  const resolvedProvider =
    activeProviderName ||
    (process.env.GEMINI_API_KEY
      ? 'Google Gemini'
      : process.env.GROQ_API_KEY
      ? 'Groq'
      : process.env.OPENAI_API_KEY
      ? 'OpenAI'
      : 'Unconfigured');

  // Registry count
  const registry = new CapabilityRegistry(BUILTIN_CAPABILITIES);
  const allCapabilities = registry.discover();

  const totalLatency = Date.now() - startTime;

  const systemStatus = {
    app: {
      name: 'Victor Noctis Control Center',
      version: '1.0.0-release',
      build: '2026.12-production',
      environment: process.env.NODE_ENV || 'production',
      nodeVersion: process.version,
      platform: process.platform,
      arch: process.arch,
      uptimeSeconds: Math.floor(process.uptime()),
    },
    services: {
      database: {
        provider: 'Supabase Postgres',
        status: dbStatus,
        latencyMs: dbLatency,
        memoriesIndexed: memoriesCount,
      },
      intelligence: {
        provider: resolvedProvider,
        model: activeModelName || process.env.GEMINI_MODEL_NAME || 'gemini-3.5-flash',
        status: hasProvider ? 'active' : 'unconfigured',
        apiKeyConfigured: hasProvider,
      },
      vte: {
        name: 'Victor Trust Engine',
        status: 'enforcing',
        authorityLevels: ['L0_OBSERVE', 'L1_PREPARE', 'L2_EXECUTE', 'L3_APPROVAL_REQUIRED', 'L4_RESTRICTED'],
        registeredCapabilities: allCapabilities.length,
        approvalTtlSeconds: 300,
      },
      knowledgeRag: {
        status: 'ready',
        retriever: 'HybridRetriever (Keyword + Vector)',
        defaultChunkSize: 500,
      },
      gateway: {
        status: 'online',
        pairedDevices: devicesCount,
        supportedTransports: ['HTTP', 'SSE Stream', 'Android Foreground Service'],
      },
    },
    latencyMs: totalLatency,
    timestamp: new Date().toISOString(),
  };

  return NextResponse.json(systemStatus);
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { user, error: authError } = await authenticateRequest(request, supabase);

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized: Valid session required.' }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const action = body.action || 'export_diagnostics';

    if (action === 'export_diagnostics') {
      const registry = new CapabilityRegistry(BUILTIN_CAPABILITIES);
      const allCapabilities = registry.discover();
      const bundle = {
        exportedAt: new Date().toISOString(),
        system: {
          app: 'Victor Noctis Personal Companion',
          version: '1.0.0-release',
          node: process.version,
          platform: process.platform,
        },
        sanitizedEnv: {
          NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL ? '[CONFIGURED]' : '[MISSING]',
          SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY ? '[REDACTED]' : '[MISSING]',
          GEMINI_API_KEY: process.env.GEMINI_API_KEY ? '[REDACTED]' : '[MISSING]',
          BRAVE_SEARCH_API_KEY: process.env.BRAVE_SEARCH_API_KEY ? '[REDACTED]' : '[NOT_SET]',
          NODE_ENV: process.env.NODE_ENV,
        },
        capabilities: allCapabilities.map((c: any) => ({
          id: c.id,
          name: c.name,
          category: c.category,
          authorityLevel: c.authorityLevel,
          status: c.status,
        })),
        integrityChecksum: null,
        integrityStatus: 'uncomputed',
      };

      return NextResponse.json({
        success: true,
        bundle,
        filename: `victor-diagnostics-${Date.now()}.json`,
      });
    }

    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
