import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  BUILTIN_CAPABILITIES,
  GeminiProvider,
  HybridRetriever,
  ModelRouter,
  OpenAICompatibleProvider,
  type ModelProvider,
} from '@victor/core';
import { VICTOR_TOOL_DECLARATIONS } from '../src/lib/victor/tool-orchestrator';

test('HybridRetriever strips stopwords so alarm/screen queries do not match CV chunks', () => {
  const alarmTokens = HybridRetriever.extractKeywords('Set an alarm for 2 minutes from now.');
  assert.deepEqual(alarmTokens, ['alarm']);

  const screenTokens = HybridRetriever.extractKeywords('What app and details are on my screen right now?');
  assert.deepEqual(screenTokens, []);

  const csvTokens = HybridRetriever.extractKeywords(
    'From victor_uat_sales_q1.csv, who managed March, what was March RevenueUSD, and what are the total Units?'
  );
  assert.ok(csvTokens.includes('victor'));
  assert.ok(csvTokens.includes('march'));
  assert.ok(csvTokens.includes('revenueusd'));
  assert.ok(!csvTokens.includes('from'));
  assert.ok(!csvTokens.includes('what'));
});

test('HybridRetriever matches document title/filename metadata and excludes unrelated docs', async () => {
  const fakeSupabase = {
    from(table: string) {
      if (table === 'knowledge_chunks') {
        return {
          select() { return this; },
          eq() { return this; },
          limit: async () => ({
            data: [
              {
                id: 'c-csv',
                document_id: 'd-csv',
                owner_id: 'owner-1',
                chunk_index: 0,
                content: 'Month,Region,Units,RevenueUSD,Manager\nMarch,South,150,22500,Kavya Nair',
                token_count: 20,
                created_at: '2026-12-25T00:00:00Z',
              },
              {
                id: 'c-cv',
                document_id: 'd-cv',
                owner_id: 'owner-1',
                chunk_index: 0,
                content: 'Shlok Pandya business operations technology automation Ahmedabad',
                token_count: 20,
                created_at: '2026-12-23T00:00:00Z',
              },
            ],
            error: null,
          }),
        };
      }
      return {
        select() { return this; },
        eq() { return this; },
        in: async () => ({
          data: [
            { id: 'd-csv', owner_id: 'owner-1', title: 'victor_uat_sales_q1', source_uri: 'victor_uat_sales_q1.csv', mime_type: 'text/csv', chunk_count: 1 },
            { id: 'd-cv', owner_id: 'owner-1', title: 'Shlok_Pandya_CV', source_uri: 'Shlok_Pandya_CV.pdf', mime_type: 'application/pdf', chunk_count: 9 },
          ],
          error: null,
        }),
      };
    },
  } as any;

  const retriever = new HybridRetriever(fakeSupabase);
  const csvHits = await retriever.searchKnowledge(
    'owner-1',
    'From victor_uat_sales_q1.csv who managed March RevenueUSD?',
    { includeDocumentMetadata: true }
  );
  assert.ok(csvHits.length >= 1);
  assert.equal(csvHits[0].document?.title, 'victor_uat_sales_q1');

  const alarmHits = await retriever.searchKnowledge(
    'owner-1',
    'Set an alarm for 2 minutes from now.',
    { includeDocumentMetadata: true }
  );
  assert.equal(alarmHits.length, 0);
});

test('ModelRouter skips text-only providers for image requests and routes strictly to vision providers', async () => {
  let textOnlyCalled = false;
  let visionCalled = false;

  const textOnly: ModelProvider = {
    getModelName: () => 'openai/gpt-oss-120b',
    isAvailable: async () => true,
    supportsVision: () => false,
    generateResponse: async () => { textOnlyCalled = true; return 'no vision'; },
    generateWithTools: async () => { textOnlyCalled = true; return { content: 'no vision', toolCalls: [] }; },
    async *streamResponse() { textOnlyCalled = true; yield 'no vision'; },
  };

  const visionCapable: ModelProvider = {
    getModelName: () => 'gemini-2.5-flash',
    isAvailable: async () => true,
    supportsVision: () => true,
    generateResponse: async () => { visionCalled = true; return 'Saw screenshot'; },
    generateWithTools: async () => { visionCalled = true; return { content: 'Saw screenshot', toolCalls: [] }; },
    async *streamResponse() { visionCalled = true; yield 'Saw screenshot'; },
  };

  const router = new ModelRouter({ primary: textOnly, fallbacks: [visionCapable] });
  const res = await router.generateWithTools(
    [
      {
        id: 'm1' as any,
        conversationId: 'c1' as any,
        role: 'user',
        content: 'What app is on my screen?',
        deviceId: '' as any,
        createdAt: new Date().toISOString(),
        imageAttachment: { mimeType: 'image/png', base64Data: 'iVBORw0KGgo=' },
      },
    ],
    'system',
    []
  );

  assert.equal(textOnlyCalled, false);
  assert.equal(visionCalled, true);
  assert.equal(res.content, 'Saw screenshot');

  const noVisionRouter = new ModelRouter({ primary: textOnly });
  await assert.rejects(
    () =>
      noVisionRouter.generateWithTools(
        [
          {
            id: 'm2' as any,
            conversationId: 'c1' as any,
            role: 'user',
            content: 'Describe image',
            deviceId: '' as any,
            createdAt: new Date().toISOString(),
            imageAttachment: { mimeType: 'image/png', base64Data: 'iVBORw0KGgo=' },
          },
        ],
        'system',
        []
      ),
    /vision-capable/i
  );
});

