import { defineEventHandler } from 'h3';
import { getAiRuntimeInfo } from '~/server/infrastructure/ai';

/** Lets the client decide whether to show AI surfaces at all. */
export default defineEventHandler(event => getAiRuntimeInfo(event));
