# GitHub Actions (CI/CD)

**First-time setup (this EC2 ↔ GitHub, SSH keys, deploy secrets):** see [`github-and-ec2-setup.md`](./github-and-ec2-setup.md).

## CI (`/.github/workflows/ci.yml`)

Runs on **every pull request** and on **push to `main` or `master`**:

| Job | Required | Steps |
|-----|----------|--------|
| **drizzle migrate (CI Postgres)** | Yes (same workflow success gate as verify) | Ephemeral Postgres 16 → `npm ci` → `npm run db:migrate` — validates committed migrations apply cleanly |
| **typecheck & build** | Yes (use this in branch protection) | `npm ci` → `npm run typecheck` → `npm run build` |
| **eslint (optional)** | No (`continue-on-error`) | `npm run lint` — fails today on legacy/shadcn issues; fix ESLint then make this job blocking |

Build-time env uses placeholder `NEXT_PUBLIC_*` values so the app compiles without your real `.env` or Secrets Manager. Production still uses EC2 env / AWS SM as today.

**Branch protection (recommended):** require **`CI / typecheck & build`** to pass before merging to `main`.

## Deploy (`/.github/workflows/deploy-ec2.yml`)

**Automatic:** after workflow **CI** completes **successfully** on a **`push`** to **`main`** or **`master`**, this workflow runs and deploys the **same commit** (`head_sha`) to EC2.

**Manual:** `Actions` → `Deploy (EC2)` → `Run workflow` (pick branch).

Configure:

| Kind | Name | Purpose |
|------|------|--------|
| Variable (repo) | `DEPLOY_APP_PATH` | Absolute path to the git checkout on the server |
| Variable (repo or env) | `DEPLOY_POST_BUILD` | One line after build, e.g. `pm2 reload myapp --update-env` |
| Secret (environment `production`) | `DEPLOY_HOST` | SSH host |
| Secret (environment `production`) | `DEPLOY_USER` | SSH user |
| Secret (environment `production`) | `DEPLOY_SSH_PRIVATE_KEY` | Private key (PEM) |

Create a GitHub **Environment** named `production` to scope secrets and optional approval gates.

### Database migrations on deploy

After `npm run build`, the SSH script runs **`bash scripts/deploy-migrate.sh`**, which:

1. Uses **`DATABASE_URL`** if it is already set in the shell environment for the deploy user, or
2. Otherwise uses **`scripts/drizzle-with-sm.sh migrate`** when the AWS CLI is installed and **`aws sts get-caller-identity`** succeeds (typical EC2 instance role reading `…/DATABASE_URL` from Secrets Manager).

If neither applies, the deploy **fails** until you configure one of those paths. You can still run `npm run db:migrate` manually on the server for one-off fixes.

### Server prerequisites

- Node 20+ and `npm` on the server (match `.nvmrc`).
- Repo on disk with `git remote` able to `fetch` this GitHub repo (deploy key read-only, or cached credentials).
- **`DATABASE_URL` for migrations** (env for the SSH session) **or** IAM + AWS CLI + Secrets Manager secret for `DATABASE_URL` (see `scripts/drizzle-with-sm.sh`).
- `NEXT_PUBLIC_SITE_URL`, `AUTH_URL`, DB, OAuth, etc. remain on the instance or in SM per your existing ops docs.

### Safer evolution

- Replace SSH deploy with **OIDC → AWS** + **SSM Run Command** or **CodeDeploy** when you outgrow shell deploys.
- Add a **staging** environment and duplicate the workflow with different variables.
