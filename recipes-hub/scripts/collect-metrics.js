// Collect experiment metrics from GitHub Actions and pull requests into CSV files for the thesis
// (Chapter 4). Uses the GitHub CLI (`gh api`), so it works locally (gh auth login) and in Actions.
//
// Usage (from recipes-hub):
//   node scripts/collect-metrics.js --since 2026-12-13 [--until 2026-12-31] [--out ../docs/experiments/data]
//                                   [--repo owner/name]
//
// Outputs (in --out):
//   autopatch-runs.csv     one row per Autopatching run (job results and durations)
//   self-heal-attempts.csv one row per self-healing attempt (model, tokens, cost, outcome)
//   patch-branches.csv     one row per patch branch: runs, attempts, LLM cost, time to green, PR
//   pull-requests.csv      remediation PRs by method: M1 Dependabot, M2 Snyk, M3 Autopatching
//   summary.md             aggregate table
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// ---------- pure helpers (unit tested) ----------

export function seconds(start, end) {
    if (!start || !end) return '';
    const value = (Date.parse(end) - Date.parse(start)) / 1000;
    return Number.isFinite(value) && value >= 0 ? Math.round(value) : '';
}

export function median(values) {
    const sorted = values.filter(v => typeof v === 'number' && Number.isFinite(v)).sort((a, b) => a - b);
    if (sorted.length === 0) return '';
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function toCsv(rows, columns) {
    const escape = value => {
        const text = value === null || value === undefined ? '' : String(value);
        return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    };
    return [columns.join(','), ...rows.map(row => columns.map(column => escape(row[column])).join(','))].join('\n') + '\n';
}

/** Self-heal metrics are printed as `##[notice]{json}`; one attempt can be logged twice: keep the last, but a pushed fix followed by an error stays pushed-fix (with the error noted). */
export function parseSelfHealRecords(logText) {
    const byKey = new Map();
    for (const line of String(logText || '').split('\n')) {
        const index = line.indexOf('##[notice]{');
        if (index === -1) continue;
        try {
            const record = JSON.parse(line.slice(index + '##[notice]'.length));
            if (record && typeof record.attempt === 'number' && record.branch) {
                const key = `${record.branch}|${record.attempt}|${record.timestamp}`;
                const previous = byKey.get(key);
                // A fix that was already pushed stays a pushed fix even if a later step failed.
                if (previous?.outcome === 'pushed-fix' && record.outcome === 'error') {
                    byKey.set(key, { ...previous, error: record.error || 'error after push' });
                } else {
                    byKey.set(key, record);
                }
            }
        } catch {
            // not a metrics line
        }
    }
    return [...byKey.values()];
}

export function extractPatchBranch(auditLog) {
    const match = String(auditLog || '').match(/^\S*\s*BRANCH:\s*(patching\/[\w.-]+)/m);
    return match ? match[1] : '';
}

const shortName = name => String(name || '').split(' / ').pop();

/** Summarize an Autopatching run from its REST object and jobs. */
export function summarizeRun(run, jobs) {
    const find = pattern => jobs.find(job => pattern.test(shortName(job.name)));
    const ciJobs = jobs.filter(job => /^Run CI on patch commit \//.test(job.name || ''));
    const job = pattern => find(pattern) || {};
    const testBuild = job(/^Test and build$/);
    const e2e = job(/^E2E tests/);
    const trivy = job(/^Trivy security scan$/);
    const codeGreen = testBuild.conclusion === 'success' && e2e.conclusion === 'success';
    const ciGreen = ciJobs.length > 0 && ciJobs.every(j => j.conclusion === 'success' || j.conclusion === 'skipped')
        && ciJobs.some(j => j.conclusion === 'success');
    const completed = ciJobs.map(j => j.completed_at).filter(Boolean).sort();
    const minutes = jobs.reduce((total, j) => {
        const s = seconds(j.started_at, j.completed_at);
        return total + (typeof s === 'number' ? Math.ceil(s / 60) : 0);
    }, 0);
    return {
        run_id: run.id,
        url: run.html_url,
        event: run.event,
        conclusion: run.conclusion,
        created_at: run.created_at,
        updated_at: run.updated_at,
        duration_s: seconds(run.run_started_at || run.created_at, run.updated_at),
        scan_result: job(/^Scan for npm/).conclusion || 'skipped',
        scan_s: seconds(job(/^Scan for npm/).started_at, job(/^Scan for npm/).completed_at),
        patch_result: job(/^Apply fixes/).conclusion || '',
        patch_s: seconds(job(/^Apply fixes/).started_at, job(/^Apply fixes/).completed_at),
        test_build_result: testBuild.conclusion || '',
        test_build_s: seconds(testBuild.started_at, testBuild.completed_at),
        e2e_result: e2e.conclusion || '',
        e2e_s: seconds(e2e.started_at, e2e.completed_at),
        trivy_result: trivy.conclusion || '',
        code_jobs_green: codeGreen,
        ci_green: ciGreen,
        ci_completed_at: completed.length ? completed[completed.length - 1] : '',
        self_heal_result: (find(/^Self-healing AI remediation$/) || find(/^Self-healing remediation$/) || {}).conclusion || 'skipped',
        deploy_staging_result: job(/^Deploy patch to staging$/).conclusion || '',
        deploy_production_result: job(/^Deploy patch to production$/).conclusion || '',
        runner_minutes: minutes
    };
}

export function methodOfPullRequest(pr) {
    const author = pr.user?.login || '';
    const head = pr.head?.ref || '';
    if (author === 'dependabot[bot]' || head.startsWith('dependabot/')) return 'M1-dependabot';
    if (/snyk/i.test(author) || head.startsWith('snyk-')) return 'M2-snyk';
    if (head.startsWith('patching/')) return head.startsWith('patching/scenario-') ? 'M3-scenario' : 'M3-autopatch';
    return '';
}

export function summarizePullRequest(pr) {
    return {
        method: methodOfPullRequest(pr),
        number: pr.number,
        url: pr.html_url,
        head: pr.head?.ref,
        author: pr.user?.login,
        draft: Boolean(pr.draft),
        created_at: pr.created_at,
        merged_at: pr.merged_at || '',
        closed_at: pr.closed_at || '',
        time_to_merge_s: seconds(pr.created_at, pr.merged_at),
        labels: (pr.labels || []).map(label => label.name).join(';')
    };
}

/** Aggregate runs, self-heal attempts and PRs per patch branch. */
export function aggregateBranches(runs, attempts, prs) {
    const branches = new Map();
    const get = name => {
        if (!branches.has(name)) branches.set(name, { branch: name, runs: [], attempts: [], pr: null });
        return branches.get(name);
    };
    runs.filter(run => run.patch_branch).forEach(run => get(run.patch_branch).runs.push(run));
    attempts.forEach(attempt => get(attempt.branch).attempts.push(attempt));
    prs.filter(pr => pr.head && branches.has(pr.head)).forEach(pr => { get(pr.head).pr = pr; });

    return [...branches.values()].map(entry => {
        const sorted = entry.runs.sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
        const first = sorted[0] || {};
        const firstCodeGreen = sorted.find(run => run.code_jobs_green);
        const firstCiGreen = sorted.find(run => run.ci_green);
        const realAttempts = entry.attempts.filter(a => a.provider !== 'mock' && a.outcome !== 'dry-run');
        const cost = entry.attempts.reduce((total, a) => total + (typeof a.costUsd === 'number' ? a.costUsd : 0), 0);
        const labels = entry.pr?.labels || '';
        return {
            branch: entry.branch,
            method: entry.branch.startsWith('patching/scenario-') ? 'M3-scenario' : 'M3-autopatch',
            first_run_at: first.created_at || '',
            runs: sorted.length,
            self_heal_attempts: Math.max(0, ...entry.attempts.map(a => a.attempt)),
            llm_calls: realAttempts.length,
            llm_cost_usd: Number(cost.toFixed(6)),
            runner_minutes: sorted.reduce((total, run) => total + (run.runner_minutes || 0), 0),
            code_green: Boolean(firstCodeGreen),
            time_to_code_green_s: firstCodeGreen ? seconds(first.created_at, firstCodeGreen.ci_completed_at) : '',
            ci_green: Boolean(firstCiGreen),
            time_to_ci_green_s: firstCiGreen ? seconds(first.created_at, firstCiGreen.ci_completed_at) : '',
            escalated: /needs-manual-review/.test(labels),
            pr_number: entry.pr?.number || '',
            pr_merged_at: entry.pr?.merged_at || '',
            labels
        };
    });
}

export function buildSummary(runs, attempts, branches, prs, since, until) {
    const real = attempts.filter(a => a.provider !== 'mock');
    const byMethod = new Map();
    prs.forEach(pr => {
        if (!byMethod.has(pr.method)) byMethod.set(pr.method, []);
        byMethod.get(pr.method).push(pr);
    });
    const lines = [
        `# Metrics summary (${since} → ${until || 'now'})`,
        '',
        `Generated ${new Date().toISOString()} by \`recipes-hub/scripts/collect-metrics.js\`.`,
        '',
        '| Metric | Value |',
        '|---|---|',
        `| Autopatching runs | ${runs.length} |`,
        `| Runs with CI fully green | ${runs.filter(r => r.ci_green).length} |`,
        `| Median run duration (s) | ${median(runs.map(r => r.duration_s))} |`,
        `| Patch branches | ${branches.length} |`,
        `| Branches reaching green code jobs | ${branches.filter(b => b.code_green).length} |`,
        `| Median time to green code jobs (s) | ${median(branches.map(b => b.time_to_code_green_s))} |`,
        `| Branches escalated (needs-manual-review) | ${branches.filter(b => b.escalated).length} |`,
        `| Self-heal attempts (all / with model) | ${attempts.length} / ${real.length} |`,
        `| Self-heal outcomes | ${[...new Set(attempts.map(a => a.outcome))].map(o => `${o}: ${attempts.filter(a => a.outcome === o).length}`).join(', ')} |`,
        `| LLM tokens in / out | ${real.reduce((t, a) => t + (a.inputTokens || 0), 0)} / ${real.reduce((t, a) => t + (a.outputTokens || 0), 0)} |`,
        `| LLM cost (USD) | ${real.reduce((t, a) => t + (a.costUsd || 0), 0).toFixed(6)} |`,
        `| Runner minutes (sum of job durations, rounded up per job) | ${runs.reduce((t, r) => t + r.runner_minutes, 0)} |`,
        '',
        '## Remediation pull requests by method',
        '',
        '| Method | PRs | Merged | Median time to merge (s) |',
        '|---|---|---|---|',
        ...[...byMethod.entries()].sort().map(([method, list]) =>
            `| ${method} | ${list.length} | ${list.filter(p => p.merged_at).length} | ${median(list.map(p => p.time_to_merge_s))} |`)
    ];
    return lines.join('\n') + '\n';
}

// ---------- GitHub access ----------

function gh(args) {
    return execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
}

function ghJsonLines(endpoint, jq) {
    const out = gh(['api', '--paginate', endpoint, '--jq', jq]);
    return out.split('\n').filter(Boolean).map(line => JSON.parse(line));
}

function jobLog(repo, jobId) {
    try {
        return gh(['api', `repos/${repo}/actions/jobs/${jobId}/logs`]);
    } catch {
        return '';
    }
}

export function repoFromRemoteUrl(url) {
    const match = String(url || '').trim().match(/github\.com[:/]([^/\s]+)\/([^/\s]+?)(?:\.git)?$/);
    return match ? `${match[1]}/${match[2]}` : '';
}

function repoFromGitRemote() {
    try {
        return repoFromRemoteUrl(execFileSync('git', ['remote', 'get-url', 'origin'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
    } catch {
        return '';
    }
}

function parseArgs(argv) {
    const args = { since: '', until: '', out: '../docs/experiments/data', repo: '' };
    for (let i = 0; i < argv.length; i++) {
        const key = argv[i].replace(/^--/, '');
        if (key in args) args[key] = argv[++i];
    }
    if (!args.since) throw new Error('--since YYYY-MM-DD is required');
    if (!args.repo) args.repo = repoFromGitRemote() || gh(['repo', 'view', '--json', 'nameWithOwner', '--jq', '.nameWithOwner']).trim();
    return args;
}

function main() {
    const args = parseArgs(process.argv.slice(2));
    const inRange = date => date >= args.since && (!args.until || date.slice(0, 10) <= args.until);
    const created = args.until ? `${args.since}..${args.until}` : `>=${args.since}`;

    console.log(`Collecting Autopatching runs for ${args.repo} (${created})...`);
    const runObjects = ghJsonLines(
        `repos/${args.repo}/actions/workflows/autopatch.yml/runs?per_page=100&created=${encodeURIComponent(created)}`,
        '.workflow_runs[]'
    ).filter(run => run.status === 'completed');

    const runs = [];
    const attempts = [];
    for (const run of runObjects) {
        const jobs = ghJsonLines(`repos/${args.repo}/actions/runs/${run.id}/jobs?per_page=100`, '.jobs[]');
        const row = summarizeRun(run, jobs);
        const audit = jobs.find(job => /audit/i.test(job.name || ''));
        row.patch_branch = audit ? extractPatchBranch(jobLog(args.repo, audit.id)) : '';
        const selfHeal = jobs.find(job => /Self-healing AI remediation$/.test(job.name || '') && job.conclusion !== 'skipped');
        if (selfHeal) {
            parseSelfHealRecords(jobLog(args.repo, selfHeal.id)).forEach(record => attempts.push({ ...record, run_id: run.id }));
        }
        runs.push(row);
        process.stdout.write('.');
    }
    process.stdout.write('\n');

    const prs = ghJsonLines(`repos/${args.repo}/pulls?state=all&per_page=100&sort=created&direction=desc`, '.[]')
        .filter(pr => inRange(pr.created_at))
        .map(summarizePullRequest)
        .filter(pr => pr.method);
    const branches = aggregateBranches(runs, attempts, prs);

    fs.mkdirSync(args.out, { recursive: true });
    const write = (name, content) => {
        fs.writeFileSync(path.join(args.out, name), content);
        console.log(`wrote ${path.join(args.out, name)}`);
    };
    write('autopatch-runs.csv', toCsv(runs, ['run_id', 'url', 'event', 'conclusion', 'patch_branch', 'created_at', 'updated_at', 'duration_s',
        'scan_result', 'scan_s', 'patch_result', 'patch_s', 'test_build_result', 'test_build_s', 'e2e_result', 'e2e_s', 'trivy_result',
        'code_jobs_green', 'ci_green', 'ci_completed_at', 'self_heal_result', 'deploy_staging_result', 'deploy_production_result', 'runner_minutes']));
    write('self-heal-attempts.csv', toCsv(attempts.map(a => ({ ...a, error: a.error || '' })), ['run_id', 'branch', 'attempt', 'maxRetries',
        'provider', 'model', 'promptChars', 'inputTokens', 'outputTokens', 'costUsd', 'editsApplied', 'editsRejected', 'durationMs', 'outcome',
        'timestamp', 'error']));
    write('patch-branches.csv', toCsv(branches, ['branch', 'method', 'first_run_at', 'runs', 'self_heal_attempts', 'llm_calls', 'llm_cost_usd',
        'runner_minutes', 'code_green', 'time_to_code_green_s', 'ci_green', 'time_to_ci_green_s', 'escalated', 'pr_number', 'pr_merged_at', 'labels']));
    write('pull-requests.csv', toCsv(prs, ['method', 'number', 'url', 'head', 'author', 'draft', 'created_at', 'merged_at', 'closed_at',
        'time_to_merge_s', 'labels']));
    write('summary.md', buildSummary(runs, attempts, branches, prs, args.since, args.until));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    main();
}
