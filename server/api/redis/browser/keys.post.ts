import { readValidatedBody } from 'h3';
import { z } from 'zod';
import {
  connectionBodySchema,
  parseConnectionBody,
} from '~/server/infrastructure/nosql/redis/parse-connection-body';
import { listRedisKeyPage } from '~/server/infrastructure/nosql/redis/redis-browser.service';

const keyPageBodySchema = connectionBodySchema.extend({
  cursor: z.string().regex(/^\d+$/).optional(),
  prefix: z.string().optional(),
  search: z.string().optional(),
  mode: z.enum(['tree', 'flat']).optional(),
  pageSize: z.number().int().positive().optional(),
});

/**
 * One page of keys for the sidebar browser (see listRedisKeyPage). When the
 * client cancels the request (new search, other database, refresh), the scan
 * loop stops at its next SCAN round instead of walking on.
 */
export default defineEventHandler(async event => {
  const body = await readValidatedBody(event, keyPageBodySchema.parse);
  let aborted = false;

  event.node?.req?.once?.('close', () => {
    if (!event.node.res.writableEnded) {
      aborted = true;
    }
  });

  return listRedisKeyPage(parseConnectionBody(body), {
    cursor: body.cursor,
    prefix: body.prefix,
    search: body.search,
    mode: body.mode,
    pageSize: body.pageSize,
    isAborted: () => aborted,
  });
});
