import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type { CapabilityAdapter } from '../adapter-interface';
import type { CapabilityId } from '@victor/shared';

const FORBIDDEN_SEGMENTS = new Set(['.git', '.env', '.env.local', '.env.production', 'id_rsa', 'secrets']);

export function resolveSandboxedPath(rootDir: string, relativePath: string): string {
  const cleanRel = relativePath.trim().replace(/\\/g, '/');
  if (!cleanRel || cleanRel.startsWith('/') || /^[a-zA-Z]:/.test(cleanRel)) {
    throw new Error('Absolute file paths are not permitted inside Victor sandbox.');
  }

  const segments = cleanRel.split('/').filter(Boolean);
  for (const seg of segments) {
    if (seg === '..' || FORBIDDEN_SEGMENTS.has(seg.toLowerCase()) || seg.toLowerCase().startsWith('.env')) {
      throw new Error(`Access to restricted or traversal path segment '${seg}' is blocked.`);
    }
  }

  const resolvedRoot = path.resolve(rootDir);
  const resolvedTarget = path.resolve(resolvedRoot, cleanRel);
  if (resolvedTarget !== resolvedRoot && !resolvedTarget.startsWith(resolvedRoot + path.sep)) {
    throw new Error('Resolved path escapes sandboxed workspace root.');
  }
  return resolvedTarget;
}

export function createSandboxedFileAdapters(rootDir: string): CapabilityAdapter[] {
  const readAdapter: CapabilityAdapter = {
    capabilityId: 'vic.file.read' as CapabilityId,
    version: '1.0.0',
    execute: async (params) => {
      const targetRel = String(params.path ?? '').trim();
      if (!targetRel) throw new Error('path parameter is required.');
      const absPath = resolveSandboxedPath(rootDir, targetRel);
      const content = await fs.readFile(absPath, 'utf-8');
      return {
        data: {
          path: targetRel,
          content,
          bytes: Buffer.byteLength(content, 'utf-8'),
        },
        evidence: {
          verified: true,
          verificationLevel: 'deterministic',
          verifier: 'SandboxedFileAdapter',
        },
      };
    },
    checkHealth: async () => ({ status: 'healthy', latencyMs: 5 }),
  };

  const writeAdapter: CapabilityAdapter = {
    capabilityId: 'vic.file.write' as CapabilityId,
    version: '1.0.0',
    execute: async (params) => {
      const targetRel = String(params.path ?? '').trim();
      const content = String(params.content ?? '');
      if (!targetRel) throw new Error('path parameter is required.');
      const absPath = resolveSandboxedPath(rootDir, targetRel);
      await fs.mkdir(path.dirname(absPath), { recursive: true });
      await fs.writeFile(absPath, content, 'utf-8');
      return {
        data: {
          path: targetRel,
          bytesWritten: Buffer.byteLength(content, 'utf-8'),
          writtenAt: new Date().toISOString(),
        },
        evidence: {
          verified: true,
          verificationLevel: 'deterministic',
          verifier: 'SandboxedFileAdapter',
        },
      };
    },
    checkHealth: async () => ({ status: 'healthy', latencyMs: 5 }),
  };

  return [readAdapter, writeAdapter];
}
