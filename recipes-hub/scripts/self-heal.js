import fs from 'fs';
import path from 'path';
import { execFileSync, execSync } from 'child_process';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Root of the application workspace (recipes-hub). LLM edits are confined to this directory.
// SELF_HEAL_APP_ROOT lets the workflow run the master copy of this script against a patch branch checkout.
const APP_ROOT = process.env.SELF_HEAL_APP_ROOT ? path.resolve(process.env.SELF_HEAL_APP_ROOT) : path.resolve(__dirname, '..');

const MAX_RETRIES = parseInt(process.env.MAX_RETRIES || '3', 10);
const LLM_PROVIDER = (process.env.LLM_PROVIDER || 'claude').toLowerCase();

// Claude (default provider): cheap model first, stronger model on the last attempt.
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY || '';
const CLAUDE_MODEL = process.env.CLAUDE_MODEL || 'claude-haiku-5-5';
const CLAUDE_ESCALATION_MODEL = process.env.CLAUDE_ESCALATION_MODEL || 'claude-sonnet-5-5';
const CLAUDE_MAX_TOKENS = parseInt(process.env.CLAUDE_MAX_TOKENS || '8192', 10);

// Gemini is kept as a comparison baseline for the thesis benchmark.
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

const SLACK_WEBHOOK_URL = process.env.SLACK_WEBHOOK_URL || '';
const FAILED_RUN_ID = process.env.FAILED_RUN_ID || '';
const SKIP_DEPLOY = String(process.env.SKIP_DEPLOY || 'false').toLowerCase() === 'true';
const LLM_PROVIDER_INPUT = process.env.LLM_PROVIDER_INPUT || '';
const METRICS_FILE = path.join(APP_ROOT, '.self-heal-metrics.jsonl');

// Prompt budget: keep requests well below 100K tokens (Haiku long-context pricing threshold).
const MAX_LOG_CHARS = 12000;
const MAX_JOB_LOG_CHARS = 5000;
const MAX_FILE_CHARS = 12000;
const MAX_CONTEXT_FILES = 6;
const MAX_PROMPT_CHARS = 200000; // ~50K tokens

// USD per 1M tokens. Source: https://platform.claude.com/docs/en/about-claude/pricing (accessed 2026-12-12).
// Override with LLM_PRICE_INPUT / LLM_PRICE_OUTPUT for models not listed here.
export const PRICING = {
    'claude-haiku-5-5': { input: 0.10, output: 0.50, longContextThreshold: 100000, longInput: 0.50, longOutput: 2.50 },
    'claude-sonnet-5-5': { input: 2, output: 10 },
    'claude-opus-5-5': { input: 4, output: 20 }
};

const BRANCH_NAME = process.env.BRANCH_NAME || safeExec('git rev-parse --abbrev-ref HEAD');

function safeExec(cmd) {
    try {
        return execSync(cmd, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'] }).trim();
    } catch {
        return '';
    }
}

function runCmd(cmd, options = {}) {
    try {
        return execSync(cmd, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], ...options }).trim();
    } catch (err) {
        return (err.stdout || '') + '\n' + (err.stderr || '');
    }
}

function runRequiredCmd(cmd, options = {}) {
    // With stdio: 'inherit' execSync returns null; output goes straight to the job log.
    const out = execSync(cmd, { encoding: 'utf8', stdio: 'inherit', ...options });
    return typeof out === 'string' ? out.trim() : '';
}

function resumeAutopatch() {
    console.log(`Redispatching autopatch.yml for ${BRANCH_NAME}...`);
    const args = ['workflow', 'run', 'autopatch.yml', '--ref', 'master', '--field', `patch_branch=${BRANCH_NAME}`];
    if (SKIP_DEPLOY) args.push('--field', 'skip_deploy=true');
    if (LLM_PROVIDER_INPUT) args.push('--field', `llm_provider=${LLM_PROVIDER_INPUT}`);
    execFileSync('gh', args, { encoding: 'utf8', stdio: 'inherit' });
    console.log(`Autopatch pipeline resumed for ${BRANCH_NAME}.`);
}

