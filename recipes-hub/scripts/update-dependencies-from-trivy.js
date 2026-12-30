// Apply npm fixes for vulnerabilities reported by Trivy (filesystem scan of pnpm-lock.yaml).
//
// Strategy per vulnerable package (grouped by installed major version):
//   1. Pick the lowest major that fixes every reported CVE, preferring the installed major.
//   2. Direct dependency          -> pnpm --filter <workspace> add <pkg>@<version>
//   3. Transitive, same major      -> pnpm.overrides "<pkg>@^<major>": "^<version>"
//   4. Transitive, needs new major -> upgrade the direct dependency that pulls it in to @latest;
//                                     if the vulnerable version is still resolved, force an override.
// Major upgrades are reported (GITHUB_OUTPUT major_upgrades=true) so the PR can be labelled and the
// self-healing loop can repair breaking changes.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const EXCLUDED_PACKAGE_PREFIXES = ['vite', 'vitest', '@vitejs/', '@vitest/', 'rollup', 'rolldown', '@rollup/', '@rolldown/'];

export function parseVersion(version) {
    const match = String(version ?? '').match(/^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?/);
    if (!match) return null;
    return { major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3]), pre: match[4] ?? '' };
}

export function compareVersions(left, right) {
    const a = parseVersion(left);
    const b = parseVersion(right);
    if (!a || !b) return 0;
    for (const key of ['major', 'minor', 'patch']) {
        if (a[key] !== b[key]) return a[key] - b[key];
    }
    if (a.pre === b.pre) return 0;
    if (!a.pre) return 1;
    if (!b.pre) return -1;
    return a.pre < b.pre ? -1 : 1;
}

/** Stable versions listed in a Trivy FixedVersion field ("2.4.0, 1.20.9"); pre-releases only as fallback. */
export function fixCandidates(fixedVersion) {
    const versions = String(fixedVersion ?? '').match(/\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?/g) ?? [];
    const stable = versions.filter(version => !version.includes('-'));
    return (stable.length > 0 ? stable : versions).sort(compareVersions);
}

/**
 * Choose the target version for one installed version given the fix candidates of each CVE.
 * A CVE is considered fixed in major M if it has a candidate in M, or a candidate in an earlier
 * major (later majors are assumed to contain the fix).
 */
export function chooseTarget(installedVersion, candidatesPerCve) {
    const installed = parseVersion(installedVersion);
    const lists = candidatesPerCve.filter(list => list.length > 0);
    if (!installed || lists.length === 0) return null;
    const majors = [...new Set(lists.flat().map(v => parseVersion(v).major))]
        .filter(major => major >= installed.major)
        .sort((a, b) => a - b);
    for (const major of majors) {
        let target = null;
        let ok = true;
        for (const list of lists) {
            const sameMajor = list.filter(v => parseVersion(v).major === major && compareVersions(v, installedVersion) > 0);
            const earlierMajor = list.some(v => parseVersion(v).major < major);
            if (sameMajor.length > 0) {
                const lowest = sameMajor[0];
                if (!target || compareVersions(lowest, target) > 0) target = lowest;
            } else if (!earlierMajor) {
                ok = false;
                break;
            }
        }
        if (ok) {
            return { version: target ?? `${major}.0.0`, major: major > installed.major };
        }
    }
    return null;
}

export function isExcludedPackage(packageName) {
    return EXCLUDED_PACKAGE_PREFIXES.some(prefix => packageName === prefix || packageName.startsWith(prefix));
}

/** Read Trivy reports and return { pkg -> { installedVersion -> [candidates per CVE] } }. */
export function collectFindings(reports) {
    const findings = new Map();
    for (const report of reports) {
        if (report.ArtifactType && report.ArtifactType !== 'filesystem') continue;
        for (const result of report.Results ?? []) {
            if (result.Type !== 'pnpm' && result.Type !== 'node-pkg') continue;
            for (const vulnerability of result.Vulnerabilities ?? []) {
                const name = vulnerability.PkgName;
                const installed = vulnerability.InstalledVersion;
                const candidates = fixCandidates(vulnerability.FixedVersion);
                if (!name || !installed || candidates.length === 0 || isExcludedPackage(name)) continue;
                if (!findings.has(name)) findings.set(name, new Map());
                const byVersion = findings.get(name);
                if (!byVersion.has(installed)) byVersion.set(installed, []);
                byVersion.get(installed).push(candidates);
            }
        }
    }
    return findings;
}

