# Recipe Hub Infrastructure

Terraform and Kubernetes assets for the AWS staging and production environments live in this directory.

## Layout

```text
infra/
├── bootstrap/              # one-time remote state bootstrap
├── environments/staging/   # root Terraform module for staging
├── environments/production/# root Terraform module for production
├── modules/                # reusable VPC, EKS, RDS, and ECR modules
└── k8s/                    # namespaces, ingress, canaries, Helm values, IAM module
```

The ECR repositories are shared artifact infrastructure owned by `bootstrap`, not by staging or production. This lets either environment be destroyed and recreated while commit-tagged images remain available for redeployment.

## 1. Bootstrap remote state (run once)

Create the S3 backend bucket and DynamoDB lock table from your workstation:

```bash
terraform -chdir=recipes-hub/infra/bootstrap init
terraform -chdir=recipes-hub/infra/bootstrap apply
```

```bash
lock_table_arn = "arn:aws:dynamodb:ap-southeast-1:408602712592:table/recipe-hub-terraform-locks"
lock_table_name = "recipe-hub-terraform-locks"
state_bucket_arn = "arn:aws:s3:::recipe-hub-terraform-state-20260831024623971900000001"
state_bucket_name = "recipe-hub-terraform-state-20260831024623971900000001"
```

Record these outputs:

- `state_bucket_name`
- `lock_table_name`

Bootstrap also creates the shared `recipe-hub/frontend` and `recipe-hub/backend` ECR repositories. For an account that was previously deployed with staging-owned ECR, import the existing repositories and policies into bootstrap, then remove the old resources from staging state without destroying them:

```bash
terraform -chdir=recipes-hub/infra/bootstrap import 'module.ecr.aws_ecr_repository.this["frontend"]' recipe-hub/frontend
terraform -chdir=recipes-hub/infra/bootstrap import 'module.ecr.aws_ecr_repository.this["backend"]' recipe-hub/backend
terraform -chdir=recipes-hub/infra/bootstrap import 'module.ecr.aws_ecr_lifecycle_policy.this["frontend"]' recipe-hub/frontend
terraform -chdir=recipes-hub/infra/bootstrap import 'module.ecr.aws_ecr_lifecycle_policy.this["backend"]' recipe-hub/backend
terraform -chdir=recipes-hub/infra/environments/staging state rm \
   'module.ecr.aws_ecr_repository.this["frontend"]' \
   'module.ecr.aws_ecr_repository.this["backend"]' \
   'module.ecr.aws_ecr_lifecycle_policy.this["frontend"]' \
   'module.ecr.aws_ecr_lifecycle_policy.this["backend"]'
```

CI publishes immutable `sha-<commit>` tags. The ECR lifecycle policy keeps only the newest 10 images per repository, so the newest retained successful CI commits can be selected later in CD for staging or production redeployment.

## 2. Configure `backend.tf`

Update the environment backend files with the bootstrap outputs:

- replace `bucket` with the `state_bucket_name`
- keep or update `dynamodb_table` with `lock_table_name`
- keep `region` as `ap-southeast-1`

Also pass the same bucket and table values to Terraform variables used by the GitHub Actions IAM policy, for example with `terraform.tfvars` or `-var` flags.

The production root uses the separate remote state key `production/terraform.tfstate`, owns its own VPC, EKS cluster, RDS instance, ALB controller role, and GitHub Actions role, and reuses the account-level ECR repositories, bootstrap-managed ACM certificate, and GitHub Actions OIDC provider. The production defaults serve `recipe-hub.xyz` and use the `recipe-hub-production` cluster name.

## 3. Plan and apply an environment

From the staging root module:

```bash
terraform -chdir=recipes-hub/infra/environments/staging init
terraform -chdir=recipes-hub/infra/environments/staging plan           -var='db_password=CHANGE_ME'           -var='state_bucket_name=REPLACE_WITH_BOOTSTRAP_BUCKET_NAME'
terraform -chdir=recipes-hub/infra/environments/staging apply           -var='db_password=CHANGE_ME'           -var='state_bucket_name=REPLACE_WITH_BOOTSTRAP_BUCKET_NAME'
```

Helpful outputs after apply include the EKS cluster name, ECR repository URLs, RDS endpoint, and GitHub Actions IAM role ARN.

To redeploy a commit, run CD manually, select `staging` or `production`, and provide the full 40-character commit SHA from a successful CI run. CD verifies both `sha-<commit>` images in the shared ECR repositories before updating Kubernetes. CI is only required when the commit has not been built and published yet.

For production, use the production root and keep the database password out of version control:

