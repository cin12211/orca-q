import { execFile } from 'node:child_process';
import { augmentedPath } from './augmented-path';

/** Env vars that carry provider credentials: never handed to a probe. */
const CREDENTIAL_ENV = [
  'OPENAI_API_KEY',
  'ANTHROPIC_API_KEY',
  'ANTHROPIC_AUTH_TOKEN',
  'GEMINI_API_KEY',
  'GOOGLE_API_KEY',
  'XAI_API_KEY',
  'OPENROUTER_API_KEY',
  'DEEPSEEK_API_KEY',
  'MOONSHOT_API_KEY',
];

/** The process env with the augmented PATH and no provider credentials. */
export function probeEnv(
  env: NodeJS.ProcessEnv = process.env
): NodeJS.ProcessEnv {
  const next: NodeJS.ProcessEnv = { ...env, PATH: augmentedPath(env) };
  for (const key of CREDENTIAL_ENV) delete next[key];
  // Never let a probe inherit the sidecar's Node-mode switch.
  delete next.ELECTRON_RUN_AS_NODE;
  return next;
}

export interface CommandResult {
  ok: boolean;
  stdout: string;
  stderr: string;
  code: number | null;
  timedOut: boolean;
}

export function runCommand(
  file: string,
  args: string[],
  timeoutMs = 10_000,
  /** Raise for commands with large output, such as a model catalog. */
  maxBuffer = 256 * 1024
): Promise<CommandResult> {
  return new Promise(resolve => {
    execFile(
      file,
      args,
      {
        timeout: timeoutMs,
        killSignal: 'SIGKILL',
        maxBuffer,
        env: probeEnv(),
        windowsHide: true,
      },
      (error, stdout, stderr) => {
        const failure = error as
          | (NodeJS.ErrnoException & {
              killed?: boolean;
              code?: number | string;
            })
          | null;
        resolve({
          ok: !failure,
          stdout: String(stdout ?? ''),
          stderr: String(stderr ?? ''),
          code:
            typeof failure?.code === 'number'
              ? failure.code
              : failure
                ? null
                : 0,
          timedOut: Boolean(failure?.killed),
        });
      }
    );
  });
}
