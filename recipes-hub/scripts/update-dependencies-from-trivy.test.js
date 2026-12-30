import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    fixCandidates,
    chooseTarget,
    collectFindings,
    planFixes,
    overrideSelector,
    findParents
} from './update-dependencies-from-trivy.js';

// Findings reported by Trivy on patching/20261213045927 (run 49072111565).
const report = {
    ArtifactType: 'filesystem',
    Results: [{
        Target: 'pnpm-lock.yaml',
        Type: 'pnpm',
        Vulnerabilities: [
            { PkgName: '@graphql-tools/utils', InstalledVersion: '11.2.2', FixedVersion: '12.0.1' },
            { PkgName: '@graphql-tools/utils', InstalledVersion: '11.2.2', FixedVersion: '12.0.2' },
            { PkgName: '@graphql-tools/utils', InstalledVersion: '12.0.1', FixedVersion: '12.0.2' },
            { PkgName: 'body-parser', InstalledVersion: '1.20.8', FixedVersion: '2.4.0, 1.20.9' },
            { PkgName: 'follow-redirects', InstalledVersion: '1.16.0', FixedVersion: '1.16.1' },
            { PkgName: 'follow-redirects', InstalledVersion: '1.16.0', FixedVersion: '1.16.1' },
            { PkgName: 'follow-redirects', InstalledVersion: '1.16.0', FixedVersion: '1.16.2' },
            { PkgName: 'react-router', InstalledVersion: '6.30.6', FixedVersion: '7.18.3, 8.3.1' },
            { PkgName: 'vite', InstalledVersion: '7.0.0', FixedVersion: '7.0.1' }
        ]
    }]
};

test('fixCandidates parses and sorts fixed versions', () => {
    assert.deepEqual(fixCandidates('2.4.0, 1.20.9'), ['1.20.9', '2.4.0']);
    assert.deepEqual(fixCandidates(''), []);
});

test('chooseTarget prefers the installed major and covers every CVE', () => {
    assert.deepEqual(chooseTarget('1.20.8', [['1.20.9', '2.4.0']]), { version: '1.20.9', major: false });
    assert.deepEqual(chooseTarget('1.16.0', [['1.16.1'], ['1.16.1'], ['1.16.2']]), { version: '1.16.2', major: false });
    assert.deepEqual(chooseTarget('11.2.2', [['12.0.1'], ['12.0.2']]), { version: '12.0.2', major: true });
    assert.deepEqual(chooseTarget('6.30.6', [['7.18.3', '8.3.1']]), { version: '7.18.3', major: true });
    // One CVE fixed only in the next major forces the major for all.
    assert.deepEqual(chooseTarget('1.0.0', [['1.0.5'], ['2.1.0']]), { version: '2.1.0', major: true });
    assert.equal(chooseTarget('1.0.0', []), null);
});

test('planFixes splits direct, same-major overrides and major transitive upgrades', () => {
    const direct = new Map([['express', { workspaceName: 'backend', manifestPath: 'backend/package.json' }]]);
    const plan = planFixes(collectFindings([report]), direct);
    assert.deepEqual(plan.direct, []);
    assert.deepEqual(plan.overrides, {
        '@graphql-tools/utils@^12': '^12.0.2',
        'body-parser@^1': '^1.20.9',
        'follow-redirects@^1': '^1.16.2'
    });
    assert.deepEqual(plan.majorTransitive.map(f => `${f.name}@${f.installedVersion}->${f.version}`), [
        '@graphql-tools/utils@11.2.2->12.0.2',
        'react-router@6.30.6->7.18.3'
    ]);
});

test('planFixes upgrades direct dependencies with the chosen version', () => {
    const direct = new Map([['body-parser', { workspaceName: 'backend', manifestPath: 'backend/package.json' }]]);
    const plan = planFixes(collectFindings([report]), direct);
    assert.deepEqual(plan.direct.map(f => `${f.workspaceName}:${f.name}@${f.version}:${f.major}`), ['backend:body-parser@1.20.9:false']);
});

test('overrideSelector handles 0.x versions', () => {
    assert.equal(overrideSelector('pkg', '1.2.3'), 'pkg@^1');
    assert.equal(overrideSelector('pkg', '0.4.1'), 'pkg@<0.4.1');
});

test('findParents locates the direct dependency that pulls a transitive package', () => {
    const why = [{
        name: 'frontend',
        dependencies: {
            'react-router-dom': { version: '6.30.6', dependencies: { 'react-router': { version: '6.30.6' } } },
            axios: { version: '1.20.0', dependencies: { 'follow-redirects': { version: '1.16.0' } } }
        }
    }, {
        name: 'backend',
        dependencies: {
            '@graphql-tools/schema': {
                version: '10.1.1',
                dependencies: { '@graphql-tools/utils': { version: '11.2.2' } }
            },
            '@apollo/server': { version: '5.0.0', dependencies: { '@graphql-tools/utils': { version: '12.0.1' } } }
        }
    }];
    assert.deepEqual(findParents(why, 'react-router', 6), {
        parents: [{ workspaceName: 'frontend', name: 'react-router-dom' }],
        versions: ['6.30.6']
    });
    const utils = findParents(why, '@graphql-tools/utils', 11);
    assert.deepEqual(utils.parents, [{ workspaceName: 'backend', name: '@graphql-tools/schema' }]);
    assert.deepEqual(utils.versions.sort(), ['11.2.2', '12.0.1']);
});