```bash
terraform -chdir=recipes-hub/infra/environments/production init
terraform -chdir=recipes-hub/infra/environments/production plan \
   -var='db_password=CHANGE_ME' \
   -var='state_bucket_name=REPLACE_WITH_BOOTSTRAP_BUCKET_NAME'
terraform -chdir=recipes-hub/infra/environments/production apply \
   -var='db_password=CHANGE_ME' \
   -var='state_bucket_name=REPLACE_WITH_BOOTSTRAP_BUCKET_NAME'
```

### HTTPS certificate validation

Staging uses `staging.recipe-hub.xyz`; production uses `recipe-hub.xyz`. The wildcard ACM certificate for `*.recipe-hub.xyz` (with `recipe-hub.xyz` as a subject alternative name) is created and validated in `recipes-hub/infra/bootstrap` — not in staging or production — so destroying either environment never invalidates the certificate the other environment looks up via a `data "aws_acm_certificate"` block. Because the domain uses an external DNS provider, Terraform does not create this record or wait for validation:

```bash
terraform -chdir=recipes-hub/infra/bootstrap output application_certificate_validation_records
```

Terraform automatically creates the ACM validation record in the Route 53 hosted zone. After the certificate is issued, CD adds the ALB `443` listener, redirects HTTP to HTTPS, and upserts a Route 53 Alias A record for the selected environment domain. It serves staging at `https://staging.recipe-hub.xyz` and production at `https://recipe-hub.xyz`.

## 3a. Local AWS credentials and GitHub OIDC

Before running Terraform locally or in CI, make sure AWS credentials are configured for the correct account.

### Local machine setup

Install and configure the AWS CLI:

```bash
aws --version
aws configure --profile recipehub
```

Then use:

```bash
export AWS_PROFILE=recipehub
aws sts get-caller-identity
```

This prints your AWS account ID, ARN, and user identity. The Terraform code reads the current AWS caller with `data "aws_caller_identity" "current""`, so you do not have to hardcode the account ID in the project files.

Create a local `terraform.tfvars` file in `recipes-hub/infra/environments/staging/` with values such as:

```hcl
aws_region = "ap-southeast-1"
project_name = "recipe-hub"
environment = "staging"
cluster_name = "recipe-hub"
application_domain = "staging.recipe-hub.xyz"
production_domain = "recipe-hub.xyz"
certificate_domain = "*.recipe-hub.xyz"
route53_zone_id = "Z09536343I9KVJISP0GRP"
github_repository = "hoacangio/he-thong-phat-hien-vuln-tu-dong"
state_bucket_name = "YOUR_BOOTSTRAP_BUCKET_NAME"
lock_table_name = "recipe-hub-terraform-locks"
db_name = "recipehub"
db_username = "recipehub"
db_password = "CHANGE_ME"
```

Keep `db_password` out of version control. Prefer a local untracked `.tfvars` file or environment variables.

### GitHub Actions setup

This repo is set up for GitHub OIDC instead of storing long-lived AWS secret keys in GitHub.

1. Create an IAM role in AWS for GitHub Actions and set its ARN as `AWS_DEPLOY_ROLE_ARN`. This is the Terraform provisioning role, so it must be permitted to create and manage the resources in `infra/environments/staging` (VPC/EC2, EKS, IAM including OIDC providers and `iam:PassRole`, RDS, ECR, S3, and DynamoDB). For the initial deployment, attach `AdministratorAccess` to this dedicated role and restrict its GitHub OIDC trust policy to this repository and protected deployment environment. Do not use the limited runtime role created by `k8s/iam` to bootstrap the same infrastructure.

    Alternatively, an AWS administrator can attach the included temporary provisioning policy to the existing OIDC role (replace `GitHubActions` if your role has a different name):

    ```bash
    aws iam put-role-policy \
       --role-name GitHubActions \
       --policy-name TerraformInitialProvisioning \
       --policy-document file://recipes-hub/infra/bootstrap/github-actions-provisioning-policy.json
    ```

   The policy grants the required VPC, ACM, ECR, EKS, RDS, state-storage, and IAM management actions. Its `iam:PassRole` permission is limited to the staging and production EKS cluster and node-group roles, and only when passed to EKS.
2. Configure the trust relationship to use `https://token.actions.githubusercontent.com`.
3. Restrict the subject to your repository, for example:

```hcl
"repo:hoacangio/he-thong-phat-hien-vuln-tu-dong:*"
```

4. After the infrastructure exists, the `k8s/iam` module creates the limited runtime role used for ECR push, EKS describe, S3 state access, and DynamoDB lock access. It cannot provision the infrastructure that creates it.

### Recovering an existing GitHub OIDC provider

An AWS account can contain only one IAM provider for `https://token.actions.githubusercontent.com`. If Terraform reports `EntityAlreadyExists`, import the existing provider into the staging state instead of creating a duplicate. Run this once after initializing the remote backend, replacing the account ID:

