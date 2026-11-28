import { createError, type H3Event } from 'h3';
import type { DbAgentRequestBody } from '~/components/modules/agent/types';

/** Runs a chat turn on a local agent CLI. Implemented with the CLI drivers. */
export async function runCliAgentChat(
  _event: H3Event,
  _body: DbAgentRequestBody
): Promise<Response> {
  throw createError({
    statusCode: 501,
    message: 'Local CLI agents are not available yet.',
  });
}
