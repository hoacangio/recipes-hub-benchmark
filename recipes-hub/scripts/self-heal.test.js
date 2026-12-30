import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {
    selectModel,
    estimateCost,
    parseEdits,
    applyEdits,
    resolveInsideRoot,
    extractRelevantFiles,
    classifyFailure,
    isProtectedPath,
    summarizeLog,
    readCiLogDir,
    normalizeEditPath
} from './self-heal.js';

function tempRoot() {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'self-heal-'));
    fs.mkdirSync(path.join(root, 'frontend/src'), { recursive: true });
    fs.writeFileSync(path.join(root, 'frontend/src/App.tsx'), 'const a = 1;\nconst b = 2;\n');
    return root;
}

test('selectModel uses the cheap model first and escalates on the last attempt', () => {
    const models = { primary: 'claude-haiku-5-5', escalation: 'claude-sonnet-5-5' };
    assert.equal(selectModel('claude', 1, 3, models), 'claude-haiku-5-5');
    assert.equal(selectModel('claude', 2, 3, models), 'claude-haiku-5-5');
    assert.equal(selectModel('claude', 3, 3, models), 'claude-sonnet-5-5');
    assert.equal(selectModel('gemini', 3, 3, { gemini: 'gemini-2.5-flash' }), 'gemini-2.5-flash');
});

test('estimateCost applies list prices and the Haiku long-context tier', () => {
    assert.equal(estimateCost('claude-haiku-5-5', 20000, 5000, {}), 0.0045);
    assert.equal(estimateCost('claude-sonnet-5-5', 20000, 5000, {}), 0.09);
    assert.equal(estimateCost('claude-haiku-5-5', 200000, 1000, {}), 0.1025);
    assert.equal(estimateCost('unknown-model', 1000, 1000, {}), null);
    assert.equal(estimateCost('gemini-2.5-flash', 1e6, 0, { LLM_PRICE_INPUT: '0.3', LLM_PRICE_OUTPUT: '2.5' }), 0.3);
});

test('parseEdits tolerates code fences and surrounding prose', () => {
    const raw = 'Here is the fix:\n```json\n[{"filePath":"a.ts","oldText":"x","newText":"y"}]\n```';
    assert.deepEqual(parseEdits(raw), [{ filePath: 'a.ts', oldText: 'x', newText: 'y' }]);
    assert.deepEqual(parseEdits('no json here'), []);
    assert.deepEqual(parseEdits('[]'), []);
});

test('resolveInsideRoot blocks path traversal and protected folders', () => {
    const root = tempRoot();
    assert.ok(resolveInsideRoot('frontend/src/App.tsx', root));
    assert.equal(resolveInsideRoot('../.github/workflows/ci.yml', root), null);
    assert.equal(resolveInsideRoot('/etc/passwd', root), null);
    assert.equal(resolveInsideRoot('node_modules/x/index.js', root), null);
    assert.equal(resolveInsideRoot('', root), null);
});

test('applyEdits applies unique replacements and rejects unsafe edits', () => {
    const root = tempRoot();
    const { applied, rejected } = applyEdits([
        { filePath: 'frontend/src/App.tsx', oldText: 'const b = 2;', newText: 'const b = 3;' },
        { filePath: 'frontend/src/App.tsx', oldText: 'const', newText: 'let' },
        { filePath: '../outside.txt', content: 'nope' },
        { filePath: 'frontend/src/App.tsx', content: 'overwrite' },
        { filePath: 'frontend/src/New.ts', content: 'export const n = 1;\n' }
    ], root);
    assert.deepEqual(applied, ['frontend/src/App.tsx', 'frontend/src/New.ts']);
    assert.equal(rejected.length, 3);
    assert.equal(fs.readFileSync(path.join(root, 'frontend/src/App.tsx'), 'utf8'), 'const a = 1;\nconst b = 3;\n');
});

test('extractRelevantFiles picks existing app files mentioned in logs', () => {
    const root = tempRoot();
    const logs = 'FAIL frontend/src/App.tsx:12:3\nError in frontend/src/Missing.tsx\n at /usr/lib/node.js';
    assert.deepEqual(extractRelevantFiles(logs, root), ['frontend/src/App.tsx']);
});

