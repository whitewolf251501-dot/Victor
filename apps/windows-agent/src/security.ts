import fs from 'node:fs';
import path from 'node:path';

export type AgentActionType = 'file.read' | 'file.list' | 'shell.exec' | 'task.run' | 'device.status';

export interface PairingRecord {
  deviceId: string;
  deviceToken: string;
  deviceName: string;
  serverUrl: string;
  pairedAt: string;
  allowedRoots: string[];
  allowedCommands: string[];
}

export interface AgentActionRequest {
  id: string;
  action: AgentActionType;
  target?: string;
  args?: string[];
  reason: string;
}

export interface AuditEntry {
  timestamp: string;
  requestId: string;
  action: AgentActionType;
  target?: string;
  decision: 'approved' | 'denied' | 'blocked';
  detail: string;
}

const BLOCKED_FILENAME_PATTERNS = [
  /^\.env(\..+)?$/i,
  /\.pem$/i,
  /\.key$/i,
  /\.pfx$/i,
  /\.p12$/i,
  /^id_rsa/i,
  /^id_ed25519/i,
  /credentials\.json$/i,
  /pairing\.json$/i,
];

const SHELL_METACHAR_RE = /[;&|`$<>!]/;

/**
 * Validates that a requested local path resolves strictly inside one of the
 * explicitly configured allowedRoots and does not target sensitive secret files.
 */
export function validateSafePath(requestedPath: string, allowedRoots: string[]): { ok: boolean; resolved?: string; error?: string } {
  if (!requestedPath || typeof requestedPath !== 'string') {
    return { ok: false, error: 'Path is required.' };
  }
  if (requestedPath.startsWith('\\\\') || requestedPath.includes('\0')) {
    return { ok: false, error: 'UNC or null-byte paths are forbidden.' };
  }
  if (allowedRoots.length === 0) {
    return { ok: false, error: 'No allowedRoots configured for this paired agent.' };
  }

  let resolved = path.resolve(requestedPath);
  try {
    if (fs.existsSync(resolved)) {
      resolved = fs.realpathSync(resolved);
    }
  } catch {
    return { ok: false, error: `Could not resolve real path for '${requestedPath}'.` };
  }
  const baseName = path.basename(resolved);

  for (const pattern of BLOCKED_FILENAME_PATTERNS) {
    if (pattern.test(baseName)) {
      return { ok: false, error: `Access to sensitive file '${baseName}' is blocked.` };
    }
  }

  const insideRoot = allowedRoots.some((root) => {
    let resolvedRoot = path.resolve(root);
    try {
      if (fs.existsSync(resolvedRoot)) {
        resolvedRoot = fs.realpathSync(resolvedRoot);
      }
    } catch {
      return false;
    }
    const rel = path.relative(resolvedRoot, resolved);
    return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
  });

  if (!insideRoot) {
    return { ok: false, error: `Path '${resolved}' is outside explicitly allowedRoots.` };
  }

  return { ok: true, resolved };
}

/**
 * Validates that a command executable is explicitly allowlisted and arguments
 * contain no shell injection metacharacters or inline code-eval flags.
 */
export function validateSafeCommand(
  command: string,
  args: string[] = [],
  allowedCommands: string[] = []
): { ok: boolean; error?: string } {
  if (!command || typeof command !== 'string') {
    return { ok: false, error: 'Command is required.' };
  }
  const normalizedCmd = path.basename(command).toLowerCase();
  const allowedSet = new Set(allowedCommands.map((c) => path.basename(c).toLowerCase()));

  if (!allowedSet.has(normalizedCmd)) {
    return { ok: false, error: `Command '${normalizedCmd}' is not in allowedCommands.` };
  }
  if (SHELL_METACHAR_RE.test(command)) {
    return { ok: false, error: 'Command contains forbidden shell metacharacters.' };
  }
  for (const arg of args) {
    if (typeof arg !== 'string' || arg.includes('\0') || SHELL_METACHAR_RE.test(arg)) {
      return { ok: false, error: 'Command argument contains forbidden characters.' };
    }
    if (/^-enc(odedcommand)?$/i.test(arg.trim())) {
      return { ok: false, error: 'Encoded PowerShell commands are forbidden.' };
    }
    if (/^(-e|--eval|-p|--print|-c)$/i.test(arg.trim())) {
      return { ok: false, error: 'Inline script evaluation flags are forbidden.' };
    }
  }
  return { ok: true };
}