/**
 * Build the fix plan. directDependencies: Map pkg -> { workspaceName, manifestPath }.
 * Returns { direct: [], overrides: {}, parentUpgrades: [] } where parentUpgrades lists
 * transitive packages that need a new major (parents are resolved later with pnpm why).
 */
export function planFixes(findings, directDependencies) {
    const plan = { direct: [], overrides: {}, majorTransitive: [], unresolved: [] };
    for (const [name, byVersion] of findings) {
        for (const [installedVersion, candidatesPerCve] of byVersion) {
            const target = chooseTarget(installedVersion, candidatesPerCve);
            if (!target) {
                plan.unresolved.push({ name, installedVersion });
                continue;
            }
            const installedMajor = parseVersion(installedVersion).major;
            const dependency = directDependencies.get(name);
            if (dependency) {
                const existing = plan.direct.find(fix => fix.name === name);
                if (!existing || compareVersions(target.version, existing.version) > 0) {
                    plan.direct = plan.direct.filter(fix => fix.name !== name);
                    plan.direct.push({ name, version: target.version, major: target.major, ...dependency });
                }
            } else if (!target.major) {
                plan.overrides[overrideSelector(name, installedVersion)] = `^${target.version}`;
            } else {
                plan.majorTransitive.push({ name, installedVersion, installedMajor, version: target.version });
            }
        }
    }
    return plan;
}

export function overrideSelector(name, installedVersion) {
    const installed = parseVersion(installedVersion);
    return installed.major === 0 ? `${name}@<${installedVersion.split('-')[0]}` : `${name}@^${installed.major}`;
}

/**
 * From `pnpm why <pkg> --json -r` output, return the direct dependencies (per workspace) whose
 * subtree contains the package at the given major, plus every resolved version of the package.
 */
export function findParents(whyOutput, packageName, major) {
    const parents = [];
    const versions = new Set();
    const projects = Array.isArray(whyOutput) ? whyOutput : [];
    const visit = (node, name) => {
        let hit = false;
        if (name === packageName && node?.version) {
            versions.add(node.version);
            if (parseVersion(node.version)?.major === major) hit = true;
        }
        for (const [childName, child] of Object.entries(node?.dependencies ?? {})) {
            if (visit(child, childName)) hit = true;
        }
        return hit;
    };
    for (const project of projects) {
        for (const section of ['dependencies', 'devDependencies', 'optionalDependencies']) {
            for (const [directName, node] of Object.entries(project[section] ?? {})) {
                if (visit(node, directName) && directName !== packageName) {
                    parents.push({ workspaceName: project.name, name: directName });
                }
            }
        }
    }
    return { parents, versions: [...versions] };
}

function findPackageManifests(workspaceRoot) {
    return [
        path.join(workspaceRoot, 'package.json'),
        ...fs.readdirSync(workspaceRoot, { withFileTypes: true })
            .filter(entry => entry.isDirectory() && entry.name !== 'node_modules')
            .map(entry => path.join(workspaceRoot, entry.name, 'package.json'))
            .filter(manifestPath => fs.existsSync(manifestPath))
    ];
}

function readDirectDependencies(workspaceRoot) {
    const direct = new Map();
    for (const manifestPath of findPackageManifests(workspaceRoot)) {
        const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
        for (const section of ['dependencies', 'devDependencies', 'optionalDependencies']) {
            for (const name of Object.keys(manifest[section] ?? {})) {
                direct.set(name, { manifestPath, workspaceName: manifest.name });
            }
        }
    }
    return direct;
}

function pnpm(args, workspaceRoot, capture = false) {
    const out = execFileSync('pnpm', args, {
        cwd: workspaceRoot,
        encoding: 'utf8',
        stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit'
    });
    return typeof out === 'string' ? out : '';
}

function pnpmWhy(packageName, workspaceRoot) {
    try {
        return JSON.parse(pnpm(['why', packageName, '--json', '-r'], workspaceRoot, true) || '[]');
    } catch {
        return [];
    }
}

function writeOverrides(workspaceRoot, overrides) {
    if (Object.keys(overrides).length === 0) return;
    const manifestPath = path.join(workspaceRoot, 'package.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    manifest.pnpm = manifest.pnpm ?? {};
    manifest.pnpm.overrides = { ...(manifest.pnpm.overrides ?? {}), ...overrides };
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 4) + '\n');
}

