import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { executeAuthorizedAction } from '../src/agent.js';
import type { PairingRecord } from '../src/security.js';

describe('Victor Windows Background Agent Security & Execution', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'victor-win-agent-'));
  const allowedDir = path.join(tmpDir, 'workspace');
  fs.mkdirSync(allowedDir, { recursive: true });
  fs.writeFileSync(path.join(allowedDir, 'notes.txt'), 'Victor authorized test file', 'utf-8');
  fs.writeFileSync(path.join(allowedDir, '.env'), 'SECRET=should_never_leak', 'utf-8');

  const pairing: PairingRecord = {
    deviceId: 'dev_win_test_1',
    deviceToken: 'tok_test_123',
    deviceName: 'Test Windows Laptop',
    serverUrl: 'https://web-kappa-three-yxcipefm7j.vercel.app',
    pairedAt: new Date().toISOString(),
    allowedRoots: [allowedDir],
    allowedCommands: ['node'],
  };

  it('blocks execution when agent is not explicitly paired', async () => {
    const res = await executeAuthorizedAction(
      { id: 'r1', action: 'device.status', reason: 'test' },
      null,
      async () => true,
      tmpDir
    );
    assert.equal(res.ok, false);
    assert.equal(res.status, 'blocked');
  });

  it('blocks path traversal and sensitive .env files even if approved', async () => {
    const traversal = await executeAuthorizedAction(
      { id: 'r2', action: 'file.read', target: path.join(allowedDir, '..', 'outside.txt'), reason: 'test' },
      pairing,
      async () => true,
      tmpDir
    );
    assert.equal(traversal.ok, false);
    assert.equal(traversal.status, 'blocked');

    const envRead = await executeAuthorizedAction(
      { id: 'r3', action: 'file.read', target: path.join(allowedDir, '.env'), reason: 'test' },
      pairing,
      async () => true,
      tmpDir
    );
    assert.equal(envRead.ok, false);
    assert.equal(envRead.status, 'blocked');
  });

  it('denies file/shell operations without explicit user authorization', async () => {
    const denied = await executeAuthorizedAction(
      { id: 'r4', action: 'file.read', target: path.join(allowedDir, 'notes.txt'), reason: 'test' },
      pairing,
      async () => false,
      tmpDir
    );
    assert.equal(denied.ok, false);
    assert.equal(denied.status, 'denied');
  });

  it('blocks unallowlisted commands and shell metacharacters', async () => {
    const badCmd = await executeAuthorizedAction(
      { id: 'r5', action: 'shell.exec', target: 'powershell', args: ['-Command', 'whoami'], reason: 'test' },
      pairing,
      async () => true,
      tmpDir
    );
    assert.equal(badCmd.ok, false);
    assert.equal(badCmd.status, 'blocked');

    const metachar = await executeAuthorizedAction(
      { id: 'r6', action: 'shell.exec', target: 'node', args: ['-e', 'console.log(1); & calc'], reason: 'test' },
      pairing,
      async () => true,
      tmpDir
    );
    assert.equal(metachar.ok, false);
    assert.equal(metachar.status, 'blocked');
  });

  it('executes explicitly authorized file.read, file.list, and shell.exec and writes audit log', async () => {
    const readRes = await executeAuthorizedAction(
      { id: 'r7', action: 'file.read', target: path.join(allowedDir, 'notes.txt'), reason: 'read notes' },
      pairing,
      async () => true,
      tmpDir
    );
    assert.equal(readRes.ok, true);
    assert.match(String((readRes.output as { content: string }).content), /Victor authorized test file/);

    const shellRes = await executeAuthorizedAction(
      { id: 'r8', action: 'shell.exec', target: 'node', args: ['-v'], reason: 'check node version' },
      pairing,
      async () => true,
      tmpDir
    );
    assert.equal(shellRes.ok, true);
    assert.match(String((shellRes.output as { stdout: string }).stdout), /^v\d+/);

    const auditContent = fs.readFileSync(path.join(tmpDir, 'audit.jsonl'), 'utf-8');
    assert.ok(auditContent.includes('"requestId":"r7"'));
    assert.ok(auditContent.includes('"requestId":"r8"'));
  });
});
