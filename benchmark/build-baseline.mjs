// Apply benchmark/cases.json to recipes-hub (run from the repository root, before pnpm install).
import fs from 'node:fs';
import path from 'node:path';

const cases = JSON.parse(fs.readFileSync('benchmark/cases.json', 'utf8'));
const root = 'recipes-hub';

if (cases.removeRootOverrides) {
    const manifestPath = path.join(root, 'package.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    if (manifest.pnpm?.overrides) {
        console.log(`Removing root pnpm.overrides: ${JSON.stringify(manifest.pnpm.overrides)}`);
        delete manifest.pnpm.overrides;
        if (Object.keys(manifest.pnpm).length === 0) delete manifest.pnpm;
        fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 4) + '\n');
    }
}

for (const c of cases.cases) {
    const manifestPath = path.join(root, c.workspace, 'package.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const section = manifest.devDependencies?.[c.package] !== undefined ? 'devDependencies' : 'dependencies';
    const before = manifest[section]?.[c.package] ?? '(absent)';
    manifest[section] = { ...(manifest[section] ?? {}), [c.package]: c.version };
    manifest[section] = Object.fromEntries(Object.entries(manifest[section]).sort(([a], [b]) => a.localeCompare(b)));
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 4) + '\n');
    console.log(`${c.id} ${c.workspace}: ${c.package} ${before} -> ${c.version}`);
}