```bash
terraform -chdir=recipes-hub/infra/environments/staging import \
   'module.github_actions_role.aws_iam_openid_connect_provider.github_actions' \
   'arn:aws:iam::ACCOUNT_ID:oidc-provider/token.actions.githubusercontent.com'
```

Confirm the imported provider's client ID and thumbprint match the Terraform plan before applying.

### AWS service version constraints

- EKS permits only one Kubernetes minor-version upgrade per update. For a cluster at `1.31`, apply `1.32`, then `1.33`, and so on; it cannot jump directly to `1.36`. Keep `modules/eks/variables.tf` at the deployed version until each intermediate apply completes.
- RDS PostgreSQL minor versions vary by region and are retired over time. Before creating or changing the instance, query the configured region and use one returned version in `modules/rds/main.tf`:

   ```bash
   aws rds describe-db-engine-versions \
      --region ap-southeast-1 \
      --engine postgres \
      --query 'DBEngineVersions[?starts_with(EngineVersion, `16.`)].EngineVersion' \
      --output text
   ```

Terraform security-group rules that use `ip_protocol = "-1"` must omit both `from_port` and `to_port`; AWS rejects an all-protocol rule with a port range.

Use the following GitHub workflow pattern (configured in [.github/workflows/ci.yml](../../.github/workflows/ci.yml)):

```yaml
permissions:
  id-token: write
  contents: read

steps:
  - uses: actions/checkout@v4

  - name: Configure AWS credentials
    uses: aws-actions/configure-aws-credentials@v4
    with:
      role-to-assume: ${{ secrets.AWS_DEPLOY_ROLE_ARN }}
      aws-region: ${{ vars.AWS_REGION || 'ap-southeast-1' }}

  - name: Terraform init
    run: |
      terraform -chdir=recipes-hub/infra/environments/staging init \
        -backend-config="bucket=${{ vars.TF_STATE_BUCKET }}" \
      -backend-config="region=${{ vars.AWS_REGION || 'ap-southeast-1' }}" \
        -backend-config="dynamodb_table=${{ vars.TF_LOCK_TABLE || 'recipe-hub-terraform-locks' }}" \
        -backend-config="key=staging/terraform.tfstate" \
        -backend-config="encrypt=true"

  - name: Terraform plan
    run: terraform -chdir=recipes-hub/infra/environments/staging plan -var="db_password=${{ secrets.DB_PASSWORD }}"
```

### Required GitHub Settings

To enable the Terraform stages in the pipeline, configure the following values in your GitHub repository:

#### GitHub Secrets (`Settings -> Secrets and variables -> Actions -> Secrets`)
1. **`AWS_DEPLOY_ROLE_ARN`**: The ARN of the IAM Role created above (e.g., `arn:aws:iam::408602712592:role/recipe-hub-staging-github-actions`).
2. **`DB_PASSWORD`**: The master database password for the staging PostgreSQL cluster.
3. **`SNYK_TOKEN`** (Optional): Token for security scanning if using Snyk.

#### GitHub Variables (`Settings -> Secrets and variables -> Actions -> Variables`)
1. **`AWS_CONFIGURED`**: Set to `true` to activate the `terraform-plan` and AWS integration steps.
2. **`AWS_REGION`**: The target AWS region (e.g., `ap-southeast-1`).
3. **`TF_STATE_BUCKET`**: Name of your S3 state bucket created in the bootstrap step (e.g., `recipe-hub-terraform-state-20260831024623971900000001`).
4. **`TF_LOCK_TABLE`**: Name of your DynamoDB lock table (e.g., `recipe-hub-terraform-locks`).
5. **`SNYK_CONFIGURED`**: Set to `true` if you want Snyk dependency and code scans to run in CI.

This matches the OIDC configuration in `recipes-hub/infra/k8s/iam/github-actions-role.tf` and the `terraform plan` requirement from the project CI specification.

## 4. Install Helm charts and apply Kubernetes manifests

Apply the cluster add-ons in this order after your kubeconfig targets the new EKS cluster:

1. **Namespaces**
   ```bash
   kubectl apply -f recipes-hub/infra/k8s/namespaces.yaml
   ```
2. **AWS Load Balancer Controller**
   ```bash
   helm repo add eks https://aws.github.io/eks-charts
   helm upgrade --install aws-load-balancer-controller eks/aws-load-balancer-controller              --namespace ingress-system              -f recipes-hub/infra/k8s/helm-values/aws-load-balancer-controller.yaml
   ```
3. **kube-prometheus-stack**
   ```bash
   helm repo add prometheus-community https://prometheus-community.github.io/helm-charts
   helm upgrade --install kube-prometheus-stack prometheus-community/kube-prometheus-stack              --namespace monitoring              -f recipes-hub/infra/k8s/helm-values/kube-prometheus-stack.yaml
   ```