test('Provider supportsVision flags are accurate', () => {
  const groq = new OpenAICompatibleProvider({ apiKey: 'gsk_test', baseUrl: 'https://api.groq.com/openai/v1', modelName: 'openai/gpt-oss-120b' });
  const gpt4o = new OpenAICompatibleProvider({ apiKey: 'sk-test', modelName: 'gpt-4o-mini' });
  const gemini = new GeminiProvider({ apiKey: 'AIza_test', modelName: 'gemini-2.5-flash' });

  assert.equal(groq.supportsVision(), false);
  assert.equal(gpt4o.supportsVision(), true);
  assert.equal(gemini.supportsVision(), true);
});

test('New tools vic_memory_update and vic_alarm_set exist and are registered in BUILTIN_CAPABILITIES', () => {
  const toolNames = VICTOR_TOOL_DECLARATIONS.map((t) => t.name);
  assert.ok(toolNames.includes('vic_memory_update'));
  assert.ok(toolNames.includes('vic_alarm_set'));
  assert.ok(toolNames.includes('vic_task_plan'));

  const capIds = BUILTIN_CAPABILITIES.map((c) => c.id as string);
  assert.ok(capIds.includes('vic.memory.update'));
  assert.ok(capIds.includes('vic.alarm.set'));
});

test('Chat UI cleanup effect is unmount-only and does not depend on voiceOut', () => {
  const chatSrc = fs.readFileSync(
    path.join(process.cwd(), 'src/components/victor/command/chat.tsx'),
    'utf8'
  );
  assert.ok(!chatSrc.includes('}, [voiceOut])\n'), 'Cleanup effect must not depend on [voiceOut]');
  assert.ok(chatSrc.includes('voiceOutStopRef.current()'), 'Must invoke voiceOut.stop via ref on unmount');
  assert.ok(chatSrc.includes('inFlightRef.current'), 'Must guard against duplicate concurrent sends');
});

test('Middleware allows unauthenticated POST /api/devices/pair for laptop claim handshake', () => {
  const mwSrc = fs.readFileSync(path.join(process.cwd(), 'src/middleware.ts'), 'utf8');
  assert.ok(mwSrc.includes("pathname === '/api/devices/pair' && request.method === 'POST'"));
});

test('PairingProtocol claims code persisted in Supabase across stateless instances', async () => {
  const { DeviceRegistry, PairingProtocol } = await import('@victor/core');
  const rows = new Map<string, any>();
  const fakeSupabase = {
    from(table: string) {
      if (table === 'device_pairing_requests') {
        return {
          insert: async (r: any) => { rows.set(r.code, { ...r, claimed_at: null }); return { error: null }; },
          select() {
            const filters: Record<string, any> = {};
            const q = {
              eq(k: string, v: any) { filters[k] = v; return q; },
              maybeSingle: async () => ({ data: rows.get(filters.code) ?? null, error: null }),
            };
            return q;
          },
          update(patch: any) {
            const filters: Record<string, any> = {};
            let requireUnclaimed = false;
            const q: any = {
              eq(k: string, v: any) { filters[k] = v; return q; },
              is(k: string, v: any) { if (k === 'claimed_at' && v === null) requireUnclaimed = true; return q; },
              select: async () => {
                const row = rows.get(filters.code);
                if (!row) return { data: [], error: null };
                if (requireUnclaimed && row.claimed_at) return { data: [], error: null };
                Object.assign(row, patch);
                return { data: [{ code: row.code }], error: null };
              },
            };
            q.then = (resolve: any) => {
              const row = rows.get(filters.code);
              if (row) Object.assign(row, patch);
              return Promise.resolve({ error: null }).then(resolve);
            };
            return q;
          },
        };
      }
      return {
        upsert: async () => ({ error: null }),
        insert: (r: any) => ({ select: () => ({ single: async () => ({ data: { ...r, id: 'dev-1', enrolled_at: new Date().toISOString(), status: 'online' }, error: null }) }) }),
      };
    },
  } as any;

  // Instance A creates code
  const instA = new PairingProtocol(new DeviceRegistry(fakeSupabase), fakeSupabase);
  const req = await instA.createPairingCode('owner-1' as any, 'desktop', 'Laptop');

  // Fresh Instance B (empty inMemoryRequests, simulating Vercel cold lambda) claims it
  const instB = new PairingProtocol(new DeviceRegistry(fakeSupabase), fakeSupabase);
  const claimed = await instB.claimPairingCode(req.code, 'Laptop', 'desktop');
  assert.equal(claimed.success, true);
  assert.ok(claimed.deviceSecret);

  // Re-claim must fail (single-use atomic check)
  const reClaim = await instB.claimPairingCode(req.code, 'Laptop', 'desktop');
  assert.equal(reClaim.success, false);
});