test('classifyFailure only remediates code-related CI failures', () => {
    assert.equal(classifyFailure(['Run CI on patch commit / Test and build']).remediable, true);
    assert.equal(classifyFailure(['Run CI on patch commit / E2E tests (Docker)']).remediable, true);
    assert.equal(classifyFailure(['Run CI on patch commit / Trivy security scan']).remediable, false);
    assert.equal(classifyFailure(['Trivy security scan', 'Terraform plan']).remediable, false);
    assert.equal(classifyFailure(['Trivy security scan', 'Test and build']).remediable, true);
    assert.equal(classifyFailure([]).remediable, true);
});

test('isProtectedPath blocks lockfiles and tests', () => {
    assert.equal(isProtectedPath('pnpm-lock.yaml'), true);
    assert.equal(isProtectedPath('backend/src/schema/schema.test.ts'), true);
    assert.equal(isProtectedPath('frontend/src/App.spec.tsx'), true);
    assert.equal(isProtectedPath('e2e/tests/login.ts'), true);
    assert.equal(isProtectedPath('backend/src/__tests__/helper.ts'), true);
    assert.equal(isProtectedPath('backend/src/schema/index.ts'), false);
    assert.equal(isProtectedPath('backend/package.json'), false);
});

test('applyEdits rejects edits to protected paths', () => {
    const root = tempRoot();
    fs.writeFileSync(path.join(root, 'frontend/src/App.test.tsx'), 'expect(1).toBe(2);\n');
    const { applied, rejected } = applyEdits([
        { filePath: 'frontend/src/App.test.tsx', oldText: 'toBe(2)', newText: 'toBe(1)' }
    ], root);
    assert.deepEqual(applied, []);
    assert.equal(rejected[0].reason, 'protected path (lockfile or test)');
});

test('extractRelevantFiles maps package-relative tsc paths to workspace paths', () => {
    const root = tempRoot();
    fs.mkdirSync(path.join(root, 'backend/src/schema'), { recursive: true });
    fs.writeFileSync(path.join(root, 'backend/src/schema/index.ts'), 'export {};\n');
    const logs = '2026-12-13T05:00:00Z backend build: src/schema/index.ts(160,39): error TS2345: Argument of type number';
    assert.deepEqual(extractRelevantFiles(logs, root), ['backend/src/schema/index.ts']);
});

test('summarizeLog keeps error lines even when they are far from the tail', () => {
    const noise = Array.from({ length: 400 }, (_, i) => `2026-12-13T05:10:00.000Z post-job cleanup line ${i}`).join('\n');
    const log = '2026-12-13T05:09:00.000Z \u001b[31m##[error]backend build: src/schema/index.ts(160,41): error TS2345: Argument of type number\u001b[0m\n' + noise;
    const summary = summarizeLog(log, 4000);
    assert.match(summary, /backend build: src\/schema\/index.ts\(160,41\): error TS2345/);
    assert.doesNotMatch(summary, /\u001b\[/);
    assert.ok(summary.length <= 4000);
});

test('readCiLogDir summarizes saved CI logs', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ci-logs-'));
    fs.writeFileSync(path.join(dir, 'test-and-build.log'), 'backend build: src/schema/index.ts(160,41): error TS2345: bad\n');
    fs.writeFileSync(path.join(dir, 'ignore.txt'), 'x');
    const out = readCiLogDir(dir);
    assert.match(out, /### test-and-build.log/);
    assert.match(out, /error TS2345/);
    assert.equal(readCiLogDir(path.join(dir, 'missing')), '');
});

test('normalizeEditPath maps repo-root and absolute paths into recipes-hub', () => {
    assert.equal(normalizeEditPath('recipes-hub/backend/src/schema/index.ts'), 'backend/src/schema/index.ts');
    assert.equal(normalizeEditPath('/home/runner/work/repo/repo/recipes-hub/frontend/src/App.tsx'), 'frontend/src/App.tsx');
    assert.equal(normalizeEditPath('./backend/src/index.ts'), 'backend/src/index.ts');
    assert.equal(normalizeEditPath('backend/src/index.ts'), 'backend/src/index.ts');
});

test('applyEdits accepts repo-root paths from the model', () => {
    const root = tempRoot();
    const { applied } = applyEdits([
        { filePath: 'recipes-hub/frontend/src/App.tsx', oldText: 'const b = 2;', newText: 'const b = 4;' }
    ], root);
    assert.deepEqual(applied, ['frontend/src/App.tsx']);
});
