export { augmentedPath, findCliBinary, knownCliDirs } from './augmented-path';
export {
  detectLocalTool,
  displayPath,
  scanLocalTools,
  type DetectDeps,
} from './detect';
export { probeEnv, runCommand, type CommandResult } from './run-command';
export {
  CliProtocol,
  getLocalToolDefinition,
  LOCAL_TOOL_DEFINITIONS,
  type LocalToolDefinition,
} from './tool-catalog';