function getAttemptCount() {
    const gitLog = runCmd('git log --oneline -n 30');
    const healingCommits = gitLog.split('\n').filter(line => line.includes('fix(self-healing):'));
    return healingCommits.length + 1;
}

/**
 * Collect logs of the failed jobs of a run. Uses the jobs API instead of `gh run view --log-failed`
 * because self-healing runs inside the (still in-progress) autopatch run, whose full log is not yet
 * available; logs of individual completed jobs are.
 */
function getFailedJobs() {
    if (!FAILED_RUN_ID) return [];
    const out = runCmd(
        `gh api "repos/{owner}/{repo}/actions/runs/${FAILED_RUN_ID}/jobs?per_page=100" --jq '.jobs[] | select(.conclusion == "failure") | [.id, .name] | @tsv'`
    );
    return out
        .split('\n')
        .map(line => line.trim())
        .filter(line => /^\d+\t/.test(line))
        .map(line => {
            const [id, ...name] = line.split('\t');
            return { id, name: name.join(' ') };
        });
}

/**
 * Logs of a job that has just finished may not be downloadable yet; retry for up to a minute.
 */
function fetchJobLog(jobId) {
    let out = '';
    for (let i = 0; i < 6; i++) {
        out = runCmd(`gh api "repos/{owner}/{repo}/actions/jobs/${jobId}/logs"`);
        if (out.length > 500 && !/HTTP 40\d|Not Found/i.test(out.slice(0, 300))) return out;
        console.log(`Log for job ${jobId} not available yet (${out.length} chars); retrying in 10s...`);
        execSync('sleep 10');
    }
    return out;
}

/**
 * Keep the error lines (anywhere in the log) plus the tail, without timestamps and ANSI colours.
 * Post-job steps push the actual compiler/test errors out of a plain tail.
 */
