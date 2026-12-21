import fs from 'node:fs';

const pkgPath = new URL('../package.json', import.meta.url);
const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));

// Packages the Electron main process requires at runtime. electron-builder packs
// every `dependencies` entry into app.asar, so everything else belongs in
// devDependencies (Nitro bundles what the server needs into out/runtime).
// Keep in sync with ELECTRON_MAIN_DEPENDENCIES in electron-before-build.mjs.
const keepDeps = ['better-sqlite3', 'electron-log', 'electron-updater', 'knex'];
const newDependencies = {};
const newDevDependencies = { ...pkg.devDependencies };

for (const [name, version] of Object.entries(pkg.dependencies || {})) {
  if (keepDeps.includes(name)) {
    newDependencies[name] = version;
  } else {
    newDevDependencies[name] = version;
  }
}

// Sort alphabetically
const sortObj = (obj) => Object.fromEntries(Object.entries(obj).sort((a, b) => a[0].localeCompare(b[0])));

pkg.dependencies = sortObj(newDependencies);
pkg.devDependencies = sortObj(newDevDependencies);

fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n');
console.log('Successfully moved dependencies to devDependencies!');
