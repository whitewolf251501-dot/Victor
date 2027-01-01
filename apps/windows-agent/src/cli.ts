#!/usr/bin/env node
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import crypto from 'node:crypto';
import {
  executeAuthorizedAction,
  getDefaultAgentDataDir,
  loadPairingRecord,
  pairWithServer,
} from './agent.js';
import type { AgentActionType } from './security.js';

const VALID_ACTIONS = new Set<AgentActionType>([
  'device.status',
  'file.read',
  'file.list',
  'shell.exec',
  'task.run',
]);

function printUsage(): void {
  console.log(`Victor Windows Agent CLI

Usage:
  node dist/cli.js status
  node dist/cli.js pair --server <url> --code <6-digit-code> [--roots <dir1,dir2>] [--commands <cmd1,cmd2>] [--name <name>]
  node dist/cli.js run <action> [target] [--args <a1> <a2> ...] [--reason <text>] [--yes]
  node dist/cli.js serve [--port <47822>]
  node dist/cli.js audit [--tail <n>]

Actions:
  device.status | file.read | file.list | shell.exec | task.run

Data directory: ${getDefaultAgentDataDir()}`);
}

function getFlagValue(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  if (idx === -1 || idx + 1 >= args.length) return undefined;
  return args[idx + 1];
}

function getArgsAfterFlag(args: string[], flag: string): string[] {
  const idx = args.indexOf(flag);
  if (idx === -1) return [];
  const collected: string[] = [];
  for (let i = idx + 1; i < args.length; i++) {
    if (args[i].startsWith('--')) break;
    collected.push(args[i]);
  }
  return collected;
}

