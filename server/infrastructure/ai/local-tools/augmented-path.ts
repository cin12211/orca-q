import { accessSync, constants, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

function nvmBinDirs(home: string): string[] {
  try {
    const base = path.join(home, '.nvm', 'versions', 'node');
    return readdirSync(base)
      .filter(version => version.startsWith('v'))
      .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))
      .map(version => path.join(base, version, 'bin'));
  } catch {
    return [];
  }
}

/**
 * Install folders of the agent CLIs. A desktop app started from Finder or
 * the Start menu gets a bare PATH, so these are searched as well (the same
 * list OpenMausBot uses).
 */
export function knownCliDirs(
  platform: NodeJS.Platform = process.platform,
  home: string = homedir(),
  env: NodeJS.ProcessEnv = process.env
): string[] {
  if (platform === 'win32') {
    const appData = env.APPDATA ?? path.join(home, 'AppData', 'Roaming');
    const localAppData =
      env.LOCALAPPDATA ?? path.join(home, 'AppData', 'Local');
    return [
      path.join(appData, 'npm'),
      path.join(localAppData, 'Programs'),
      path.join(home, '.local', 'bin'),
      path.join(home, '.bun', 'bin'),
      path.join(home, 'scoop', 'shims'),
      path.join(localAppData, 'Microsoft', 'WinGet', 'Links'),
    ];
  }

  return [
    path.join(home, '.local', 'bin'),
    path.join(home, '.claude', 'local'),
    path.join(home, '.npm-global', 'bin'),
    path.join(home, '.opencode', 'bin'),
    path.join(home, '.bun', 'bin'),
    path.join(home, '.volta', 'bin'),
    path.join(home, '.asdf', 'shims'),
    path.join(home, '.local', 'share', 'mise', 'shims'),
    path.join(home, 'bin'),
    ...(platform === 'darwin' ? ['/opt/homebrew/bin'] : []),
    '/usr/local/bin',
    '/usr/bin',
    ...nvmBinDirs(home),
  ];
}

export function augmentedPath(
  env: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform
): string {
  const separator = platform === 'win32' ? ';' : ':';
  const current = (env.PATH ?? env.Path ?? '').split(separator);
  return [
    ...new Set([...current, ...knownCliDirs(platform)].filter(Boolean)),
  ].join(separator);
}

const WINDOWS_EXTENSIONS = ['.exe', '.cmd', '.bat', ''];

/** First executable named `binary` on the augmented PATH, or null. */
export function findCliBinary(
  binary: string,
  searchPath: string = augmentedPath(),
  platform: NodeJS.Platform = process.platform
): string | null {
  const separator = platform === 'win32' ? ';' : ':';
  const extensions = platform === 'win32' ? WINDOWS_EXTENSIONS : [''];

  for (const dir of searchPath.split(separator)) {
    if (!dir) continue;
    for (const extension of extensions) {
      const candidate = path.join(dir, binary + extension);
      try {
        accessSync(candidate, constants.X_OK);
        return candidate;
      } catch {
        // keep looking
      }
    }
  }
  return null;
}
