/** Chunk types whose AI SDK v6 schema has no `providerMetadata` field. */
const NO_PROVIDER_METADATA = new Set([
  'tool-output-available',
  'tool-output-error',
  'tool-output-denied',
]);

/**
 * Mastra attaches `providerMetadata` (its tool `modelOutput`) to tool output
 * chunks, which the AI SDK v6 client rejects as unknown keys and then drops
 * the whole stream. Removes it before the stream reaches the client.
 */
export function stripUnsupportedChunkFields<T>(): TransformStream<T, T> {
  return new TransformStream<T, T>({
    transform(chunk, controller) {
      const record = chunk as Record<string, unknown> | null;
      if (
        record &&
        typeof record === 'object' &&
        NO_PROVIDER_METADATA.has(String(record.type)) &&
        'providerMetadata' in record
      ) {
        const { providerMetadata: _dropped, ...rest } = record;
        controller.enqueue(rest as T);
        return;
      }
      controller.enqueue(chunk);
    },
  });
}
