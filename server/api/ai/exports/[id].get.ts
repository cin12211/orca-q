import {
  createError,
  defineEventHandler,
  getRouterParam,
  setResponseHeader,
} from 'h3';
import { assertLocalAiRequest } from '~/server/infrastructure/ai';
import { readAgentExport } from '~/server/infrastructure/ai/exports';

/** Downloads a file an agent exported in a chat. */
export default defineEventHandler(async event => {
  assertLocalAiRequest(event);

  const file = await readAgentExport(getRouterParam(event, 'id') ?? '');
  if (!file) {
    throw createError({ statusCode: 404, message: 'This export is gone.' });
  }

  setResponseHeader(event, 'Content-Type', file.mimeType);
  setResponseHeader(
    event,
    'Content-Disposition',
    `attachment; filename*=UTF-8''${encodeURIComponent(file.filename)}`
  );
  return file.data;
});
