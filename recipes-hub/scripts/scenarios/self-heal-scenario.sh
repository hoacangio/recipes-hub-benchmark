#!/usr/bin/env bash
# Create a controlled self-healing experiment branch (fault injection) and open a draft PR.
#
# Usage (from anywhere inside the repo):
#   bash recipes-hub/scripts/scenarios/self-heal-scenario.sh <pass|exhaust> [base-ref]
#
#   pass     Simulates a breaking API change: generateToken() in backend/src/middleware/auth.ts now takes
#            an options object, but its caller is not updated. The TypeScript build fails; a code-only
#            fix in the caller makes CI pass again. Expected: self-healing fixes it within 3 attempts.
#   exhaust  Adds a test whose assertion cannot be satisfied by editing application code (test files are
#            protected from model edits). Expected: no fix is possible and the PR is flagged
#            needs-manual-review. Run with llm_provider=mock to exercise exactly 3 attempts.
#
#   base-ref Branch to start from (default: origin/master). Use a patch branch whose vulnerabilities were
#            already fixed by Autopatching, otherwise the Trivy job keeps CI red after the code is fixed.
set -euo pipefail

TYPE="${1:-}"
BASE="${2:-origin/master}"
if [[ "$TYPE" != "pass" && "$TYPE" != "exhaust" ]]; then
  echo "Usage: $0 <pass|exhaust> [base-ref]" >&2
  exit 2
fi

ROOT="$(git rev-parse --show-toplevel)"
cd "$ROOT"
if [[ -n "$(git status --porcelain)" ]]; then
  echo "Working tree is not clean; commit or stash your changes first." >&2
  exit 1
fi

git fetch --quiet origin
TS="$(date -u +%Y%m%d%H%M%S)"
BRANCH="patching/scenario-${TYPE}-${TS}"
git switch --quiet -c "$BRANCH" "$BASE"

if [[ "$TYPE" == "pass" ]]; then
  node - <<'NODE'
const fs = require('fs');
const file = 'recipes-hub/backend/src/middleware/auth.ts';
const src = fs.readFileSync(file, 'utf8');
const before = `export function generateToken(userId: number, email: string) {
    return jwt.sign(
        { userId, email },
        process.env.JWT_SECRET || 'dev-secret',
        { expiresIn: '7d' }
    );
}`;
const after = `export interface TokenClaims {
    userId: number;
    email: string;
}

export interface TokenOptions {
    expiresIn?: jwt.SignOptions['expiresIn'];
}

// Breaking change (scenario): claims are passed as an object instead of positional arguments.
export function generateToken(claims: TokenClaims, options: TokenOptions = {}) {
    return jwt.sign(
        { userId: claims.userId, email: claims.email },
        process.env.JWT_SECRET || 'dev-secret',
        { expiresIn: options.expiresIn ?? '7d' }
    );
}`;
if (!src.includes(before)) {
  console.error('generateToken() no longer matches the expected source; update the scenario script.');
  process.exit(1);
}
fs.writeFileSync(file, src.replace(before, after));
NODE
  mkdir -p recipes-hub/backend/src/middleware
  cat > recipes-hub/backend/src/middleware/auth.test.ts <<'TS'
import { describe, it, expect } from 'vitest';
import jwt from 'jsonwebtoken';
import { generateToken, getUserFromAuthHeader } from './auth.js';

describe('generateToken (object claims API)', () => {
    it('encodes userId and email from the claims object', () => {
        const token = generateToken({ userId: 42, email: 'chef@example.com' });
        const decoded = jwt.decode(token) as { userId: number; email: string };
        expect(decoded.userId).toBe(42);
        expect(decoded.email).toBe('chef@example.com');
    });

    it('round-trips through getUserFromAuthHeader', () => {
        const token = generateToken({ userId: 7, email: 'cook@example.com' });
        expect(getUserFromAuthHeader(`Bearer ${token}`)?.userId).toBe(7);
    });
});
TS
  MESSAGE="test(scenario): breaking change in generateToken signature (self-heal pass scenario)"
else
  mkdir -p recipes-hub/backend/src/__scenario__
  cat > recipes-hub/backend/src/__scenario__/unreachable-contract.test.ts <<'TS'
import { describe, it, expect } from 'vitest';

// Scenario: a contract test that application code cannot satisfy. Test files are protected from
// self-healing edits, so the only correct outcome is escalation to a human.
const EXTERNAL_CONTRACT_VERSION = 'v1';

describe('external contract (self-heal exhaust scenario)', () => {
    it('requires a contract version that only a human can negotiate', () => {
        expect(EXTERNAL_CONTRACT_VERSION).toBe('v2');
    });
});
TS
  MESSAGE="test(scenario): unsatisfiable contract test (self-heal exhaust scenario)"
fi

git add -A
git commit --quiet -m "$MESSAGE"
git push --quiet -u origin "$BRANCH"

PR_URL="$(gh pr create --draft --base master --head "$BRANCH" \
  --title "Self-heal scenario (${TYPE}): ${BRANCH}" \
  --body "Controlled self-healing experiment (\`${TYPE}\`), created by \`recipes-hub/scripts/scenarios/self-heal-scenario.sh\` from \`${BASE}\`. Do not merge.")"

PROVIDER_FLAG=""
if [[ "$TYPE" == "exhaust" ]]; then
  PROVIDER_FLAG=" -f llm_provider=mock   # omit to let Claude try (it should escalate early)"
fi

cat <<EOF

Scenario branch: ${BRANCH}
Draft PR:        ${PR_URL}

Start the experiment (CI → self-healing loop, no deployment):
  gh workflow run autopatch.yml --ref master -f patch_branch=${BRANCH} -f skip_deploy=true${PROVIDER_FLAG}

Follow it:
  gh run list --workflow autopatch.yml --limit 5
EOF
