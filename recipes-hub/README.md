# Recipe Hub Application

A full-stack web application for sharing, discovering, and managing recipes. Built with modern technologies including React, GraphQL, PostgreSQL, and Docker.

## 📋 Features

- **User Authentication**: Secure login and registration with JWT
- **Recipe Management**: Create, edit, delete, and share recipes
- **Search & Discovery**: Find recipes by name, ingredients, or category
- **Ratings & Comments**: Rate recipes and leave feedback
- **Recipe Images**: MVP uses seeded mock images hosted on Unsplash
- **Responsive Design**: Works on desktop and mobile devices

### Frontend Theme

The current recipe browsing MVP uses an earth-inspired visual system centered on Terracotta Earth (`#9E5B40`). The theme is defined in [App.tsx](frontend/src/App.tsx) and consumed by the list and detail views:

- Warm paper and cream surfaces with ink-colored typography
- Terracotta headings, ratings, links, and interaction states
- Responsive editorial typography and compact recipe metadata chips
- Fluid layout capped at `1280px`, with aligned content edges and mobile text wrapping
- Component-local styling preserved for the current lightweight Vite frontend
- GraphQL data loaded through the shared Apollo Client provider in [main.tsx](frontend/src/main.tsx)

Tamagui is not currently configured in this web package, so the theme uses the existing React and CSS architecture rather than adding a partial Tamagui setup.

## 🛠️ Tech Stack

- **Frontend**: React 18 with TypeScript, Vite, and Apollo Client
- **Backend**: Node.js with Express and GraphQL Yoga
- **Database**: PostgreSQL
- **Authentication**: JWT (jsonwebtoken)
- **Package Manager**: pnpm (fast, efficient monorepo)
- **DevOps**: Docker & Docker Compose, Terraform, Kubernetes (EKS), and Helm
- **Testing**: Vitest, React Testing Library, Playwright

## 🧭 Architecture & Delivery Diagrams

### 1) Application Architecture Overview

```mermaid
flowchart LR
      U[User Browser] --> FE[Frontend React Vite]
      FE -->|GraphQL + JWT| BE[Backend Node.js GraphQL]
      BE --> DB[(PostgreSQL RDS)]
      FE --> IMG["Internet-hosted mock images<br/>Unsplash URLs"]

      subgraph CICD[GitHub Actions CI/CD]
         PR[Pull Request] --> CI[CI: Test + Scan + Build]
         CI --> ECR[ECR Images]
         ECR --> CD[CD: Terraform + Kubernetes Deploy]
      end

      CD --> EKS[EKS Cluster]
      EKS --> FE
      EKS --> BE

      subgraph OBS[Monitoring]
         PROM[Prometheus]
         GRAF[Grafana]
      end

      EKS --> PROM
      PROM --> GRAF
```

### 2) AWS Infrastructure Topology (Free Tier Optimized)

