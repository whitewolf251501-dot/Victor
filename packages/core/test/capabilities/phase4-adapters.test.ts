import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  BUILTIN_ADAPTERS,
  BUILTIN_CAPABILITIES,
  CapabilityRegistry,
  createSandboxedFileAdapters,
  emailDraftAdapter,
  emailSendAdapter,
  extractReadableTextFromHtml,
  messageDraftAdapter,
  resolveSandboxedPath,
  validatePublicHttpUrl,
} from '../../src/index';
import type { CapabilityId } from '@victor/shared';

describe('Phase 4: Web Fetch SSRF, File Sandbox, Communication & Registry Health', () => {
  it('M4.10 validatePublicHttpUrl blocks private/loopback/non-HTTP URLs and allows public HTTPS', () => {
    assert.ok(validatePublicHttpUrl('https://example.com/docs').hostname === 'example.com');
    for (const bad of [
      'http://localhost:3000/api',
      'http://127.0.0.1/admin',
      'http://169.254.169.254/latest/meta-data',
      'http://10.0.0.5/internal',
      'http://192.168.1.1/',
      'file:///etc/passwd',
    ]) {
      assert.throws(() => validatePublicHttpUrl(bad));
    }

    const extracted = extractReadableTextFromHtml(
      '<html><head><title>Victor Docs</title><script>alert(1)</script></head><body><h1>Status</h1><p>Online &amp; ready</p></body></html>'
    );
    assert.equal(extracted.title, 'Victor Docs');
    assert.ok(extracted.text.includes('Status Online & ready'));
    assert.ok(!extracted.text.includes('alert(1)'));
  });

  it('M4.9 resolveSandboxedPath blocks traversal & sensitive files and executes real sandboxed read/write', async () => {
    const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'victor-sandbox-'));
    try {
      for (const bad of ['../escape.txt', '/etc/passwd', 'C:\\Windows\\win.ini', '.env.local', '.git/config']) {
        assert.throws(() => resolveSandboxedPath(tempRoot, bad));
      }

      const [readAdapter, writeAdapter] = createSandboxedFileAdapters(tempRoot);
      const writeRes = await writeAdapter.execute({ path: 'notes/brief.txt', content: 'Phase 4 sandbox OK' });
      assert.equal(writeRes.evidence?.verified, true);

      const readRes = await readAdapter.execute({ path: 'notes/brief.txt' });
      assert.equal((readRes.data as { content: string }).content, 'Phase 4 sandbox OK');
    } finally {
      await fs.rm(tempRoot, { recursive: true, force: true });
    }
  });

  it('M4.7 & M4.8 email/message draft adapters stage without sending; emailSend refuses unconfigured fake delivery', async () => {
    const emailDraft = await emailDraftAdapter.execute({
      to: 'boss@example.com',
      subject: 'Status',
      body: 'Daily MVP verified.',
    });
    assert.equal((emailDraft.data as { drafted: boolean; sent: boolean }).drafted, true);
    assert.equal((emailDraft.data as { sent: boolean }).sent, false);

    const msgDraft = await messageDraftAdapter.execute({
      recipient: '+910000000000',
      channel: 'whatsapp',
      text: 'Standing by.',
    });
    assert.equal((msgDraft.data as { drafted: boolean }).drafted, true);

    const prevResend = process.env.RESEND_API_KEY;
    const prevWebhook = process.env.EMAIL_WEBHOOK_URL;
    delete process.env.RESEND_API_KEY;
    delete process.env.EMAIL_WEBHOOK_URL;
    try {
      await assert.rejects(
        () => emailSendAdapter.execute({ to: 'a@b.com', subject: 'Test', body: 'Hello' }),
        /EMAIL_PROVIDER_UNCONFIGURED/
      );
    } finally {
      if (prevResend) process.env.RESEND_API_KEY = prevResend;
      if (prevWebhook) process.env.EMAIL_WEBHOOK_URL = prevWebhook;
    }
  });

  it('M4.1 CapabilityRegistry registers all builtin capabilities and checks adapter health', async () => {
    const registry = new CapabilityRegistry(BUILTIN_CAPABILITIES, BUILTIN_ADAPTERS);
    assert.ok(registry.getCapability('vic.web.fetch' as CapabilityId));
    assert.ok(registry.getCapability('vic.file.read' as CapabilityId));
    assert.ok(registry.getCapability('vic.email.draft' as CapabilityId));
    assert.ok(registry.getCapability('vic.email.send' as CapabilityId));

    const health = await registry.checkAllHealth();
    assert.ok(health['vic.web.fetch']?.status === 'healthy');
    assert.ok(health['vic.file.read']?.status === 'healthy');
  });
});