function appendGithubFile(variable, text) {
    if (process.env[variable]) fs.appendFileSync(process.env[variable], text);
}

function main() {
    const workspaceRoot = process.cwd();
    const dryRun = process.argv.includes('--dry-run');
    const reportPaths = process.argv.slice(2).filter(argument => argument !== '--' && argument !== '--dry-run');
    if (reportPaths.length === 0) reportPaths.push('trivy-scan.json', 'trivy-backend-image.json', 'trivy-frontend-image.json');

    // Image reports are absent when Autopatching runs with base_ref (benchmarks scan npm only).
    const existing = reportPaths.filter(reportPath => {
        if (fs.existsSync(reportPath)) return true;
        console.warn(`Trivy report not found, skipping: ${reportPath}`);
        return false;
    });
    if (existing.length === 0) throw new Error('No Trivy report found');
    const reports = existing.map(reportPath => JSON.parse(fs.readFileSync(reportPath, 'utf8')));

    const plan = planFixes(collectFindings(reports), readDirectDependencies(workspaceRoot));
    const log = [];
    plan.direct.forEach(fix => log.push(`direct    ${fix.name}@${fix.version} (${fix.workspaceName})${fix.major ? ' [major]' : ''}`));
    Object.entries(plan.overrides).forEach(([selector, value]) => log.push(`override  ${selector} -> ${value}`));
    plan.majorTransitive.forEach(fix => log.push(`major     ${fix.name} ${fix.installedVersion} -> ${fix.version} (upgrade parent)`));
    plan.unresolved.forEach(fix => log.push(`no-fix    ${fix.name}@${fix.installedVersion}`));
    console.log(log.length > 0 ? `Trivy npm fix plan:\n${log.map(line => `- ${line}`).join('\n')}` : 'No npm dependency fixes with a reported fixed version were found.');
    if (dryRun || log.length === 0) return;

    const majorUpgrades = [];
    for (const fix of plan.direct) {
        pnpm(['--filter', fix.workspaceName, 'add', `${fix.name}@${fix.version}`], workspaceRoot);
        if (fix.major) majorUpgrades.push(`${fix.name}@${fix.version}`);
    }

    writeOverrides(workspaceRoot, plan.overrides);
    if (Object.keys(plan.overrides).length > 0) {
        pnpm(['install', '--no-frozen-lockfile', '--config.minimum-release-age=0'], workspaceRoot);
    }

    for (const fix of plan.majorTransitive) {
        const { parents } = findParents(pnpmWhy(fix.name, workspaceRoot), fix.name, fix.installedMajor);
        const unique = [...new Map(parents.map(parent => [`${parent.workspaceName}:${parent.name}`, parent])).values()];
        for (const parent of unique) {
            console.log(`Upgrading ${parent.name} in ${parent.workspaceName} to latest to pull ${fix.name}@>=${fix.version}`);
            pnpm(['--filter', parent.workspaceName, 'add', `${parent.name}@latest`], workspaceRoot);
            majorUpgrades.push(`${parent.name}@latest (for ${fix.name})`);
        }
        const { versions } = findParents(pnpmWhy(fix.name, workspaceRoot), fix.name, fix.installedMajor);
        const stillVulnerable = versions.filter(version => compareVersions(version, fix.version) < 0);
        if (stillVulnerable.length > 0) {
            const selector = overrideSelector(fix.name, fix.installedVersion);
            console.log(`${fix.name} still resolves to ${stillVulnerable.join(', ')}; forcing override ${selector} -> ^${fix.version}`);
            writeOverrides(workspaceRoot, { [selector]: `^${fix.version}` });
            pnpm(['install', '--no-frozen-lockfile', '--config.minimum-release-age=0'], workspaceRoot);
            majorUpgrades.push(`${fix.name}@^${fix.version} (forced override)`);
        }
    }

    appendGithubFile('GITHUB_OUTPUT', `major_upgrades=${majorUpgrades.length > 0}\n`);
    appendGithubFile('GITHUB_STEP_SUMMARY', `### npm fix plan\n\n${log.map(line => `- \`${line}\``).join('\n')}\n\n` +
        (majorUpgrades.length > 0 ? `**Major upgrades:** ${majorUpgrades.join(', ')}\n` : 'No major upgrades.\n'));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    main();
}