export function summarizeLog(rawLog, maxChars = MAX_JOB_LOG_CHARS) {
    const lines = String(rawLog || '')
        .split('\n')
        .map(line => line.replace(/\x1b\[[0-9;]*m/g, '').replace(/^\d{4}-\d\d-\d\dT[\d:.]+Z ?/, '').trimEnd());
    const errorLines = lines
        .filter(line => /error|fail|TS\d{4}|✗|×|expected|received|cannot find|is not assignable/i.test(line))
        .filter(line => !/^##\[group\]|continue-on-error|fail-fast|DeprecationWarning|^Received \d+ of \d+/i.test(line))
        .slice(-80);
    const tail = lines.join('\n').slice(-Math.floor(maxChars / 2));
    return `Key error lines:\n${errorLines.join('\n')}\n\nLog tail:\n${tail}`.slice(0, maxChars);
}

/** Read CI output saved as ci-logs-* artifacts (preferred: available while the run is in progress). */
export function readCiLogDir(dir = process.env.CI_LOG_DIR) {
    if (!dir || !fs.existsSync(dir)) return '';
    return fs
        .readdirSync(dir)
        .filter(name => name.endsWith('.log'))
        .sort()
        .map(name => `### ${name}\n${summarizeLog(fs.readFileSync(path.join(dir, name), 'utf8'))}`)
        .join('\n\n');
}

function getFailedLogs(failedJobs) {
    const artifactLogs = readCiLogDir();
    if (artifactLogs) {
        console.log('Using CI failure logs from ci-logs-* artifacts.');
        return artifactLogs.slice(0, MAX_LOG_CHARS);
    }
    if (failedJobs.length > 0) {
        const parts = failedJobs.map(job => `### Job: ${job.name}\n${summarizeLog(fetchJobLog(job.id))}`);
        return parts.join('\n\n').slice(0, MAX_LOG_CHARS);
    }
    // Fallback to git status & last change
    return (runCmd('git status') + '\n' + runCmd('git diff HEAD~1')).slice(-MAX_LOG_CHARS);
}

/**
 * Decide whether a CI failure can be fixed by editing application code. Security-scan or
 * Terraform-plan failures need a dependency/infrastructure change, not a code edit.
 */
export function classifyFailure(failedJobNames) {
    if (failedJobNames.length === 0) return { remediable: true, reason: 'failed jobs unknown' };
    const codeJobs = failedJobNames.filter(name => /test|build|e2e|lint|type/i.test(name));
    if (codeJobs.length > 0) return { remediable: true, reason: `code-related failures: ${codeJobs.join(', ')}` };
    return { remediable: false, reason: `only non-code jobs failed: ${failedJobNames.join(', ')}` };
}

function getGitDiff() {
    const base = safeExec('git rev-parse --verify origin/master') ? 'origin/master' : 'master';
    return runCmd(`git diff ${base}...HEAD --stat`) + '\n' + runCmd(`git diff -U3 ${base}...HEAD -- '*package.json' '*tsconfig.json'`);
}

/**
 * Pick the model for an attempt: the cheap model for early attempts,
 * the escalation model for the final attempt.
 */
export function selectModel(provider, attempt, maxRetries, models = {}) {
    if (provider === 'gemini') {
        return models.gemini || GEMINI_MODEL;
    }
    const primary = models.primary || CLAUDE_MODEL;
    const escalation = models.escalation || CLAUDE_ESCALATION_MODEL;
    return attempt >= maxRetries && escalation ? escalation : primary;
}

/** Estimate the USD cost of one call from token usage. Returns null when the price is unknown. */
export function estimateCost(model, inputTokens, outputTokens, env = process.env) {
    let price = PRICING[model];
    if (env.LLM_PRICE_INPUT && env.LLM_PRICE_OUTPUT) {
        price = { input: Number(env.LLM_PRICE_INPUT), output: Number(env.LLM_PRICE_OUTPUT) };
    }
    if (!price) return null;
    const isLong = price.longContextThreshold && inputTokens > price.longContextThreshold;
    const inRate = isLong ? price.longInput : price.input;
    const outRate = isLong ? price.longOutput : price.output;
    return Number(((inputTokens * inRate + outputTokens * outRate) / 1e6).toFixed(6));
}

/**
 * Find application source files mentioned in CI logs so the model can see the code it must change.
 * Handles workspace-relative paths (frontend/src/...) and package-relative paths printed by pnpm -r,
 * e.g. "backend build: src/schema/index.ts(160,39): error TS2345".
 */
export function extractRelevantFiles(logs, root = APP_ROOT, limit = MAX_CONTEXT_FILES) {
    const found = [];
    const add = rel => {
        rel = rel.replace(/[.:]+$/, '');
        if (found.length >= limit || found.includes(rel)) return;
        const abs = resolveInsideRoot(rel, root);
        if (abs && fs.existsSync(abs) && fs.statSync(abs).isFile()) found.push(rel);
    };
    const workspacePattern = /(?:^|[\s'"(])((?:frontend|backend|e2e|scripts)\/[\w./-]+\.(?:tsx|ts|jsx|js|mjs|cjs|json))(?![\w])/gm;
    const packagePattern = /(?:^|[\s'"(])(?:(frontend|backend)[\s\w:-]*?:\s+)?(src\/[\w./-]+\.(?:tsx|ts|jsx|js|mjs|cjs))(?![\w])/gm;
    let match;
    while ((match = workspacePattern.exec(logs)) !== null) add(match[1]);
    while ((match = packagePattern.exec(logs)) !== null) {
        const packages = match[1] ? [match[1]] : ['backend', 'frontend'];
        packages.forEach(pkg => add(`${pkg}/${match[2]}`));
    }
    return found;
}

function readContextFiles(files) {
    return files
        .map(rel => {
            const content = fs.readFileSync(path.join(APP_ROOT, rel), 'utf8').slice(0, MAX_FILE_CHARS);
            return `--- ${rel} ---\n${content}`;
        })
        .join('\n\n');
}

/** Resolve a relative path and reject anything that escapes the app root (path traversal guard). */
export function resolveInsideRoot(relPath, root = APP_ROOT) {
    if (typeof relPath !== 'string' || relPath.length === 0 || path.isAbsolute(relPath)) return null;
    const abs = path.resolve(root, relPath);
    const rootWithSep = root.endsWith(path.sep) ? root : root + path.sep;
    if (!abs.startsWith(rootWithSep)) return null;
    if (abs.split(path.sep).includes('node_modules') || abs.split(path.sep).includes('.git')) return null;
    return abs;
}

/**
 * Paths the model must never change: lockfiles (regenerated by pnpm), tests (the fix must not weaken
 * or delete tests) and end-to-end suites.
 */
export function isProtectedPath(relPath) {
    const normalized = String(relPath || '').replace(/\\/g, '/');
    const base = normalized.split('/').pop();
    if (['pnpm-lock.yaml', 'package-lock.json', 'yarn.lock'].includes(base)) return true;
    if (/\.(test|spec)\.[cm]?[jt]sx?$/.test(base)) return true;
    const segments = normalized.split('/');
    return segments.includes('e2e') || segments.includes('__tests__');
}

/** Parse the model's JSON array, tolerating code fences or leading prose. */
export function parseEdits(rawText) {
    const text = (rawText || '').replace(/```json/g, '').replace(/```/g, '').trim();
    const start = text.indexOf('[');
    const end = text.lastIndexOf(']');
    if (start === -1 || end === -1 || end < start) return [];
    const parsed = JSON.parse(text.slice(start, end + 1));
    return Array.isArray(parsed) ? parsed : [];
}

/**
 * Models often answer with repository-root paths ("recipes-hub/backend/...") or absolute runner
 * paths although the prompt asks for paths relative to recipes-hub; map them back.
 */
export function normalizeEditPath(filePath) {
    if (typeof filePath !== 'string') return filePath;
    let p = filePath.trim().replace(/\\/g, '/').replace(/^\.\//, '');
    const marker = 'recipes-hub/';
    const idx = p.lastIndexOf(marker);
    if (idx !== -1 && (idx === 0 || p[idx - 1] === '/')) p = p.slice(idx + marker.length);
    return p;
}

/**
 * Apply search/replace edits. Each edit is {filePath, oldText, newText}; a new file may be
 * created with {filePath, content}. oldText must appear exactly once in the target file.
 */
export function applyEdits(edits, root = APP_ROOT) {
    const applied = [];
    const rejected = [];
    for (const rawEdit of edits) {
        const edit = rawEdit && typeof rawEdit === 'object' ? { ...rawEdit, filePath: normalizeEditPath(rawEdit.filePath) } : rawEdit;
        const abs = resolveInsideRoot(edit?.filePath, root);
        if (!abs) {
            rejected.push({ filePath: edit?.filePath, reason: 'path outside workspace' });
            continue;
        }
        if (isProtectedPath(edit.filePath)) {
            rejected.push({ filePath: edit.filePath, reason: 'protected path (lockfile or test)' });
            continue;
        }
        if (typeof edit.content === 'string' && edit.oldText === undefined) {
            if (fs.existsSync(abs)) {
                rejected.push({ filePath: edit.filePath, reason: 'full-file rewrite of existing file not allowed' });
                continue;
            }
            fs.mkdirSync(path.dirname(abs), { recursive: true });
            fs.writeFileSync(abs, edit.content, 'utf8');
            applied.push(edit.filePath);
            continue;
        }
        if (typeof edit.oldText !== 'string' || typeof edit.newText !== 'string' || !fs.existsSync(abs)) {
            rejected.push({ filePath: edit.filePath, reason: 'invalid edit or missing file' });
            continue;
        }
        const current = fs.readFileSync(abs, 'utf8');
        const occurrences = current.split(edit.oldText).length - 1;
        if (occurrences !== 1) {
            rejected.push({ filePath: edit.filePath, reason: `oldText found ${occurrences} times` });
            continue;
        }
        fs.writeFileSync(abs, current.replace(edit.oldText, () => edit.newText), 'utf8');
        applied.push(edit.filePath);
    }
    return { applied, rejected };
}

const SYSTEM_PROMPT = `You are an automated self-healing CI agent. A dependency update in a Node.js/TypeScript monorepo (frontend: React/Vite, backend: Node.js/GraphQL) broke the CI pipeline. Make the smallest code change that makes the failing tests pass without weakening, skipping or deleting tests, and without downgrading the patched dependency.

Respond with ONLY a JSON array, no commentary. Each element edits one place in one file, with paths relative to the recipes-hub directory (for example "backend/src/index.ts", not "recipes-hub/backend/src/index.ts"):
[
  { "filePath": "frontend/src/App.tsx", "oldText": "exact existing text to replace", "newText": "replacement text" }
]
Rules:
- oldText must be copied exactly from the file and must appear exactly once in it; include enough surrounding lines to make it unique.
- To create a brand-new file, use { "filePath": "...", "content": "full file content" }.
- Never edit lockfiles, test files (*.test.*, *.spec.*, e2e/, __tests__/), workflow files or files outside the application; such edits are rejected.
- If you change a package.json, the lockfile is regenerated automatically.
- If no safe code change can fix the failure, respond with [].`;

function buildUserPrompt(failedLogs, gitDiff, contextFiles) {
    let prompt = `Target branch: ${BRANCH_NAME}

Failed CI log excerpt:
\`\`\`
${failedLogs}
\`\`\`

Dependency changes (git diff against master):
\`\`\`
${gitDiff}
\`\`\`
`;
    if (contextFiles) {
        prompt += `\nRelevant source files referenced in the log:\n\`\`\`\n${contextFiles}\n\`\`\`\n`;
    }
    return prompt.slice(0, MAX_PROMPT_CHARS);
}

async function callClaude(model, userPrompt) {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
            'content-type': 'application/json',
            'x-api-key': ANTHROPIC_API_KEY,
            'anthropic-version': '2023-06-01'
        },
        body: JSON.stringify({
            model,
            max_tokens: CLAUDE_MAX_TOKENS,
            system: SYSTEM_PROMPT,
            messages: [{ role: 'user', content: userPrompt }]
        })
    });
    if (!response.ok) {
        throw new Error(`Claude API returned ${response.status}: ${await response.text()}`);
    }
    const data = await response.json();
    const text = (data.content || []).filter(block => block.type === 'text').map(block => block.text).join('');
    return {
        text,
        inputTokens: data.usage?.input_tokens ?? 0,
        outputTokens: data.usage?.output_tokens ?? 0,
        stopReason: data.stop_reason
    };
}

async function callGemini(model, userPrompt) {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${GEMINI_API_KEY}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
            contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
            generationConfig: { temperature: 0.2, responseMimeType: 'application/json' }
        })
    });
    if (!response.ok) {
        throw new Error(`Gemini API returned ${response.status}: ${await response.text()}`);
    }
    const data = await response.json();
    return {
        text: data.candidates?.[0]?.content?.parts?.[0]?.text || '[]',
        inputTokens: data.usageMetadata?.promptTokenCount ?? 0,
        outputTokens: data.usageMetadata?.candidatesTokenCount ?? 0,
        stopReason: data.candidates?.[0]?.finishReason
    };
}

