import { app } from 'electron';
import { spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createLogger } from '../logger';
import { getPersistDbPath } from '../persist/knex-db';
import {
  findFreePort,
  getRuntimeBinaryPath,
  RUNTIME_HOST,
  RUNTIME_PORT,
  waitForPort,
} from './port';

let sidecarProcess: ChildProcess | null = null;
const logger = createLogger('sidecar');

function logSidecarStream(level: 'info' | 'warn', data: Buffer): void {
  const message = data.toString('utf8').trim();

  if (!message) {
    return;
  }

  for (const line of message.split(/\r?\n/)) {
    logger[level](line);
  }
}

/**
 * Returns the V8 module compile cache directory inside Electron's userData folder.
 */
export function getSidecarCompileCacheDir(): string {
  const cacheDir = path.join(app.getPath('userData'), 'cc');
  try {
    fs.mkdirSync(cacheDir, { recursive: true });
  } catch {
    // Directory creation failed or already exists
  }
  return cacheDir;
}

/**
 * Spawn the Nitro runtime sidecar and wait for it to be ready.
 * Returns the URL the sidecar is listening on.
 */
export async function spawnSidecar(): Promise<string> {
  const port = await findFreePort(RUNTIME_PORT);
  const serverPath = getRuntimeBinaryPath();
  const compileCacheDir = getSidecarCompileCacheDir();

  logger.info('Starting Nitro runtime sidecar', {
    host: RUNTIME_HOST,
    port,
    serverPath,
    compileCacheDir,
  });

  sidecarProcess = spawn(process.execPath, [serverPath], {
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      NODE_COMPILE_CACHE: compileCacheDir,
      HOST: RUNTIME_HOST,
      PORT: String(port),
      NITRO_HOST: RUNTIME_HOST,
      NITRO_PORT: String(port),
      // Enables the built-in MCP endpoint (desktop only) and lets it read
      // saved connections and sessions.
      ORCAQ_DESKTOP_RUNTIME: '1',
      ORCAQ_PERSIST_DB_PATH: getPersistDbPath(),
      // Enables AI features (local memory, local AI tools, agent CLIs).
      ORCAQ_LOCAL_RUNTIME: '1',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  sidecarProcess.stdout?.on('data', (data: Buffer) => {
    logSidecarStream('info', data);
  });

  sidecarProcess.stderr?.on('data', (data: Buffer) => {
    logSidecarStream('warn', data);
  });

  sidecarProcess.on('exit', (code, signal) => {
    sidecarProcess = null;
    if (code !== 0 && signal !== 'SIGTERM' && signal !== 'SIGKILL') {
      logger.error(
        `Nitro runtime exited unexpectedly (code=${code}, signal=${signal})`
      );
      return;
    }

    logger.info(`Nitro runtime stopped (code=${code}, signal=${signal})`);
  });

  await waitForPort(port);
  logger.info('Nitro runtime sidecar is ready', {
    url: `http://${RUNTIME_HOST}:${port}`,
  });

  return `http://${RUNTIME_HOST}:${port}`;
}

/**
 * Kill the Nitro sidecar if it is running.
 */
export function killSidecar(): void {
  if (!sidecarProcess) return;

  try {
    logger.info('Stopping Nitro runtime sidecar');
    sidecarProcess.kill('SIGTERM');
  } catch {
    // Already dead — ignore
  }

  sidecarProcess = null;
}
