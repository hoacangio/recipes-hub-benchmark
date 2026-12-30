import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    seconds,
    median,
    toCsv,
    parseSelfHealRecords,
    extractPatchBranch,
    summarizeRun,
    methodOfPullRequest,
    aggregateBranches,
    repoFromRemoteUrl
} from './collect-metrics.js';

test('seconds and median', () => {
    assert.equal(seconds('2026-12-13T05:00:00Z', '2026-12-13T05:01:30Z'), 90);
    assert.equal(seconds('', '2026-12-13T05:01:30Z'), '');
    assert.equal(median([3, 1, 2]), 2);
    assert.equal(median([1, 2, 3, 4, '']), 2.5);
    assert.equal(median([]), '');
});

test('toCsv escapes commas, quotes and newlines', () => {
    assert.equal(toCsv([{ a: 'x,y', b: 'say "hi"' }], ['a', 'b']), 'a,b\n"x,y","say ""hi"""\n');
});

test('parseSelfHealRecords keeps a pushed fix even when an error follows', () => {
    const log = [
        '2026-12-13T05:30:45Z ##[notice]{"timestamp":"t1","branch":"patching/x","attempt":1,"outcome":"pushed-fix","costUsd":0.00086}',
        '2026-12-13T05:30:46Z ##[notice]{"timestamp":"t1","branch":"patching/x","attempt":1,"outcome":"error","costUsd":0.00086}',
        '2026-12-13T05:30:47Z ##[notice]  2 passed (4.7s)',
        '2026-12-13T05:31:00Z ##[notice]{"timestamp":"t2","branch":"patching/x","attempt":2,"outcome":"no-fix"}'
    ].join('\n');
    const records = parseSelfHealRecords(log);
    assert.deepEqual(records.map(r => `${r.attempt}:${r.outcome}`), ['1:pushed-fix', '2:no-fix']);
    assert.equal(records[0].error, 'error after push');
});

test('extractPatchBranch reads the audit job environment', () => {
    const log = '2026-12-13T05:35:50Z   BRANCH: patching/scenario-pass-20261213050640\n';
    assert.equal(extractPatchBranch(log), 'patching/scenario-pass-20261213050640');
    assert.equal(extractPatchBranch('echo "| Patch branch | `${BRANCH:-n/a}` |"'), '');
});

const job = (name, conclusion, start, end) => ({ name, conclusion, started_at: start, completed_at: end });

test('summarizeRun derives green flags, durations and runner minutes', () => {
    const run = { id: 1, html_url: 'u', event: 'workflow_dispatch', conclusion: 'success', created_at: '2026-12-13T07:57:27Z', updated_at: '2026-12-13T08:03:46Z' };
    const jobs = [
        job('Scan for npm and Docker vulnerabilities', 'success', '2026-12-13T07:57:31Z', '2026-12-13T07:59:13Z'),
        job('Apply fixes for detected vulnerabilities', 'success', '2026-12-13T07:59:16Z', '2026-12-13T08:00:02Z'),
        job('Run CI on patch commit / Test and build', 'success', '2026-12-13T08:00:05Z', '2026-12-13T08:00:42Z'),
        job('Run CI on patch commit / E2E tests (Docker)', 'success', '2026-12-13T08:00:45Z', '2026-12-13T08:02:46Z'),
        job('Run CI on patch commit / Trivy security scan', 'success', '2026-12-13T08:00:45Z', '2026-12-13T08:01:22Z'),
        job('Self-healing remediation', 'skipped', null, null)
    ];
    const row = summarizeRun(run, jobs);
    assert.equal(row.duration_s, 379);
    assert.equal(row.code_jobs_green, true);
    assert.equal(row.ci_green, true);
    assert.equal(row.ci_completed_at, '2026-12-13T08:02:46Z');
    assert.equal(row.self_heal_result, 'skipped');
    assert.equal(row.runner_minutes, 2 + 1 + 1 + 3 + 1);
});

test('summarizeRun keeps code green separate from a red Trivy job', () => {
    const run = { id: 2, created_at: '2026-12-13T05:32:00Z', updated_at: '2026-12-13T05:36:00Z' };
    const row = summarizeRun(run, [
        job('Run CI on patch commit / Test and build', 'success', '2026-12-13T05:32:35Z', '2026-12-13T05:33:16Z'),
        job('Run CI on patch commit / E2E tests (Docker)', 'success', '2026-12-13T05:33:19Z', '2026-12-13T05:35:18Z'),
        job('Run CI on patch commit / Trivy security scan', 'failure', '2026-12-13T05:32:35Z', '2026-12-13T05:33:00Z'),
        job('Self-healing remediation / Self-healing AI remediation', 'success', '2026-12-13T05:35:21Z', '2026-12-13T05:35:46Z')
    ]);
    assert.equal(row.code_jobs_green, true);
    assert.equal(row.ci_green, false);
    assert.equal(row.self_heal_result, 'success');
});

test('methodOfPullRequest maps authors and branches to methods', () => {
    assert.equal(methodOfPullRequest({ user: { login: 'dependabot[bot]' }, head: { ref: 'dependabot/npm_and_yarn/x' } }), 'M1-dependabot');
    assert.equal(methodOfPullRequest({ user: { login: 'snyk-bot' }, head: { ref: 'snyk-fix-123' } }), 'M2-snyk');
    assert.equal(methodOfPullRequest({ user: { login: 'github-actions[bot]' }, head: { ref: 'patching/20261213075929' } }), 'M3-autopatch');
    assert.equal(methodOfPullRequest({ user: { login: 'me' }, head: { ref: 'patching/scenario-pass-1' } }), 'M3-scenario');
    assert.equal(methodOfPullRequest({ user: { login: 'me' }, head: { ref: 'feat/x' } }), '');
});

test('aggregateBranches measures time to green across self-healing runs', () => {
    const runs = [
        { patch_branch: 'patching/s', created_at: '2026-12-13T05:29:00Z', code_jobs_green: false, ci_green: false, runner_minutes: 3 },
        { patch_branch: 'patching/s', created_at: '2026-12-13T05:32:00Z', code_jobs_green: true, ci_green: false, ci_completed_at: '2026-12-13T05:35:18Z', runner_minutes: 6 }
    ];
    const attempts = [{ branch: 'patching/s', attempt: 1, provider: 'claude', outcome: 'pushed-fix', costUsd: 0.00086 }];
    const prs = [{ head: 'patching/s', number: 44, labels: '', merged_at: '' }];
    const [row] = aggregateBranches(runs, attempts, prs);
    assert.equal(row.method, 'M3-autopatch');
    assert.equal(row.runs, 2);
    assert.equal(row.self_heal_attempts, 1);
    assert.equal(row.llm_cost_usd, 0.00086);
    assert.equal(row.time_to_code_green_s, 378);
    assert.equal(row.ci_green, false);
    assert.equal(row.pr_number, 44);
});

test('repoFromRemoteUrl parses https and ssh remotes', () => {
    assert.equal(repoFromRemoteUrl('https://github.com/hoacangio/he-thong-phat-hien-vuln-tu-dong.git'), 'hoacangio/he-thong-phat-hien-vuln-tu-dong');
    assert.equal(repoFromRemoteUrl('git@github.com:hoacangio/he-thong-phat-hien-vuln-tu-dong.git\n'), 'hoacangio/he-thong-phat-hien-vuln-tu-dong');
    assert.equal(repoFromRemoteUrl('https://github.com/owner/repo'), 'owner/repo');
    assert.equal(repoFromRemoteUrl('not a url'), '');
});
