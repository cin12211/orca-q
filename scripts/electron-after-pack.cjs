/**
 * electron-builder afterPack hook.
 *
 * One `out/runtime/` folder is packaged for every arch of a platform (macOS
 * arm64 and x64), so it holds native bindings for archs the current package
 * can never load. Remove them before signing so each package only ships its
 * own arch.
 */
const fs = require('node:fs');
const path = require('node:path');

// electron-builder's Arch enum: ia32 = 0, x64 = 1, armv7l = 2, arm64 = 3, universal = 4
const ARCH_NAMES = ['ia32', 'x64', 'armv7l', 'arm64', 'universal'];
const PLATFORMS = ['darwin', 'linux', 'win32'];
const ARCHS = ['ia32', 'x64', 'armv7l', 'arm64'];

// Scopes in runtime/server/node_modules that hold one package per platform/arch.
const NATIVE_SCOPES = ['@libsql', '@duckdb'];

function parseTarget(name) {
  // e.g. darwin-arm64, linux-x64-gnu, win32-x64-msvc, node-bindings-darwin-arm64
  const match = name.match(/(darwin|linux|win32)-(ia32|x64|armv7l|arm64)/);
  if (!match || !PLATFORMS.includes(match[1]) || !ARCHS.includes(match[2])) {
    return null;
  }
  return { platform: match[1], arch: match[2] };
}

function resourcesDir(context) {
  if (
    context.electronPlatformName === 'darwin' ||
    context.electronPlatformName === 'mas'
  ) {
    const appName = `${context.packager.appInfo.productFilename}.app`;
    return path.join(context.appOutDir, appName, 'Contents', 'Resources');
  }
  return path.join(context.appOutDir, 'resources');
}

exports.default = async function afterPack(context) {
  const arch = ARCH_NAMES[context.arch];
  const platform =
    context.electronPlatformName === 'mas'
      ? 'darwin'
      : context.electronPlatformName;
  if (arch === 'universal') return;

  const modules = path.join(
    resourcesDir(context),
    'runtime',
    'server',
    'node_modules'
  );

  for (const scope of NATIVE_SCOPES) {
    const scopeDir = path.join(modules, scope);
    if (!fs.existsSync(scopeDir)) continue;

    for (const entry of fs.readdirSync(scopeDir)) {
      const target = parseTarget(entry);
      if (!target) continue;
      if (target.platform === platform && target.arch === arch) continue;

      fs.rmSync(path.join(scopeDir, entry), { recursive: true, force: true });
      console.log(
        `  • afterPack: removed ${scope}/${entry} (not ${platform}-${arch})`
      );
    }
  }
};
