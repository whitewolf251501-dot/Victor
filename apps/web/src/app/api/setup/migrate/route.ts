import { NextResponse, type NextRequest } from 'next/server';
import fs from 'fs';
import path from 'path';
import postgres from 'postgres';
import { createClient } from '@/lib/supabase/server';
import { authenticateRequest } from '@/lib/victor/gateway-core';

const MIGRATION_FILES = [
  '00000000000000_init.sql',
  '20261101000001_victor_foundation.sql',
  '20261101000002_vte_pending_approvals.sql',
  '20261101000003_vte_hardening.sql',
  '20261101000004_device_pairing_and_revocation.sql',
  '20261101000005_memory_knowledge_hardening.sql',
  '20261101000006_conversation_context_hardening.sql',
  '20261101000007_planning_orchestration_hardening.sql',
  '20261119000001_user_api_settings.sql',
  '20261201000001_embedding_vectors.sql',
  '20261208000001_productivity_mvp.sql',
  '20261225000001_user_studio_state.sql',
];

const MIGRATION_TABLE_PROBES: Record<string, string> = {
  '00000000000000_init.sql': 'profiles',
  '20261101000001_victor_foundation.sql': 'memories',
  '20261101000002_vte_pending_approvals.sql': 'pending_approvals',
  '20261101000003_vte_hardening.sql': 'execution_records',
  '20261101000004_device_pairing_and_revocation.sql': 'device_pairing_requests',
  '20261101000005_memory_knowledge_hardening.sql': 'knowledge_documents',
  '20261101000006_conversation_context_hardening.sql': 'conversation_summaries',
  '20261101000007_planning_orchestration_hardening.sql': 'plans',
  '20261119000001_user_api_settings.sql': 'user_api_settings',
  '20261201000001_embedding_vectors.sql': 'knowledge_chunks',
  '20261208000001_productivity_mvp.sql': 'productivity_items',
  '20261225000001_user_studio_state.sql': 'user_studio_state',
};

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { user, error: authError } = await authenticateRequest(request, supabase);
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized: Valid session required.' }, { status: 401 });
    }
    const possibleDirs = [
      path.join(process.cwd(), 'supabase', 'migrations'),
      path.join(process.cwd(), '..', '..', 'supabase', 'migrations'),
      path.join(process.cwd(), '..', 'supabase', 'migrations'),
    ];
    const migrationsDir = possibleDirs.find((d) => fs.existsSync(d));

    const migrations = await Promise.all(
      MIGRATION_FILES.map(async (file, index) => {
        const exists = migrationsDir ? fs.existsSync(path.join(migrationsDir, file)) : false;
        if (!exists) {
          return {
            id: index + 1,
            filename: file,
            applied: false,
            version: file.replace('.sql', ''),
            status: 'missing',
          };
        }

        const probeTable = MIGRATION_TABLE_PROBES[file];
        let applied = false;
        let status: 'applied' | 'pending' | 'unreachable' = 'pending';

        if (probeTable) {
          try {
            const { error: probeErr } = await supabase
              .from(probeTable)
              .select('*', { count: 'exact', head: true })
              .limit(1);
            if (!probeErr) {
              applied = true;
              status = 'applied';
            } else if (
              probeErr.message?.includes('fetch failed') ||
              probeErr.message?.includes('ENOTFOUND')
            ) {
              status = 'unreachable';
            } else {
              status = 'pending';
            }
          } catch {
            status = 'unreachable';
          }
        }

        return {
          id: index + 1,
          filename: file,
          applied,
          version: file.replace('.sql', ''),
          status,
        };
      })
    );

    return NextResponse.json({
      success: true,
      database: {
        provider: 'Supabase Postgres',
        configured: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL),
        migrationsCount: migrations.length,
      },
      migrations,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { user, error: authError } = await authenticateRequest(request, supabase);
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized: Valid session required.' }, { status: 401 });
    }

    let body: any = {};
    try {
      body = await request.json();
    } catch {
      // body empty
    }

    const connectionString =
      body.connectionString || process.env.DATABASE_URL || process.env.SUPABASE_DB_URL;
    const supabaseUrl = body.supabaseUrl || process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = body.serviceRoleKey || process.env.SUPABASE_SERVICE_ROLE_KEY;

    // Locate migrations directory
    const possibleDirs = [
      path.join(process.cwd(), 'supabase', 'migrations'),
      path.join(process.cwd(), '..', '..', 'supabase', 'migrations'),
      path.join(process.cwd(), '..', 'supabase', 'migrations'),
    ];
    const migrationsDir = possibleDirs.find((d) => fs.existsSync(d));

    if (!migrationsDir) {
      return NextResponse.json(
        { success: false, error: 'Migrations directory not found' },
        { status: 500 }
      );
    }

    const results: { file: string; status: 'success' | 'failed' | 'skipped'; error?: string }[] = [];

    if (connectionString) {
      const sql = postgres(connectionString, { max: 1, timeout: 30 });
      try {
        for (const file of MIGRATION_FILES) {
          const filePath = path.join(migrationsDir, file);
          if (!fs.existsSync(filePath)) {
            results.push({ file, status: 'skipped', error: 'File not found' });
            continue;
          }
          const content = fs.readFileSync(filePath, 'utf-8');
          try {
            await sql.unsafe(content);
            results.push({ file, status: 'success' });
          } catch (mErr: any) {
            results.push({ file, status: 'failed', error: mErr.message });
          }
        }
      } finally {
        await sql.end();
      }
    } else if (supabaseUrl && serviceRoleKey) {
      // Try Supabase pg/query endpoint
      for (const file of MIGRATION_FILES) {
        const filePath = path.join(migrationsDir, file);
        if (!fs.existsSync(filePath)) {
          results.push({ file, status: 'skipped', error: 'File not found' });
          continue;
        }
        const content = fs.readFileSync(filePath, 'utf-8');
        try {
          const res = await fetch(`${supabaseUrl}/pg/query`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${serviceRoleKey}`,
              apikey: serviceRoleKey,
            },
            body: JSON.stringify({ query: content }),
          });
          if (res.ok) {
            results.push({ file, status: 'success' });
          } else {
            const errText = await res.text();
            results.push({ file, status: 'failed', error: `HTTP ${res.status}: ${errText}` });
          }
        } catch (fetchErr: any) {
          results.push({ file, status: 'failed', error: fetchErr.message });
        }
      }
    } else {
      return NextResponse.json(
        {
          success: false,
          error:
            'Database connection missing: provide DATABASE_URL or Supabase serviceRoleKey to execute migrations.',
          migrations: [],
        },
        { status: 400 }
      );
    }

    const allSuccessful = results.every((r) => r.status === 'success');
    return NextResponse.json({ success: allSuccessful, migrations: results });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
