import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function getGitCommitHash() {
    try {
        return execSync('git rev-parse --short HEAD').toString().trim();
    } catch {
        return process.env.GIT_COMMIT || 'dev-unknown';
    }
}

const rootPkgPath = path.resolve(__dirname, '../package.json');
const rootPkg = JSON.parse(fs.readFileSync(rootPkgPath, 'utf8'));

// "environment" is intentionally omitted here: it depends on which cluster the
// image is deployed to, not on when it was built, so the backend resolves it at
// request time from process.env instead (see backend/src/index.ts's /config route).
const config = {
    name: rootPkg.name || 'recipe-hub',
    version: rootPkg.version || '1.0.0',
    buildTimestamp: new Date().toISOString(),
    commitHash: getGitCommitHash()
};

// Only the backend serves /config; the frontend fetches it from the backend at runtime.
const targets = [
    path.resolve(__dirname, '../backend/dist/config.json')
];

for (const target of targets) {
    const dir = path.dirname(target);
    if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(target, JSON.stringify(config, null, 2), 'utf8');
}

console.log('✅ Generated config.json:', config);