4. **Shared ingress and application workloads**
   ```bash
   kubectl apply -f recipes-hub/infra/k8s/ingress.yaml
   kubectl apply -f recipes-hub/infra/k8s/deployments.yaml
   ```
5. **Optional Flagger canary rollout**
   ```bash
   helm repo add flagger https://flagger.app
   helm upgrade --install flagger flagger/flagger              --namespace ingress-system              -f recipes-hub/infra/k8s/helm-values/flagger.yaml
   kubectl apply -f recipes-hub/infra/k8s/frontend-canary.yaml
   kubectl apply -f recipes-hub/infra/k8s/backend-canary.yaml
   ```

The direct deployment path requires the ingress and application workload manifests. Install Flagger and the canary definitions only when progressively rolling out a release. The canary manifests assume frontend and backend Deployments/Services already exist in `demo-frontend` and `demo-backend`.

## 5. View pods and debug deployments

Both environments deploy the frontend to `demo-frontend` and the backend to `demo-backend`. Point `kubectl` at the intended EKS cluster before running application commands:

```bash
# Staging
aws eks update-kubeconfig --profile recipehub --region ap-southeast-1 --name recipe-hub

# Production
aws eks update-kubeconfig --profile recipehub --region ap-southeast-1 --name recipe-hub-production
```

### "You must be logged in to the server" errors

`kubectl` authenticates by exchanging your AWS credentials for a token (`aws eks get-token`), but the EKS control plane only authorizes IAM principals that have an access entry on the cluster (or that were the principal running `terraform apply`, which is automatically granted admin access via `bootstrap_cluster_creator_admin_permissions`). Since Terraform usually applies via the GitHub Actions role in CI, a local IAM user/profile is not authorized by default, even with valid AWS credentials.

1. Confirm your AWS credentials are valid: `AWS_PROFILE=recipehub aws sts get-caller-identity`.
2. If valid but `kubectl` still reports the credentials error, your IAM principal has no EKS access entry. Add its ARN to the `cluster_admin_arns` list (via `-var` or `terraform.tfvars`) for the affected environment and apply — using a principal that already has cluster access (e.g. the CI role or an existing admin) — to grant it `AmazonEKSClusterAdminPolicy`:

   ```bash
    export AWS_PROFILE=recipehub
   terraform -chdir=recipes-hub/infra/environments/staging apply \
     -var='db_password=CHANGE_ME' \
     -var='state_bucket_name=REPLACE_WITH_BOOTSTRAP_BUCKET_NAME' \
     -var='cluster_admin_arns=["arn:aws:iam::408602712592:user/lenovo_xiaoxin_wsl_cli"]'
   ```
3. Re-run `aws eks update-kubeconfig` and retry `kubectl get pods`.

To view production pods, run:

```bash
kubectl -n demo-frontend get pods -o wide
kubectl -n demo-backend get pods -o wide
# Or inspect every namespace in the production cluster:
kubectl get pods --all-namespaces -o wide
```

For staging troubleshooting, first select the staging cluster, then inspect the workload, rollout, logs, and recent events:

```bash
aws eks update-kubeconfig --profile recipehub --region ap-southeast-1 --name recipe-hub

kubectl -n demo-frontend get pods,deployments,services -o wide
kubectl -n demo-backend get pods,deployments,services -o wide
kubectl -n demo-frontend rollout status deployment/frontend
kubectl -n demo-backend rollout status deployment/backend

kubectl -n demo-frontend logs deployment/frontend --all-containers --tail=100
kubectl -n demo-backend logs deployment/backend --all-containers --tail=100
kubectl -n demo-backend get events --sort-by=.lastTimestamp
kubectl get ingress --all-namespaces
```

For a failing pod, use `kubectl -n <namespace> describe pod <pod-name>` to view image pull, scheduling, and readiness-probe failures. Add `--previous` to `kubectl logs` when diagnosing a restarted container.

## 6. Ordered teardown

Use the manual [Destroy infrastructure workflow](../../.github/workflows/infra-destroy.yml) to remove a disposable environment. Select the environment, type its required confirmation (`DESTROY-STAGING` or `DESTROY-PRODUCTION`), and leave bootstrap destruction disabled unless every environment using the shared state bucket has already been destroyed.

The workflow performs teardown in this order:

1. Initialize the selected environment's remote state.
2. Configure kubeconfig from the EKS cluster output.
3. Delete all Ingress objects and the `demo-frontend`/`demo-backend` namespaces, then wait for their Kubernetes-managed ALBs to disappear.
4. Run `terraform destroy` for the selected environment.
5. Only when explicitly enabled, verify the shared state bucket is completely empty and destroy the bootstrap S3 bucket and DynamoDB lock table.

Bootstrap destruction requires the additional `DESTROY-BOOTSTRAP` confirmation. It is intentionally refused while any state object or version remains, protecting state for other environments.