```mermaid
flowchart TB
      USER[User Browser] --> ALB[Shared AWS Application Load Balancer]

      subgraph AWS[AWS Account]
         subgraph VPC[Recipe Hub VPC - 2 Availability Zones]
            IGW[Internet Gateway]
            NAT["NAT Instance<br/>(fck-nat, public subnet)"]

            subgraph PUBLIC[Public Subnets]
               ALB
               NAT
            end

            subgraph PRIVATE[Private Subnets]
               subgraph EKS[EKS Cluster]
                  subgraph NODES[Single Spot Node Group]
                     INGRESS["ingress-system<br/>AWS Load Balancer Controller"]
                     FRONTEND["demo-frontend<br/>Frontend pods"]
                     BACKEND["demo-backend<br/>Backend pods"]
                     MONITORING["monitoring<br/>Prometheus + Grafana"]
                  end
               end
               RDS[("RDS PostgreSQL<br/>Single-AZ db.t3.micro/t4g.micro")]
            end

            IGW --> ALB
            NAT --> IGW
            PRIVATE --> NAT
         end

         ECR["ECR Container Images<br/>Lifecycle policies"]
         STATE["S3 Terraform State<br/>+ DynamoDB Locking"]
         OIDC["GitHub Actions OIDC"]
      end

      subgraph LEGEND["AWS Product Legend"]
         direction LR
         VPC_ICON@{ img: "https://raw.githubusercontent.com/awslabs/aws-icons-for-plantuml/main/dist/Groups/VPC.png", label: "Amazon VPC", pos: "b", h: 40, constraint: "on" }
         ALB_ICON@{ img: "https://raw.githubusercontent.com/awslabs/aws-icons-for-plantuml/main/dist/NetworkingContentDelivery/ElasticLoadBalancing.png", label: "Application Load Balancer", pos: "b", h: 40, constraint: "on" }
         EKS_ICON@{ img: "https://raw.githubusercontent.com/awslabs/aws-icons-for-plantuml/main/dist/Containers/ElasticKubernetesService.png", label: "Amazon EKS", pos: "b", h: 40, constraint: "on" }
         RDS_ICON@{ img: "https://raw.githubusercontent.com/awslabs/aws-icons-for-plantuml/main/dist/Database/RDS.png", label: "Amazon RDS", pos: "b", h: 40, constraint: "on" }
         ECR_ICON@{ img: "https://raw.githubusercontent.com/awslabs/aws-icons-for-plantuml/main/dist/Containers/ElasticContainerRegistry.png", label: "Amazon ECR", pos: "b", h: 40, constraint: "on" }
         IAM_ICON@{ img: "https://raw.githubusercontent.com/awslabs/aws-icons-for-plantuml/main/dist/SecurityIdentityCompliance/IdentityAccessManagementRole.png", label: "AWS IAM / OIDC", pos: "b", h: 40, constraint: "on" }
         S3_ICON@{ img: "https://raw.githubusercontent.com/awslabs/aws-icons-for-plantuml/main/dist/Storage/SimpleStorageService.png", label: "Amazon S3 state", pos: "b", h: 40, constraint: "on" }
         DDB_ICON@{ img: "https://raw.githubusercontent.com/awslabs/aws-icons-for-plantuml/main/dist/Database/DynamoDB.png", label: "Amazon DynamoDB", pos: "b", h: 40, constraint: "on" }
      end

      ALB -->|/*| FRONTEND
      ALB -->|/graphql* and app_variant cookie| BACKEND
      FRONTEND -->|GraphQL + JWT| BACKEND
      BACKEND --> RDS
      USER --> IMG["Internet-hosted mock images<br/>Unsplash URLs"]
      INGRESS -. manages .-> ALB
      INGRESS -. metrics .-> MONITORING
      OIDC --> STATE
      OIDC --> ECR
```

      The MVP uses seeded image URLs from Unsplash, so recipe image storage and delivery are outside the AWS infrastructure. The production design still uses one shared ALB and one EKS node group to limit costs, with Terraform state and locking stored externally in S3 and DynamoDB. The Terraform, IAM, and Kubernetes assets for this design now live under [infra/](infra/), aligned with [phase 3](../prompts/phase-3-infrastructure.md).

### 3) CI/CD + Auto-patching Self-healing Flow

```mermaid
flowchart TD
      T[Schedule or Manual Trigger] --> C[Checkout Production Tag]
      C --> S[Snyk Scan]
      S --> V{High or Critical Vulns?}

      V -- No --> END1[Stop - No action needed]
      V -- Yes --> PR[Create PR via Dependabot or Snyk]

      PR --> TEST["CI: Run Unit + E2E + Security Tests"]
      TEST --> PASS{Tests passed?}

      PASS -- Yes --> BUILD["CI: Build and push image to ECR"]
      BUILD --> MERGE[Auto approve and merge]

      MERGE -.->|available for deploy| CDTRIGGER
      USERTRIGGER[User: Manual Deploy Request] --> CDTRIGGER{CD Triggered}
      AUTOTRIGGER[Autopatch Pipeline: Deploy Request] --> CDTRIGGER
      CDTRIGGER --> STAGE["CD: Deploy published ECR image to Staging via Terraform + K8s"]
      STAGE --> APPROVAL{Manual approval}
      APPROVAL -- Approved --> PROD[Deploy Production + Tag commit]
      APPROVAL -. Optional .-> CANARY[Flagger Canary Release]
      CANARY --> METRIC{Error/Latency OK?}
      METRIC -- No --> ROLLBACK[Auto rollback]

      PASS -- No --> RETRY{Auto-fix attempts < 3?}
      RETRY -- Yes --> AIFIX[AI remediation commit]
      AIFIX --> TEST
      RETRY -- No --> ALERT[Alert Slack/Teams + Manual intervention]
```

CI owns testing and building/pushing the image to ECR; remediation PRs are merged by a human (there is no auto-merge step). CD does not start automatically at merge — it is a separate pipeline explicitly triggered either by a user (normal case) or by the autopatch pipeline requesting a deploy, and it only deploys the already-published ECR image. CD deploys workloads directly to staging or production; Flagger and application canary resources are installed only when an explicit canary rollout is selected.

#### AI remediation (self-healing) configuration

