import type { H3Event } from 'h3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  AiRuntimeDisabledReason,
  LOCAL_AI_RUNTIME_ENV,
  assertLocalAiRequest,
  getAiRuntimeInfo,
  isLocalAiRuntime,
} from '~/server/infrastructure/ai';
import { DESKTOP_RUNTIME_ENV } from '~/server/infrastructure/mcp';

function createEvent(
  remoteAddress: string,
  headers: Record<string, string> = { host: '127.0.0.1:3000' }
): H3Event {
  return {
    node: { req: { socket: { remoteAddress }, headers } },
  } as unknown as H3Event;
}

describe('AI runtime gate', () => {
  let savedLocal: string | undefined;
  let savedDesktop: string | undefined;

  beforeEach(() => {
    savedLocal = process.env[LOCAL_AI_RUNTIME_ENV];
    savedDesktop = process.env[DESKTOP_RUNTIME_ENV];
    delete process.env[LOCAL_AI_RUNTIME_ENV];
    delete process.env[DESKTOP_RUNTIME_ENV];
  });

  afterEach(() => {
    if (savedLocal === undefined) delete process.env[LOCAL_AI_RUNTIME_ENV];
    else process.env[LOCAL_AI_RUNTIME_ENV] = savedLocal;
    if (savedDesktop === undefined) delete process.env[DESKTOP_RUNTIME_ENV];
    else process.env[DESKTOP_RUNTIME_ENV] = savedDesktop;
  });

  it('is off on the web runtime', () => {
    expect(isLocalAiRuntime()).toBe(false);
    expect(getAiRuntimeInfo(createEvent('127.0.0.1'))).toEqual({
      enabled: false,
      desktop: false,
      reason: AiRuntimeDisabledReason.WebRuntime,
    });
  });

  it('is on for NPX with ORCAQ_LOCAL_RUNTIME=1 and a loopback request', () => {
    process.env[LOCAL_AI_RUNTIME_ENV] = '1';

    expect(getAiRuntimeInfo(createEvent('127.0.0.1'))).toEqual({
      enabled: true,
      desktop: false,
    });
  });

  it('is on in the desktop runtime even without the local flag', () => {
    process.env[DESKTOP_RUNTIME_ENV] = '1';

    expect(isLocalAiRuntime()).toBe(true);
    expect(getAiRuntimeInfo(createEvent('::1'))).toEqual({
      enabled: true,
      desktop: true,
    });
  });

  it('refuses requests from another host on a local runtime', () => {
    process.env[LOCAL_AI_RUNTIME_ENV] = '1';

    expect(
      getAiRuntimeInfo(
        createEvent('192.168.1.20', { host: '192.168.1.5:3000' })
      )
    ).toMatchObject({
      enabled: false,
      reason: AiRuntimeDisabledReason.RemoteRequest,
    });
  });

  it('refuses DNS-rebinding origins on a local runtime', () => {
    process.env[LOCAL_AI_RUNTIME_ENV] = '1';

    expect(
      getAiRuntimeInfo(
        createEvent('127.0.0.1', {
          host: '127.0.0.1:3000',
          origin: 'https://evil.example',
        })
      ).enabled
    ).toBe(false);
  });

  it('assertLocalAiRequest throws 404 on web and 403 for remote requests', () => {
    expect(() => assertLocalAiRequest(createEvent('127.0.0.1'))).toThrow(
      expect.objectContaining({ statusCode: 404 })
    );

    process.env[LOCAL_AI_RUNTIME_ENV] = '1';

    expect(() =>
      assertLocalAiRequest(createEvent('10.0.0.2', { host: '10.0.0.1:3000' }))
    ).toThrow(expect.objectContaining({ statusCode: 403 }));
    expect(() => assertLocalAiRequest(createEvent('127.0.0.1'))).not.toThrow();
  });
});
