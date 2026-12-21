#!/usr/bin/env node
/**
 * Pre-build script for the Electron desktop release.
 * Runs before electron-builder packages the app.
 *
 * Steps:
 *   1. nuxt generate → .output/public (static SPA)
 *   2. Build Nitro server binary → out/runtime/
 *   3. tsc → compile electron/ TypeScript → out/electron/
 */
import { execSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  copyFileSync,
  rmSync,
  readdirSync,
  readFileSync,
  statSync,
  mkdtempSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = join(__dirname, '..');

const ELECTRON_RUNTIME_DIR = join(ROOT, 'out', 'runtime');

function log(msg) {
  console.log(`\x1b[36m[electron-build]\x1b[0m ${msg}`);
}

function run(cmd, cwd = ROOT) {
  log(`→ ${cmd}`);
  execSync(cmd, { stdio: 'inherit', cwd });
}

// ─── Step 0: Keep app.asar small ─────────────────────────────────────────
// electron-builder packs every package.json `dependencies` entry (and its own
// dependencies) into app.asar. The UI and the Nitro server already ship their
// node_modules in out/runtime, so only what the Electron main process requires
// belongs there. better-sqlite3 also has to stay so that `postinstall`
// (electron-builder install-app-deps) rebuilds it for Electron's ABI: the
// Nitro sidecar runs under Electron (ELECTRON_RUN_AS_NODE) and loads it too.
// Keep in sync with keepDeps in fix-deps.mjs.
const ELECTRON_MAIN_DEPENDENCIES = [
  'better-sqlite3',
  'electron-log',
  'electron-updater',
  'knex',
];

const rootPackage = JSON.parse(
  readFileSync(join(ROOT, 'package.json'), 'utf8')
);
const unexpectedDependencies = Object.keys(
  rootPackage.dependencies ?? {}
).filter(name => !ELECTRON_MAIN_DEPENDENCIES.includes(name));
if (unexpectedDependencies.length > 0) {
  throw new Error(
    `package.json dependencies are packed into the desktop app.asar, but the ` +
      `Electron main process does not need: ${unexpectedDependencies.join(', ')}. ` +
      `Move them to devDependencies (and add them to npxDependencies if the ` +
      `npx package must install them).`
  );
}

// ─── Step 1: Generate Nuxt SPA and Nitro server ───────────────────────────
log('Step 1/3: Building Nuxt static SPA and Nitro server...');
run('bun run nuxt:build-web');

// ─── Step 2: Copy server to out/runtime ──────────────────────────────────
log('Step 2/3: Staging Nuxt output into electron runtime...');

if (existsSync(ELECTRON_RUNTIME_DIR)) {
  rmSync(ELECTRON_RUNTIME_DIR, { recursive: true });
}
mkdirSync(ELECTRON_RUNTIME_DIR, { recursive: true });

// Custom copy function that naturally dereferences/flattens all symlinks (crucial for pnpm virtual stores and macOS codesign)
function copyResolvedDirectory(source, target) {
  mkdirSync(target, { recursive: true });

  for (const entryName of readdirSync(source)) {
    // Skip debug folders
    if (entryName === '.nitro') continue;

    const sourcePath = join(source, entryName);
    const targetPath = join(target, entryName);
    const stats = statSync(sourcePath);

    if (stats.isDirectory()) {
      copyResolvedDirectory(sourcePath, targetPath);
      continue;
    }

    copyFileSync(sourcePath, targetPath);
  }
}

// Copy the full `.output` (server/ and public/) into out/runtime/
// We MUST use copyResolvedDirectory, otherwise macOS codesign fails due to pnpm virtual stores
copyResolvedDirectory(join(ROOT, '.output'), ELECTRON_RUNTIME_DIR);

log(`  Runtime server scripts ready at ${ELECTRON_RUNTIME_DIR}/`);

// ─── Step 2b: Native libsql bindings for every packaged arch ─────────────
// AI chat memory uses libsql, which loads its native binary with a computed
// `require(`@libsql/${target}`)`. The Nitro tracer cannot follow that, and
// the build machine only has its own arch installed, while one runtime
// folder is packaged for several archs (macOS arm64 and x64). Fetch each
// target's package from npm and place it next to libsql.
const LIBSQL_TARGETS = {
  darwin: ['darwin-arm64', 'darwin-x64'],
  linux: ['linux-x64-gnu'],
  win32: ['win32-x64-msvc'],
};

function stageLibsqlBindings() {
  const serverModules = join(ELECTRON_RUNTIME_DIR, 'server', 'node_modules');
  const libsqlPackage = join(serverModules, 'libsql', 'package.json');
  if (!existsSync(libsqlPackage)) {
    throw new Error('libsql is missing from the Nitro output');
  }
  const { version } = JSON.parse(readFileSync(libsqlPackage, 'utf8'));
  const targets = LIBSQL_TARGETS[process.platform] ?? [];
  const packDir = mkdtempSync(join(tmpdir(), 'orcaq-libsql-'));

  for (const target of targets) {
    const name = `@libsql/${target}`;
    const destination = join(serverModules, '@libsql', target);
    rmSync(destination, { recursive: true, force: true });
    mkdirSync(destination, { recursive: true });
    const tarball = execSync(
      `npm pack ${name}@${version} --pack-destination "${packDir}" --silent`,
      { cwd: packDir, encoding: 'utf8' }
    )
      .trim()
      .split('\n')
      .pop();
    run(
      `tar -xzf "${join(packDir, tarball)}" -C "${destination}" --strip-components=1`
    );
    log(`  Staged ${name}@${version}`);
  }

  rmSync(packDir, { recursive: true, force: true });
}

stageLibsqlBindings();

// ─── Step 2c: One zod in the runtime ─────────────────────────────────────
// The server builds its MCP tool schemas with the top-level `zod`, and the
// MCP SDK turns them into JSON Schema with the `zod` it resolves. When the
// Nitro trace keeps two zod 4 versions (one hoisted, one nested under the
// SDK), `tools/list` fails ("Cannot read properties of undefined (reading
// 'push')") and agent CLIs see no OrcaQ tools. Keep one zod 4 for the whole
// dependency tree (package.json `zod`), and fail the build otherwise.
function assertSingleZod4() {
  const serverModules = join(ELECTRON_RUNTIME_DIR, 'server', 'node_modules');
  const versions = new Map();

  function walk(dir) {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir)) {
      const entryPath = join(dir, entry);
      if (entry.startsWith('@')) {
        walk(entryPath);
        continue;
      }
      if (entry === 'zod') {
        const { version } = JSON.parse(
          readFileSync(join(entryPath, 'package.json'), 'utf8')
        );
        if (version.startsWith('4.')) versions.set(entryPath, version);
      }
      walk(join(entryPath, 'node_modules'));
    }
  }

  walk(serverModules);
  const distinct = new Set(versions.values());
  if (distinct.size > 1) {
    const list = [...versions]
      .map(([dir, version]) => `${version} at ${dir}`)
      .join('\n  ');
    throw new Error(
      `The runtime holds several zod 4 versions, which breaks MCP tools/list:\n  ${list}\n` +
        `Bump package.json "zod" so every package resolves the same version.`
    );
  }
}

assertSingleZod4();

// ─── Step 3: Compile Electron TypeScript ─────────────────────────────────
log('Step 3/3: Compiling Electron TypeScript...');
run(`npx tsc -p electron/tsconfig.json`);

const splashSrc = join(ROOT, 'electron', 'splash.html');
const splashDestDir = join(ROOT, 'out', 'electron');
const splashDest = join(splashDestDir, 'splash.html');
if (existsSync(splashSrc)) {
  mkdirSync(splashDestDir, { recursive: true });
  copyFileSync(splashSrc, splashDest);
  log(`  Copied splash screen to ${splashDest}`);
}

log('\n✅ Electron pre-build complete! Ready for electron-builder.\n');