[`autopatch.yml`](../.github/workflows/autopatch.yml) calls [`self-heal.yml`](../.github/workflows/self-heal.yml) (reusable workflow) when its CI job fails on a `patching/*` branch; `self-heal.yml` can also be dispatched manually for an existing branch. A `workflow_run` trigger on "CI" is not used because CI runs inside Autopatching as a reusable workflow and would never fire it. [`scripts/self-heal.js`](scripts/self-heal.js) uses Claude by default with a tiered model strategy: a low-cost model for the first attempts and a stronger model for the last attempt.

Loop: CI fails → self-heal reads the logs of the failed jobs (GitHub jobs API) → skips without consuming an attempt when only non-code jobs failed (Trivy, Terraform plan) → asks the model for edits → pushes `fix(self-healing): attempt N` → redispatches Autopatching with `patch_branch` (plus `skip_deploy`/`llm_provider` when set) → CI runs again. After `MAX_RETRIES` (3) attempts, or immediately when the model returns no applicable edit, the PR is labelled `needs-manual-review` + `self-healing-failed`, commented and a Slack alert is sent.

Autopatching inputs for experiments: `skip_deploy=true` stops after CI/self-healing (no staging/production deploy); `llm_provider=mock` makes a dry-run commit instead of calling a model, to exercise the retry/escalation loop deterministically at no cost.

#### npm fix strategy (Autopatching)

[`scripts/update-dependencies-from-trivy.js`](scripts/update-dependencies-from-trivy.js) groups Trivy findings by package and installed major version and picks the lowest major that fixes every reported CVE, preferring the installed major (e.g. `body-parser` `2.4.0, 1.20.9` → `1.20.9`). Direct dependencies are upgraded with `pnpm --filter <workspace> add`; transitive dependencies fixable in the same major get a root `pnpm.overrides` entry (`<pkg>@^<major>` → `^<fixed>`); transitive dependencies that need a new major trigger an upgrade of the direct parent found with `pnpm why` (to `@latest`), and an override is forced only if the vulnerable version is still resolved. Major upgrades add the `major-upgrade` label to the PR so reviewers and the self-healing loop expect breaking changes. Run `pnpm run security:update-dependencies -- --dry-run <report.json>` to print the plan.

Experiment metrics: [`scripts/collect-metrics.js`](scripts/collect-metrics.js) (`pnpm run metrics:collect -- --since YYYY-MM-DD [--until YYYY-MM-DD] --out <dir>`, or the **Collect experiment metrics** workflow) reads Autopatching runs, self-healing `##[notice]` metrics and remediation PRs through the REST API and writes `autopatch-runs.csv`, `self-heal-attempts.csv`, `patch-branches.csv`, `pull-requests.csv` and `summary.md` (snapshot in [`docs/experiments/data`](../docs/experiments/data)).

Controlled scenarios: [`scripts/scenarios/self-heal-scenario.sh`](scripts/scenarios/self-heal-scenario.sh) `pass` (breaking `generateToken` signature, fixable in the caller) or `exhaust` (unsatisfiable protected test) creates a `patching/scenario-*` branch and a draft PR, then prints the `gh workflow run autopatch.yml ...` command.

| Setting | Type | Default | Purpose |
|---|---|---|---|
| `ANTHROPIC_API_KEY` | secret | — | Claude API key (without it the script makes a dry-run commit) |
| `LLM_PROVIDER` | variable | `claude` | `claude`, `gemini` (comparison baseline) or `mock` (no model call); overridden per run by the Autopatching `llm_provider` input |
| `CLAUDE_MODEL` | variable | `claude-haiku-5-5` | Model for attempts 1 to `MAX_RETRIES - 1` |
| `CLAUDE_ESCALATION_MODEL` | variable | `claude-sonnet-5-5` | Model for the final attempt |
| `GEMINI_API_KEY` / `GEMINI_MODEL` | secret / variable | `gemini-2.5-flash` | Used only when `LLM_PROVIDER=gemini` |
| `LLM_PRICE_INPUT` / `LLM_PRICE_OUTPUT` | variable | — | USD per 1M tokens for models without a built-in price |

The model returns search/replace edits (`filePath`, `oldText`, `newText`) instead of whole files; edits outside `recipes-hub/`, in `node_modules` or `.git`, to lockfiles or tests (`*.test.*`, `*.spec.*`, `e2e/`, `__tests__/`), or that do not match exactly once are rejected. When a `package.json` changes, `pnpm-lock.yaml` is regenerated before committing. Each attempt appends a record (model, input/output tokens, estimated USD cost, edits applied, duration, outcome) to `.self-heal-metrics.jsonl`, writes it to the job summary and uploads it as the `self-heal-metrics-<run_id>` artifact for benchmark analysis. Run `pnpm run test:scripts` to test the script locally.

