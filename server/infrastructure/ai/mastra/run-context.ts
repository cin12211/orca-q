import { RequestContext } from '@mastra/core/request-context';
import type { LanguageModel, ToolSet } from 'ai';

/** Everything one chat request decides: model, tools and instructions. */
export interface DbAgentRun {
  model: LanguageModel;
  tools: ToolSet;
  instructions: string;
}

const RUN_KEY = 'orcaq.dbAgentRun';

export function createRunContext(run: DbAgentRun): RequestContext {
  const context = new RequestContext();
  context.set(RUN_KEY, run);
  return context;
}

export function getRun(context: RequestContext): DbAgentRun {
  const run = context.get(RUN_KEY) as DbAgentRun | undefined;
  if (!run) {
    throw new Error('The OrcaQ agent was called without a run context.');
  }
  return run;
}
