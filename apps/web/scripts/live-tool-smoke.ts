/**
 * live-tool-smoke.ts — Minimal real GeminiProvider.generateWithTools() smoke test.
 * Reads GEMINI_API_KEY from D:\Victor\.env.local (or env) without printing secrets.
 * Usage (when owner authorizes 1 minimal live LLM call):
 *   npx tsx apps/web/scripts/live-tool-smoke.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { GeminiProvider } from '@victor/core';
import { VICTOR_TOOL_DECLARATIONS } from '../src/lib/victor/tool-orchestrator';

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.+)\s*$/);
    if (m && !process.env[m[1]]) {
      process.env[m[1]] = m[2].trim().replace(/^['"]|['"]$/g, '');
    }
  }
}

async function main() {
  loadEnvLocal();
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) {
    console.error('BLOCKED: GEMINI_API_KEY is not set.');
    process.exit(2);
  }
  const modelName = process.env.GEMINI_MODEL_NAME?.trim() || 'gemini-3.5-flash-lite';
  const provider = new GeminiProvider({ apiKey: key, modelName });
  const result = await provider.generateWithTools(
    [
      {
        id: 'smoke-1' as any,
        conversationId: 'smoke-conv' as any,
        role: 'user',
        content: 'Check my device telemetry using the appropriate tool.',
        deviceId: 'smoke-dev' as any,
        createdAt: new Date().toISOString(),
      },
    ],
    'You are Victor. Use structured tools when an action is requested.',
    VICTOR_TOOL_DECLARATIONS
  );

  console.log(
    JSON.stringify(
      {
        ok: true,
        model: modelName,
        toolCalls: result.toolCalls.map((tc) => ({ name: tc.name, args: tc.args })),
        hasText: Boolean(result.content),
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error('LIVE_SMOKE_FAILED:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