### 4) Frontend/Backend Canary Coupling by Cookie

```mermaid
sequenceDiagram
      participant User as Browser User
      participant ALB as AWS ALB + Flagger
      participant FE as Frontend Service
      participant BE as Backend Service

      User->>ALB: Request frontend
      ALB->>FE: Route by canary weight
      FE-->>User: Response + Set-Cookie app_variant=canary, Path=/

      User->>ALB: API or GraphQL request
      ALB->>ALB: Inspect Cookie header
      ALB->>BE: Route to backend canary when app_variant=canary
      BE-->>User: Consistent canary response
```

### 5) Pipeline Flow: Autopatch → CI → CD

```mermaid
flowchart TD
    subgraph AUTOPATCH["Autopatch Pipeline<br/>(scan production & open remediation PR)"]
        A1["Schedule / Manual Trigger<br/>Checkout production tag"]
        A2["Snyk Scan<br/>Find high/critical vulnerabilities"]
        A3["Create PR via Dependabot/Snyk<br/>(dependency version bumps)"]
        A4["AI Remediation Action<br/>(reads failed CI logs, patches code)"]
        A5["Stale PR Cleanup<br/>(auto-close after 24h if unresolved)"]
        A6["Alert Slack/Teams<br/>(manual intervention needed)"]

        A1 --> A2 --> A3
    end

    subgraph CI["CI Pipeline<br/>(validate PR, build & publish image, merge)"]
        C1["Run Unit + E2E Tests<br/>against patched dependencies"]
        C2{"Tests Passed?"}
        C3["Retry Counter<br/>(max 3 auto-fix attempts)"]
        C4["Build Image & Push to ECR"]
        C5["Auto-merge PR to main"]
    end

    subgraph CD["CD Pipeline<br/>(triggered by user or autopatch to deploy published ECR image)"]
        D0{"CD Triggered"}
        DUSER["User: Manual Deploy Request"]
        DAUTO["Autopatch Pipeline: Deploy Request"]
      D3["Deploy Published ECR Image to Staging or Production"]
        D4{"Manual Approval Gate"}
      D5["Optional Flagger Canary Release"]
        D6{"Prometheus: Error/Latency OK?"}
      D7["Deploy Production + Tag commit"]
        D8["Auto Rollback"]
    end

   A3 -->|"opens PR"| C1
    C1 --> C2
    C2 -->|"Yes"| C4
    C4 --> C5
    C2 -->|"No"| C3
    C3 -->|"attempts < 3"| A4
   A4 -->|"push fix, PR synchronize re-triggers"| C1
    C3 -->|"attempts >= 3"| A6

   C5 -.->|"CI workflow_run observed"| D0
    DUSER --> D0
    DAUTO --> D0
    A3 -.->|"may request deploy"| DAUTO
   D0 --> D3 --> D4
   D4 -->|"Approved"| D7
   D4 -. "Optional canary" .-> D5
   D5 --> D6
   D6 -->|"Yes"| D7
    D6 -->|"No"| D8

    A5 -.->|"applies to unresolved PRs"| A3
```
**Legend / description:**

- **Autopatch pipeline**: Scans the `production` ref with Trivy, applies npm and Docker base-image fixes on a new `patching/*` branch (or resumes a supplied branch), opens a remediation PR, runs CI as a reusable workflow, calls the self-healing loop on CI failure and requests staging deployment after a successful run (skipped with `skip_deploy=true`). Snyk discovery is not used (Trivy instead).
- **CI pipeline**: Runs unit/E2E tests from the PR `opened`/`synchronize` events; on success, builds the image and pushes it to ECR. The PR remains open for review while the autopatch workflow observes the completed CI run.
- **CD pipeline**: Does not start automatically at merge — it is explicitly triggered either by a user (normal case) or by the autopatch pipeline requesting a deploy. Once triggered, it deploys the already-published ECR image to staging or production. Flagger canary release with automatic rollback on error/latency regressions remains an optional capability.


## 🚀 Quick Start

### Prerequisites

- Node.js 22+
- Docker & Docker Compose
- npm or yarn

### Local Development

1. **Clone and setup**:
   ```bash
   cp .env.example .env
   pnpm install
   ```

2. **Run in development mode**:
   ```bash
   pnpm dev
   ```
   This starts both frontend and backend in parallel:
   - Frontend: http://localhost:5173
   - Backend GraphQL: http://localhost:4000/graphql