/** Append one attempt record for the benchmark and print it to the GitHub step summary. */
function recordMetrics(record) {
    fs.appendFileSync(METRICS_FILE, JSON.stringify(record) + '\n', 'utf8');
    console.log(`::notice title=Self-heal metrics::${JSON.stringify(record)}`);
    if (process.env.GITHUB_STEP_SUMMARY) {
        const cost = record.costUsd === null ? 'n/a' : `$${record.costUsd}`;
        fs.appendFileSync(
            process.env.GITHUB_STEP_SUMMARY,
            `### Self-healing attempt ${record.attempt}/${record.maxRetries}\n\n` +
            `| Provider | Model | Input tokens | Output tokens | Cost | Edits applied | Rejected | Duration | Outcome |\n` +
            `|---|---|---|---|---|---|---|---|---|\n` +
            `| ${record.provider} | ${record.model} | ${record.inputTokens} | ${record.outputTokens} | ${cost} | ${record.editsApplied} | ${record.editsRejected} | ${record.durationMs} ms | ${record.outcome} |\n\n`,
            'utf8'
        );
    }
}

async function sendSlackAlert(prNumber, attempt, message) {
    if (!SLACK_WEBHOOK_URL) {
        console.log('No SLACK_WEBHOOK_URL provided; skipping Slack alert.');
        return;
    }
    const payload = {
        text: `🚨 *Autopatch Self-Healing Alert*\n*Branch:* \`${BRANCH_NAME}\`\n*PR:* #${prNumber}\n*Status:* Max retries (${attempt}/${MAX_RETRIES}) reached.\n*Details:* ${message}`
    };
    try {
        await fetch(SLACK_WEBHOOK_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        console.log('Slack alert sent successfully.');
    } catch (err) {
        console.error('Failed to send Slack alert:', err.message);
    }
}

function getPRNumber() {
    try {
        const prJson = runCmd(`gh pr list --head "${BRANCH_NAME}" --json number --jq ".[0].number"`);
        return prJson ? parseInt(prJson, 10) : null;
    } catch {
        return null;
    }
}

function ensureLabels() {
    runCmd('gh label create needs-manual-review --color D93F0B --description "Automated remediation needs a human" --force');
    runCmd('gh label create self-healing-failed --color B60205 --description "Self-healing could not fix CI" --force');
}

async function flagForManualReview(prNumber, attemptsUsed, reason) {
    console.error(`❌ ${reason}`);
    if (!prNumber) {
        console.warn('No pull request found for this branch; cannot add labels or comment.');
        return;
    }
    ensureLabels();
    console.log(`Flagging PR #${prNumber} for manual review...`);
    runCmd(`gh pr edit ${prNumber} --add-label "needs-manual-review,self-healing-failed"`);
    runCmd(`gh pr comment ${prNumber} --body "⚠️ **Self-Healing Failed** after ${attemptsUsed}/${MAX_RETRIES} attempt(s): ${reason} Human developer intervention is required."`);
    await sendSlackAlert(prNumber, attemptsUsed, reason);
}

function configureBotIdentity() {
    runCmd('git config user.name "autopatch-bot"');
    runCmd('git config user.email "autopatch-bot@users.noreply.github.com"');
}

async function main() {
    const attempt = getAttemptCount();
    console.log(`=== Self-Healing Agent (Attempt ${attempt}/${MAX_RETRIES}, provider: ${LLM_PROVIDER}) ===`);

    const prNumber = getPRNumber();
    const failedJobs = getFailedJobs();
    const classification = classifyFailure(failedJobs.map(job => job.name));
    console.log(`Failed jobs: ${failedJobs.map(job => job.name).join(', ') || 'unknown'} → ${classification.reason}`);

    if (!classification.remediable) {
        console.log('CI failure is not caused by application code; self-healing does not consume an attempt.');
        if (prNumber) {
            runCmd(`gh pr comment ${prNumber} --body "ℹ️ **Self-Healing skipped**: ${classification.reason}. These failures need a dependency or infrastructure change rather than a code edit."`);
        }
        return;
    }

    if (attempt > MAX_RETRIES) {
        await flagForManualReview(prNumber, attempt - 1, `Automated remediation attempted ${MAX_RETRIES} times without resolving CI errors.`);
        process.exit(1);
    }

    const apiKey = LLM_PROVIDER === 'gemini' ? GEMINI_API_KEY : ANTHROPIC_API_KEY;
    if (LLM_PROVIDER === 'mock' || !apiKey) {
        const keyName = LLM_PROVIDER === 'gemini' ? 'GEMINI_API_KEY' : 'ANTHROPIC_API_KEY';
        console.warn(LLM_PROVIDER === 'mock'
            ? '⚠️ LLM_PROVIDER=mock: no model call. Creating dry-run remediation commit to exercise the retry loop.'
            : `⚠️ ${keyName} is not set. Creating dry-run remediation commit.`);
        configureBotIdentity();
        const diagFile = path.join(APP_ROOT, '.self-heal-log.txt');
        fs.appendFileSync(diagFile, `Self-healing attempt ${attempt}/${MAX_RETRIES} recorded at ${new Date().toISOString()}\n`, 'utf8');
        runCmd('git add .self-heal-log.txt');
        runCmd(`git commit -m "fix(self-healing): attempt ${attempt} - dry-run remediation log"`);
        runRequiredCmd(`git push origin "${BRANCH_NAME}"`);
        recordMetrics({
            timestamp: new Date().toISOString(),
            branch: BRANCH_NAME,
            failedRunId: FAILED_RUN_ID || null,
            attempt,
            maxRetries: MAX_RETRIES,
            provider: LLM_PROVIDER === 'mock' ? 'mock' : `${LLM_PROVIDER}-no-key`,
            model: 'none',
            promptChars: 0,
            inputTokens: 0,
            outputTokens: 0,
            costUsd: 0,
            editsApplied: 0,
            editsRejected: 0,
            durationMs: 0,
            outcome: 'dry-run'
        });
        resumeAutopatch();
        console.log(`Pushed dry-run remediation commit for attempt ${attempt}.`);
        return;
    }

    const failedLogs = getFailedLogs(failedJobs);
    const gitDiff = getGitDiff();
    const contextFiles = readContextFiles(extractRelevantFiles(failedLogs));
    const userPrompt = buildUserPrompt(failedLogs, gitDiff, contextFiles);
    const model = selectModel(LLM_PROVIDER, attempt, MAX_RETRIES);

    const record = {
        timestamp: new Date().toISOString(),
        branch: BRANCH_NAME,
        failedRunId: FAILED_RUN_ID || null,
        attempt,
        maxRetries: MAX_RETRIES,
        provider: LLM_PROVIDER,
        model,
        promptChars: userPrompt.length,
        inputTokens: 0,
        outputTokens: 0,
        costUsd: null,
        editsApplied: 0,
        editsRejected: 0,
        durationMs: 0,
        outcome: 'error'
    };

    const started = Date.now();
    try {
        console.log(`Calling ${LLM_PROVIDER} (${model}) for automated fix...`);
        const result = LLM_PROVIDER === 'gemini' ? await callGemini(model, userPrompt) : await callClaude(model, userPrompt);
        record.durationMs = Date.now() - started;
        record.inputTokens = result.inputTokens;
        record.outputTokens = result.outputTokens;
        record.costUsd = estimateCost(model, result.inputTokens, result.outputTokens);
        if (result.stopReason === 'max_tokens') {
            console.warn('⚠️ Model output hit max_tokens; the edit list may be truncated.');
        }

        const edits = parseEdits(result.text);
        const { applied, rejected } = applyEdits(edits);
        record.editsApplied = applied.length;
        record.editsRejected = rejected.length;
        rejected.forEach(r => console.warn(`Rejected edit for ${r.filePath}: ${r.reason}`));

        if (applied.length === 0) {
            record.outcome = 'no-fix';
            recordMetrics(record);
            // No safe edit means retrying with the same inputs is unlikely to help: escalate now.
            await flagForManualReview(prNumber, attempt, `The model (${model}) returned no applicable code change (${rejected.length} edit(s) rejected).`);
            process.exit(1);
        }

        if (applied.some(file => file.endsWith('package.json'))) {
            console.log('package.json changed; regenerating pnpm-lock.yaml...');
            runRequiredCmd('pnpm install --no-frozen-lockfile', { cwd: APP_ROOT });
        }

        record.outcome = 'pushed-fix';
        recordMetrics(record);

        configureBotIdentity();
        runCmd('git add -A');
        runCmd(`git commit -m "fix(self-healing): attempt ${attempt} - automated AI code remediation (${model})"`);
        runRequiredCmd(`git push origin "${BRANCH_NAME}"`);
        resumeAutopatch();

        console.log(`✅ Push successful for attempt ${attempt} (${applied.length} edits). Autopatch was redispatched.`);
    } catch (err) {
        record.durationMs = record.durationMs || Date.now() - started;
        record.outcome = 'error';
        record.error = err.message.slice(0, 500);
        recordMetrics(record);
        console.error(`Error during self-healing attempt ${attempt}:`, err.message);
        process.exit(1);
    }
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
    main().catch(err => {
        console.error('Fatal self-healing script error:', err);
        process.exit(1);
    });
}
