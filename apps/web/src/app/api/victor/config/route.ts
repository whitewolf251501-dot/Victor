import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { authenticateRequest } from '@/lib/victor/gateway-core';
import { loadStudioState, saveStudioState } from '@/lib/victor/studio-store';
import {
  buildConfigDryRunPreview,
  DEFAULT_CONFIG_PAYLOAD,
  extractStoredVersionedConfig,
  IMMUTABLE_SYSTEM_POLICIES,
  MAX_HISTORY_ENTRIES,
  normalizeConfigPayload,
  stripSecretKeys,
  type StoredVersionedConfig,
  type VicConfigPayload,
} from '@/lib/victor/config-schema';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { user, error: authError } = await authenticateRequest(request, supabase);
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const studio = await loadStudioState(supabase, user);
    const stored = extractStoredVersionedConfig(studio.uiSettings as Record<string, unknown> | undefined);

    return NextResponse.json({
      ...stored,
      immutablePolicies: IMMUTABLE_SYSTEM_POLICIES,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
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

    const body = (await request.json().catch(() => ({}))) as {
      action?: 'save' | 'rollback' | 'export' | 'import' | 'preview';
      config?: Partial<VicConfigPayload>;
      targetVersion?: number;
      reason?: string;
    };

    const action = body.action ?? 'save';
    const studio = await loadStudioState(supabase, user);
    const uiSettings = { ...((studio.uiSettings as Record<string, unknown> | undefined) ?? {}) };
    const current = extractStoredVersionedConfig(uiSettings);

    if (action === 'export') {
      return NextResponse.json({
        format: 'victor-config-v1',
        exportedAt: new Date().toISOString(),
        version: current.version,
        config: stripSecretKeys(current.config),
      });
    }

    if (action === 'preview') {
      if (body.config !== undefined && (typeof body.config !== 'object' || body.config === null || Array.isArray(body.config))) {
        return NextResponse.json({ error: 'Valid config object is required for preview.' }, { status: 400 });
      }
      return NextResponse.json(buildConfigDryRunPreview(current.config, body.config));
    }

    let nextConfig: VicConfigPayload;
    let reason: string;

    if (action === 'rollback') {
      if (typeof body.targetVersion !== 'number') {
        return NextResponse.json({ error: 'targetVersion is required for rollback.' }, { status: 400 });
      }
      const target = current.history.find((h) => h.version === body.targetVersion);
      if (!target) {
        return NextResponse.json({ error: `Configuration version ${body.targetVersion} not found in history.` }, { status: 404 });
      }
      nextConfig = normalizeConfigPayload(target.config, DEFAULT_CONFIG_PAYLOAD);
      reason = `Rollback to v${body.targetVersion}`;
    } else if (action === 'import') {
      if (!body.config || typeof body.config !== 'object') {
        return NextResponse.json({ error: 'Valid config object is required for import.' }, { status: 400 });
      }
      nextConfig = normalizeConfigPayload(body.config, DEFAULT_CONFIG_PAYLOAD);
      reason = body.reason?.trim() || 'Imported configuration bundle';
    } else {
      nextConfig = normalizeConfigPayload(body.config, current.config);
      reason = body.reason?.trim() || 'Manual owner update';
    }

    const nowIso = new Date().toISOString();
    const nextStored: StoredVersionedConfig = {
      version: current.version + 1,
      updatedAt: nowIso,
      roadmap2Activated: false,
      config: nextConfig,
      history: [
        {
          version: current.version,
          savedAt: current.updatedAt,
          reason,
          config: current.config,
        },
        ...current.history,
      ].slice(0, MAX_HISTORY_ENTRIES),
    };

    const nextStudio = {
      ...studio,
      uiSettings: {
        ...uiSettings,
        versionedConfig: nextStored,
      },
    };

    const { error: saveErr } = await saveStudioState(supabase, user.id, nextStudio);
    if (saveErr) {
      return NextResponse.json({ error: saveErr }, { status: 500 });
    }

    return NextResponse.json({
      saved: true,
      ...nextStored,
      immutablePolicies: IMMUTABLE_SYSTEM_POLICIES,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
