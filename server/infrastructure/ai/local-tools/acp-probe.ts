import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { readAcpSessionModels, type AcpSessionModels } from './model-catalog';
import { probeEnv } from './run-command';

const PROBE_TIMEOUT_MS = 20_000;
const ACP_PROTOCOL_VERSION = 1;

/**
 * Starts an ACP agent, opens one empty session (no prompt, no MCP servers)
 * and reads the models it offers. Nothing is sent to a model.
 */
export function probeAcpModels(
  binaryPath: string,
  acpArgs: string[]
): Promise<AcpSessionModels | null> {
  const cwd = mkdtempSync(path.join(tmpdir(), 'orcaq-acp-probe-'));

  return new Promise(resolve => {
    let settled = false;
    const child = spawn(binaryPath, acpArgs, {
      cwd,
      env: probeEnv(),
      stdio: ['pipe', 'pipe', 'ignore'],
      windowsHide: true,
    });

    const finish = (value: AcpSessionModels | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      child.kill('SIGTERM');
      rmSync(cwd, { recursive: true, force: true });
      resolve(value);
    };
    const timer = setTimeout(() => finish(null), PROBE_TIMEOUT_MS);

    const send = (id: number, method: string, params: unknown) => {
      if (!child.stdin.writable) return;
      child.stdin.write(
        `${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`
      );
    };

    let buffer = '';
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => {
      buffer += chunk;
      let index = buffer.indexOf('\n');
      while (index >= 0) {
        const line = buffer.slice(0, index).trim();
        buffer = buffer.slice(index + 1);
        index = buffer.indexOf('\n');
        if (!line) continue;

        let message: { id?: unknown; result?: unknown; error?: unknown };
        try {
          message = JSON.parse(line);
        } catch {
          continue;
        }
        if (message.id === 1) {
          if (message.error) return finish(null);
          send(2, 'session/new', { cwd, mcpServers: [] });
        } else if (message.id === 2) {
          finish(message.error ? null : readAcpSessionModels(message.result));
        }
      }
    });

    child.on('error', () => finish(null));
    child.on('close', () => finish(null));

    send(1, 'initialize', {
      protocolVersion: ACP_PROTOCOL_VERSION,
      clientCapabilities: {
        fs: { readTextFile: false, writeTextFile: false },
        terminal: false,
      },
    });
  });
}