async function promptApproval(summary: string): Promise<boolean> {
  if (!input.isTTY) {
    console.error('Non-interactive terminal: refusing to auto-approve. Pass --yes to explicitly approve.');
    return false;
  }
  const rl = readline.createInterface({ input, output });
  try {
    const answer = (await rl.question(`Approve ${summary}? [y/N]: `)).trim().toLowerCase();
    return answer === 'y' || answer === 'yes';
  } finally {
    rl.close();
  }
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const cmd = argv[0];

  if (!cmd || cmd === 'help' || cmd === '--help' || cmd === '-h') {
    printUsage();
    return;
  }

  const dataDir = getDefaultAgentDataDir();

  if (cmd === 'status') {
    const pairing = loadPairingRecord(dataDir);
    if (!pairing) {
      console.log(JSON.stringify({ paired: false, dataDir }, null, 2));
      return;
    }
    console.log(
      JSON.stringify(
        {
          paired: true,
          deviceId: pairing.deviceId,
          deviceName: pairing.deviceName,
          serverUrl: pairing.serverUrl,
          pairedAt: pairing.pairedAt,
          allowedRoots: pairing.allowedRoots,
          allowedCommands: pairing.allowedCommands,
          dataDir,
        },
        null,
        2
      )
    );
    return;
  }

  if (cmd === 'pair') {
    const serverUrl = getFlagValue(argv, '--server');
    const code = getFlagValue(argv, '--code');
    if (!serverUrl || !code) {
      console.error('Error: --server and --code are required.');
      process.exitCode = 1;
      return;
    }
    const rootsRaw = getFlagValue(argv, '--roots');
    const cmdsRaw = getFlagValue(argv, '--commands');
    const deviceName = getFlagValue(argv, '--name');

    const record = await pairWithServer({
      serverUrl,
      code,
      deviceName,
      allowedRoots: rootsRaw ? rootsRaw.split(',').map((s) => s.trim()).filter(Boolean) : [],
      allowedCommands: cmdsRaw ? cmdsRaw.split(',').map((s) => s.trim()).filter(Boolean) : ['node', 'git'],
      dataDir,
    });

    console.log(
      JSON.stringify(
        {
          paired: true,
          deviceId: record.deviceId,
          deviceName: record.deviceName,
          serverUrl: record.serverUrl,
          allowedRoots: record.allowedRoots,
          allowedCommands: record.allowedCommands,
        },
        null,
        2
      )
    );
    return;
  }

  if (cmd === 'run') {
    const actionRaw = argv[1];
    if (!actionRaw || !VALID_ACTIONS.has(actionRaw as AgentActionType)) {
      console.error(`Error: invalid action '${actionRaw ?? ''}'. Expected one of: ${[...VALID_ACTIONS].join(', ')}`);
      process.exitCode = 1;
      return;
    }
    const action = actionRaw as AgentActionType;
    const maybeTarget = argv[2] && !argv[2].startsWith('--') ? argv[2] : undefined;
    const actionArgs = getArgsAfterFlag(argv, '--args');
    const reason = getFlagValue(argv, '--reason') ?? 'CLI invocation';
    const preApproved = argv.includes('--yes');

    const pairing = loadPairingRecord(dataDir);
    const requestId = `cli-${crypto.randomUUID().slice(0, 8)}`;

    const result = await executeAuthorizedAction(
      {
        id: requestId,
        action,
        target: maybeTarget,
        args: actionArgs.length > 0 ? actionArgs : undefined,
        reason,
      },
      pairing,
      async (req) => {
        if (preApproved) return true;
        const targetText = req.target ? ` ${req.target}` : '';
        const argsText = req.args && req.args.length > 0 ? ` [${req.args.join(' ')}]` : '';
        return promptApproval(`${req.action}${targetText}${argsText} (reason: ${req.reason})`);
      },
      dataDir
    );

    console.log(JSON.stringify(result, null, 2));
    if (!result.ok) process.exitCode = 1;
    return;
  }

  if (cmd === 'serve') {
    const portRaw = getFlagValue(argv, '--port') ?? '47822';
    const port = Number.parseInt(portRaw, 10);
    if (!Number.isFinite(port) || port < 1 || port > 65535) {
      console.error(`Error: invalid port '${portRaw}'.`);
      process.exitCode = 1;
      return;
    }

    fs.mkdirSync(dataDir, { recursive: true });
    const token = crypto.randomBytes(24).toString('hex');
    const tokenPath = path.join(dataDir, 'agent.token');
    fs.writeFileSync(tokenPath, token, { encoding: 'utf-8', mode: 0o600 });

    const sendJson = (res: http.ServerResponse, statusCode: number, payload: unknown) => {
      res.writeHead(statusCode, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(payload));
    };

    const readBody = (req: http.IncomingMessage): Promise<string> =>
      new Promise((resolve, reject) => {
        const chunks: Buffer[] = [];
        let size = 0;
        req.on('data', (chunk: Buffer) => {
          size += chunk.length;
          if (size > 64 * 1024) {
            reject(new Error('Request body too large'));
            req.destroy();
            return;
          }
          chunks.push(chunk);
        });
        req.on('end', () => resolve(Buffer.concat(chunks).toString('utf-8')));
        req.on('error', reject);
      });

    const isAuthorized = (req: http.IncomingMessage): boolean => {
      const provided = req.headers['x-victor-agent-token'];
      if (typeof provided !== 'string' || provided.length !== token.length) return false;
      return crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(token));
    };

    const server = http.createServer(async (req, res) => {
      const url = req.url ?? '/';
      if (req.method === 'GET' && url === '/v1/health') {
        const pairing = loadPairingRecord(dataDir);
        sendJson(res, 200, {
          ok: true,
          app: 'victor-windows-agent',
          port,
          paired: Boolean(pairing),
          deviceName: pairing?.deviceName ?? null,
          allowedRoots: pairing?.allowedRoots ?? [],
          allowedCommands: pairing?.allowedCommands ?? [],
        });
        return;
      }

      if (!isAuthorized(req)) {
        sendJson(res, 401, { ok: false, error: 'Missing or invalid X-Victor-Agent-Token.' });
        return;
      }

      if (req.method === 'GET' && url === '/v1/audit') {
        const auditFile = path.join(dataDir, 'audit.jsonl');
        if (!fs.existsSync(auditFile)) {
          sendJson(res, 200, { ok: true, entries: [] });
          return;
        }
        const entries = fs
          .readFileSync(auditFile, 'utf-8')
          .trim()
          .split(/\r?\n/)
          .filter(Boolean)
          .slice(-20)
          .map((line) => JSON.parse(line) as unknown);
        sendJson(res, 200, { ok: true, entries });
        return;
      }

      if (req.method === 'POST' && url === '/v1/action') {
        try {
          const raw = await readBody(req);
          const body = JSON.parse(raw) as {
            action?: string;
            target?: string;
            args?: string[];
            reason?: string;
            approved?: boolean;
          };
          if (!body.action || !VALID_ACTIONS.has(body.action as AgentActionType)) {
            sendJson(res, 400, { ok: false, error: `Invalid action '${body.action ?? ''}'.` });
            return;
          }
          const pairing = loadPairingRecord(dataDir);
          const isReadOnlyStatus = body.action === 'device.status';
          if (!isReadOnlyStatus) {
            sendJson(res, 403, {
              ok: false,
              error: `Action '${body.action}' cannot be self-approved over HTTP loopback. Run interactively with 'victor-windows-agent run'.`,
            });
            return;
          }
          const result = await executeAuthorizedAction(
            {
              id: `srv-${crypto.randomUUID().slice(0, 8)}`,
              action: body.action as AgentActionType,
              target: body.target,
              args: Array.isArray(body.args) ? body.args.map(String) : undefined,
              reason: body.reason ?? 'Loopback bridge request',
            },
            pairing,
            async () => true,
            dataDir
          );
          sendJson(res, result.ok ? 200 : 403, result);
        } catch (err: unknown) {
          sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : String(err) });
        }
        return;
      }

      sendJson(res, 404, { ok: false, error: 'Not found.' });
    });

    server.listen(port, '127.0.0.1', () => {
      console.log(`victor-windows-agent listening on http://127.0.0.1:${port}`);
      console.log(`token file: ${tokenPath}`);
    });
    return;
  }

  if (cmd === 'audit') {
    const auditFile = path.join(dataDir, 'audit.jsonl');
    const tailCount = Number.parseInt(getFlagValue(argv, '--tail') ?? '10', 10);
    if (!fs.existsSync(auditFile)) {
      console.log('No audit entries yet.');
      return;
    }
    const lines = fs
      .readFileSync(auditFile, 'utf-8')
      .trim()
      .split(/\r?\n/)
      .filter(Boolean);
    const slice = Number.isFinite(tailCount) && tailCount > 0 ? lines.slice(-tailCount) : lines;
    console.log(slice.join('\n'));
    return;
  }

  console.error(`Unknown command: ${cmd}`);
  printUsage();
  process.exitCode = 1;
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
});
