# Local Development Setup Guide

Complete guide for setting up the Onenexium Platform on your local machine. This guide covers everything from prerequisites to running the full stack locally.

---

## Table of Contents

1. [Prerequisites](#1-prerequisites)
2. [Clone the Repository](#2-clone-the-repository)
3. [Docker Setup (PostgreSQL + Redis)](#3-docker-setup-postgresql--redis)
4. [Platform Setup (Next.js)](#4-platform-setup-nextjs)
5. [AI Core Setup (Python/FastAPI)](#5-ai-core-setup-pythonfastapi)
6. [Environment Variables Reference](#6-environment-variables-reference)
7. [Database Management](#7-database-management)
8. [Running the Application](#8-running-the-application)
9. [Development Workflow (Git + CI/CD)](#9-development-workflow-git--cicd)
10. [Troubleshooting](#10-troubleshooting)

---

## 1. Prerequisites

Install the following on your local machine before starting:

| Tool | Version | Purpose | Install Link |
|------|---------|---------|-------------|
| **Node.js** | >= 20.9.0 | Next.js platform runtime | https://nodejs.org/ (use LTS) |
| **npm** | >= 10.x | Package manager (comes with Node.js) | Included with Node.js |
| **Python** | >= 3.10 | AI Core runtime | https://www.python.org/downloads/ |
| **Docker Desktop** | Latest | Runs PostgreSQL + Redis locally | https://www.docker.com/products/docker-desktop/ |
| **Git** | Latest | Version control | https://git-scm.com/downloads |

### Verify installations

```bash
node -v          # should print v20.x.x or higher
npm -v           # should print 10.x.x or higher
python3 --version # should print 3.10.x or higher
docker --version  # should print Docker version 2x.x.x
git --version     # should print git version 2.x.x
```

---

## 2. Clone the Repository

```bash
# Clone the platform
git clone git@github.com:<org>/onenexium_platform.git
cd onenexium_platform

# Clone the AI Core (sibling directory)
cd ..
git clone git@github.com:<org>/onenexium-ai-core.git
cd onenexium_platform
```

> **Note:** Ask the team lead for GitHub repository access. You'll need a GitHub account added as a collaborator.

Your directory structure should look like:

```
~/projects/
  onenexium_platform/     # Next.js platform (this repo)
  onenexium-ai-core/      # Python FastAPI AI service
```

---

## 3. Docker Setup (PostgreSQL + Redis)

Docker runs **only the infrastructure services** (database + cache) locally. The application code (Next.js + AI Core) runs natively on your machine for hot reload and debugging.

### 3.1 Create the Docker Compose file

Create a file called `docker-compose.yml` in the **platform root** directory:

```yaml
# Local development only — NOT committed to git.
# Provides PostgreSQL and Redis for the Onenexium platform.

services:
  postgres:
    image: postgres:16-alpine
    container_name: onenexium-postgres
    environment:
      POSTGRES_USER: onenexium
      POSTGRES_PASSWORD: onenexium
      POSTGRES_DB: onenexium_dev
    ports:
      - "5432:5432"
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U onenexium -d onenexium_dev"]
      interval: 5s
      timeout: 5s
      retries: 10

  redis:
    image: redis:7-alpine
    container_name: onenexium-redis
    ports:
      - "6379:6379"
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 5s
      timeout: 3s
      retries: 10

volumes:
  pgdata:
```

> **Important:** This file is already in `.gitignore` (`docker-compose.yml` is not tracked). It will **not** be pushed to GitHub and will **not** affect the production deployment.

### 3.2 Start the services

```bash
docker compose up -d
```

### 3.3 Verify the services are running

```bash
# Check containers
docker compose ps

# Test PostgreSQL connection
docker exec onenexium-postgres pg_isready -U onenexium -d onenexium_dev

# Test Redis connection
docker exec onenexium-redis redis-cli ping
# Should print: PONG
```

### 3.4 Stopping and managing Docker

```bash
# Stop services (data is preserved in the volume)
docker compose down

# Stop AND delete all data (fresh start)
docker compose down -v

# View logs
docker compose logs postgres
docker compose logs redis
```

---

## 4. Platform Setup (Next.js)

### 4.1 Install dependencies

```bash
cd onenexium_platform
npm install
```

### 4.2 Create your local environment file

Copy the example and fill in the values:

```bash
cp .env.development.example .env
```

Open `.env` and set these values:

```env
NODE_ENV=development

# App URLs
NEXT_PUBLIC_SITE_URL=http://localhost:3000
NEXT_PUBLIC_APP_NAME=OneNexium (Dev)

# Disable AWS Secrets Manager — use local .env values instead
AWS_SECRETS_BOOTSTRAP=0

# Local PostgreSQL (from Docker)
DATABASE_URL=postgresql://onenexium:onenexium@localhost:5432/onenexium_dev

# Local Redis (from Docker) — optional, app works without it
REDIS_URL=redis://localhost:6379

# Auth.js secret — generate one with: openssl rand -base64 32
AUTH_SECRET=<paste-your-generated-secret-here>

# Auth URL
AUTH_URL=http://localhost:3000

# Google OAuth (ask team lead for dev credentials)
AUTH_GOOGLE_ID=<dev-google-client-id>
AUTH_GOOGLE_SECRET=<dev-google-client-secret>

# Admin access — your email (comma-separated for multiple)
AUTH_ADMIN_EMAILS=your.email@example.com

# Tenant site URLs (for preview thumbnails)
NEXT_PUBLIC_APPS_DOMAIN=sites.onenexium.com
APPS_DOMAIN=sites.onenexium.com

# AI Core connection (local)
MCP_BASE_URL=http://localhost:8100
MCP_AUTH_TOKEN=<ask-team-lead-for-shared-dev-token>

# Anthropic API key (ask team lead for dev key)
ANTHROPIC_API_KEY=<dev-anthropic-api-key>
```

> **Important:** The `.env` file is in `.gitignore` and will **never** be pushed to GitHub.

### 4.3 Generate AUTH_SECRET

Run this command and paste the output into your `.env`:

```bash
openssl rand -base64 32
```

### 4.4 Push the database schema

This creates all the tables in your local PostgreSQL:

```bash
npm run db:push
```

You should see output listing all the tables being created. If you see errors, check that Docker PostgreSQL is running and the `DATABASE_URL` is correct.

### 4.5 Seed initial data (optional)

```bash
# Create an admin user
npm run db:seed-admin

# Seed blog posts (if needed)
npm run db:seed-blog
```

### 4.6 Run the type checker

Verify everything compiles:

```bash
npm run typecheck
```

---

## 5. AI Core Setup (Python/FastAPI)

The AI Core is a separate Python service that handles AI operations (project building, deployment, MCP tools). It runs alongside the platform.

### 5.1 Set up Python virtual environment

```bash
cd ../onenexium-ai-core

# Create virtual environment
python3 -m venv venv

# Activate it
source venv/bin/activate   # Linux/macOS
# or
.\venv\Scripts\activate    # Windows (PowerShell)

# Install dependencies
pip install -r requirements.txt
```

### 5.2 Create AI Core environment file

Create a `.env` file in the `onenexium-ai-core/` directory:

```env
# Anthropic API key (same as platform or separate dev key)
ANTHROPIC_API_KEY=<dev-anthropic-api-key>

# Model to use
ANTHROPIC_MODEL=claude-3-5-sonnet-20241022

# AWS region
AWS_REGION=ap-south-1

# MCP auth token (must match the platform's MCP_AUTH_TOKEN)
MCP_AUTH_TOKEN=<same-token-as-platform-env>

# Local database (same as platform)
DATABASE_URL=postgresql://onenexium:onenexium@localhost:5432/onenexium_dev

# Tenant domain
APPS_DOMAIN=sites.onenexium.com
```

> **Note:** For local development, you do NOT need the AWS deployment variables (ECS_CLUSTER, ALB_HTTPS_LISTENER_ARN, CODEBUILD_PROJECT, etc.). Those are production-only. The AI Core will run but deployment-related tools will return errors — this is expected and fine for local development.

### 5.3 Run the AI Core

```bash
# Make sure venv is activated
source venv/bin/activate

# Start the server
uvicorn mcp_server:app --host 0.0.0.0 --port 8100 --reload
```

The `--reload` flag enables auto-restart on code changes (like Next.js hot reload).

---

## 6. Environment Variables Reference

### What each category does

| Category | Variables | Local Source | Production Source |
|----------|-----------|-------------|-------------------|
| **App Identity** | `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_APP_NAME` | `.env` file | `.env` on EC2 |
| **Database** | `DATABASE_URL` | `.env` → local Docker PostgreSQL | AWS Secrets Manager → RDS |
| **Cache** | `REDIS_URL` | `.env` → local Docker Redis | AWS Secrets Manager → ElastiCache |
| **Auth** | `AUTH_SECRET`, `AUTH_GOOGLE_ID/SECRET` | `.env` file | AWS Secrets Manager |
| **AI** | `ANTHROPIC_API_KEY`, `MCP_BASE_URL` | `.env` file | AWS Secrets Manager |
| **AWS Services** | `AWS_S3_BUCKET`, `AWS_SES_*`, `ECR_*` | Not needed locally | AWS Secrets Manager + IAM role |
| **Tenant Sites** | `APPS_DOMAIN`, `NEXT_PUBLIC_APPS_DOMAIN` | `.env` file | AWS Secrets Manager + `.env` |

### Key variable: `AWS_SECRETS_BOOTSTRAP`

This is the switch between local and production mode:

- **`AWS_SECRETS_BOOTSTRAP=0`** (local): All secrets come from your `.env` file. No AWS credentials needed.
- **`AWS_SECRETS_BOOTSTRAP=1`** or unset (production): Secrets are loaded from AWS Secrets Manager on server boot. The EC2 instance's IAM role handles authentication.

---

## 7. Database Management

### Common Drizzle commands

All database commands use the `DATABASE_URL` from your `.env`:

```bash
# Push current schema to database (no migration files — direct sync)
npm run db:push

# Run committed migration files (used in CI/CD)
npm run db:migrate

# Generate a new migration after schema changes
npm run db:generate

# Open Drizzle Studio (visual DB browser at https://local.drizzle.studio)
npm run db:studio
```

### Schema location

The database schema is defined in:

```
onenexium_platform/server/db/schema.ts
```

Migration files are in:

```
onenexium_platform/drizzle/migrations/
```

### Resetting your local database

If you need a completely fresh database:

```bash
# Stop Docker, delete volumes, restart
docker compose down -v
docker compose up -d

# Re-push the schema
npm run db:push

# Re-seed if needed
npm run db:seed-admin
```

### Connecting to local PostgreSQL directly

```bash
# Via Docker
docker exec -it onenexium-postgres psql -U onenexium -d onenexium_dev

# Or if you have psql installed locally
psql postgresql://onenexium:onenexium@localhost:5432/onenexium_dev
```

---

## 8. Running the Application

### Start everything (3 terminals)

**Terminal 1 — Docker services** (run once, stays in background):

```bash
cd onenexium_platform
docker compose up -d
```

**Terminal 2 — Platform (Next.js)**:

```bash
cd onenexium_platform
npm run dev
```

The platform will be available at **http://localhost:3000**.

**Terminal 3 — AI Core (FastAPI)** (optional — only needed for AI features):

```bash
cd onenexium-ai-core
source venv/bin/activate
uvicorn mcp_server:app --host 0.0.0.0 --port 8100 --reload
```

The AI Core will be available at **http://localhost:8100**.

### What works without AI Core running

Most of the platform works without the AI Core:
- User auth, workspace management, project CRUD
- Admin panel, blog, forms system
- Template gallery, settings

What requires AI Core:
- AI chat / project builder
- Site deployment tools
- MCP tool calls

### Verifying everything works

1. Open http://localhost:3000 — you should see the landing page
2. Sign in with Google OAuth (using the dev OAuth credentials)
3. Create a workspace and a project
4. If AI Core is running, try the AI chat in the project editor

---

## 9. Development Workflow (Git + CI/CD)

### Branch strategy

```
main (production)
  └── feature/your-feature-name (your work)
```

### Daily workflow

```bash
# 1. Make sure you're on main and up to date
git checkout main
git pull origin main

# 2. Create a feature branch
git checkout -b feature/your-feature-name

# 3. Make your changes, commit regularly
git add <files>
git commit -m "description of what you changed"

# 4. Push your branch
git push -u origin feature/your-feature-name

# 5. Create a Pull Request on GitHub
#    - CI runs automatically (typecheck + build + migration test)
#    - Wait for review and approval

# 6. After PR is approved and merged to main:
#    - Deploy workflow runs automatically
#    - Production EC2 is updated via SSH
```

### What CI checks automatically

When you open a PR or push to `main`, GitHub Actions runs:

| Check | Command | What it validates |
|-------|---------|------------------|
| **Type check** | `npm run typecheck` | No TypeScript errors |
| **Build** | `npm run build` | Next.js compiles successfully |
| **DB Migration** | Runs against ephemeral PostgreSQL | All migration SQL files apply cleanly |

### What happens on merge to main

The deploy workflow (`deploy-ec2.yml`) automatically:

1. SSHs into the production EC2
2. Pulls the latest code
3. Runs `npm ci` + `npm run build`
4. Runs database migrations
5. Restarts the PM2 processes

**You never need SSH access to production.** The CI/CD pipeline handles everything.

---

## 10. Troubleshooting

### Docker PostgreSQL won't start

```bash
# Check if port 5432 is already in use
lsof -i :5432

# If another PostgreSQL is running, stop it or change the port in docker-compose.yml:
#   ports:
#     - "5433:5432"
# Then update DATABASE_URL to use port 5433
```

### `npm run db:push` fails with connection error

```bash
# Verify Docker is running
docker compose ps

# Check PostgreSQL logs
docker compose logs postgres

# Test the connection string directly
docker exec onenexium-postgres pg_isready -U onenexium -d onenexium_dev
```

### `npm run dev` fails with env validation errors

The `@t3-oss/env-nextjs` library validates environment variables on startup. If you see validation errors:

1. Check that `.env` exists in the platform root
2. Ensure `NEXT_PUBLIC_SITE_URL` and `NEXT_PUBLIC_APP_NAME` are set (these are required)
3. Ensure `AWS_SECRETS_BOOTSTRAP=0` is set (prevents it from trying to reach AWS)

### Google OAuth redirect error

If you get a redirect URI mismatch from Google:

1. The dev Google OAuth app must have `http://localhost:3000/api/auth/callback/google` as an authorized redirect URI
2. Make sure `AUTH_URL=http://localhost:3000` is in your `.env`
3. Ask the team lead to add the redirect URI to the Google OAuth console

### AI Core connection refused

If the platform shows MCP connection errors:

1. Make sure the AI Core is running on port 8100
2. Check that `MCP_BASE_URL=http://localhost:8100` is in the platform `.env`
3. Check that `MCP_AUTH_TOKEN` matches in both `.env` files

### Port conflicts

| Service | Default Port | If conflicting |
|---------|-------------|----------------|
| Next.js | 3000 | `npm run dev -- -p 3001` |
| AI Core | 8100 | `uvicorn mcp_server:app --port 8101` |
| PostgreSQL | 5432 | Change in `docker-compose.yml` + `DATABASE_URL` |
| Redis | 6379 | Change in `docker-compose.yml` + `REDIS_URL` |

### Resetting everything from scratch

```bash
# Stop all Docker containers and delete data
docker compose down -v

# Remove node_modules
rm -rf node_modules

# Fresh install
npm install

# Restart Docker
docker compose up -d

# Push schema
npm run db:push

# Start dev server
npm run dev
```

---

## Quick Reference Card

```
Start:    docker compose up -d && npm run dev
Stop:     docker compose down && (Ctrl+C on npm run dev)
DB GUI:   npm run db:studio  →  https://local.drizzle.studio
Logs:     docker compose logs -f postgres
Reset DB: docker compose down -v && docker compose up -d && npm run db:push
Types:    npm run typecheck
Lint:     npm run lint
```

---

## Getting Credentials

Ask the **team lead** for these shared development credentials:

| Credential | Where to put it |
|-----------|-----------------|
| Google OAuth dev app (ID + Secret) | `AUTH_GOOGLE_ID` + `AUTH_GOOGLE_SECRET` in `.env` |
| Anthropic dev API key | `ANTHROPIC_API_KEY` in both `.env` files |
| MCP auth token | `MCP_AUTH_TOKEN` in both `.env` files |
| GitHub repo access | Your GitHub account needs collaborator access |