3. **Database Setup**:
   ```bash
   pnpm --filter backend db:migrate
   ```

### Docker Setup

1. **Start all services**:
   ```bash
   pnpm docker:up
   ```

2. **Stop services**:
   ```bash
   pnpm docker:down
   ```

Services:
- Frontend: http://localhost:5173
- Backend: http://localhost:4000
- Database: postgresql://user:password@localhost:5432/recipe_hub

## 📁 Project Structure

```
recipes-hub/
├── backend/              # Node.js GraphQL server
│   ├── src/
│   │   ├── index.ts     # Entry point
│   │   ├── schema/      # GraphQL schema and resolvers
│   │   ├── db/          # Database client and migrations
│   │   └── middleware/  # Auth and other middleware
│   ├── Dockerfile
│   └── package.json
├── frontend/            # React application
│   ├── src/
│   │   ├── App.tsx      # Main component
│   │   └── main.tsx     # Entry point
│   ├── Dockerfile
│   ├── vite.config.ts
│   └── package.json
├── docker-compose.yml
├── infra/               # Terraform modules and Kubernetes deployment manifests
└── package.json         # Root workspace config
```

## 🔧 Available Scripts

### Root level

```bash
pnpm dev              # Start both frontend and backend
pnpm build            # Build all packages
pnpm test             # Run all tests
pnpm test:e2e         # Run light Playwright regression
pnpm test:e2e:full    # Run full Playwright regression
pnpm docker:up        # Start Docker services
pnpm docker:down      # Stop Docker services
```

### Backend specific

```bash
pnpm --filter backend dev       # Start backend only
pnpm --filter backend build     # Build backend
pnpm --filter backend db:migrate    # Run database migrations
pnpm --filter backend db:seed   # Seed initial data
pnpm --filter backend test      # Run backend tests
```

### Frontend specific

```bash
pnpm --filter frontend dev      # Start frontend only
pnpm --filter frontend build    # Build frontend
pnpm --filter frontend preview  # Preview production build
pnpm --filter frontend test     # Run frontend tests
```

## 🔐 Environment Variables

See `.env.example` for all available options:

```env
NODE_ENV=development
DATABASE_URL=postgresql://user:password@localhost:5432/recipe_hub
JWT_SECRET=your-secret-key
PORT=4000
```

## 📊 Config File

The backend build generates a `backend/dist/config.json` with build-time metadata:
- Application version
- Build timestamp
- Git commit hash

`environment` is resolved at request time from `APP_ENVIRONMENT` (falls back to
`NODE_ENV`), not baked into `config.json`, so the same built image reports the
correct value (`staging`/`production`) depending on which cluster it's deployed
to. The frontend has no config.json of its own — it fetches `/config` from the
backend at runtime (proxied by nginx).

Access via: `GET /config`

## 🧪 Testing

```bash
# All tests
npm run test

# Backend tests
npm run test --workspace=backend

# Frontend tests
npm run test --workspace=frontend

# E2E tests (with Playwright)
pnpm test:e2e

# Full E2E regression
pnpm test:e2e:full
```

E2E tests run the real Vite frontend, Express/GraphQL backend, and a dedicated
disposable PostgreSQL database together. The suite applies migrations and seeds
the database before it runs, then truncates and reseeds all application tables
before and after every test. Browser HTTP and GraphQL requests are not stubbed.
Local E2E servers use ports `4001` and `5174` to avoid colliding with development
servers; the temporary PostgreSQL Docker volume is removed when the suite ends.

## 📦 Build for Production

```bash
pnpm build
```

Generates optimized builds in:
- `backend/dist/`
- `frontend/dist/`

## 🐛 Troubleshooting

**Database connection error**:
- Ensure PostgreSQL is running
- Check DATABASE_URL in .env
- Run migrations: `pnpm --filter backend db:migrate`

**Port already in use**:
- Change PORT in .env
- Or kill existing process: `lsof -i :4000`

**pnpm build errors**:
- Ensure pnpm is installed: `npm install -g pnpm`
- Clear cache: `pnpm store prune`
- Reinstall: `rm -rf node_modules pnpm-lock.yaml && pnpm install`

## 📝 API Documentation

### GraphQL Endpoint

`POST /graphql`

Example queries:
```graphql
query {
  recipes(limit: 10) {
    id
    title
    description
    averageRating
  }
}
```

### REST Endpoints

- `GET /health` - Health check
- `GET /config` - Build configuration

## 🤝 Contributing

1. Create a feature branch
2. Make changes with tests
3. Submit a pull request

## Commit to test

ad09fea

## 📄 License

MIT
