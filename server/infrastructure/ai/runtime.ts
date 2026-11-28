import { createError, type H3Event } from 'h3';
import {
  isDesktopRuntime,
  isLocalMcpRequest,
} from '~/server/infrastructure/mcp';

/**
 * Set by the Electron sidecar and by the NPX entry. AI features (Mastra
 * memory on disk, scanning local AI tools, spawning agent CLIs) touch the
 * machine the server runs on, so they stay off on shared web deployments.
 */
export const LOCAL_AI_RUNTIME_ENV = 'ORCAQ_LOCAL_RUNTIME';

export interface AiRuntimeInfo {
  /** AI is available for this request. */
  enabled: boolean;
  /** Running inside the Electron desktop app. */
  desktop: boolean;
  /** Why AI is off, when it is. */
  reason?: AiRuntimeDisabledReason;
}

export enum AiRuntimeDisabledReason {
  WebRuntime = 'web-runtime',
  RemoteRequest = 'remote-request',
}

export function isLocalAiRuntime(): boolean {
  return process.env[LOCAL_AI_RUNTIME_ENV] === '1' || isDesktopRuntime();
}

export function getAiRuntimeInfo(event: H3Event): AiRuntimeInfo {
  const desktop = isDesktopRuntime();

  if (!isLocalAiRuntime()) {
    return {
      enabled: false,
      desktop,
      reason: AiRuntimeDisabledReason.WebRuntime,
    };
  }

  // An NPX server may bind 0.0.0.0: only the person on this machine may use
  // features that read its files or run its CLIs.
  if (!isLocalMcpRequest(event)) {
    return {
      enabled: false,
      desktop,
      reason: AiRuntimeDisabledReason.RemoteRequest,
    };
  }

  return { enabled: true, desktop };
}

/** Rejects AI requests outside the desktop app / NPX, or from another host. */
export function assertLocalAiRequest(event: H3Event): void {
  const info = getAiRuntimeInfo(event);

  if (info.enabled) return;

  throw createError({
    statusCode: info.reason === AiRuntimeDisabledReason.WebRuntime ? 404 : 403,
    statusMessage:
      info.reason === AiRuntimeDisabledReason.WebRuntime
        ? 'AI features are only available in the OrcaQ desktop app or NPX.'
        : 'AI features only accept requests from this machine.',
  });
}
