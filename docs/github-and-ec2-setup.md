# Connect GitHub ↔ this EC2 instance (git push/pull + CI/CD deploy)

## How the pieces fit together

| Piece | Where it runs | What it does |
|--------|----------------|--------------|
| **CI** (`ci.yml`) | **GitHub’s servers** (not your EC2) | On every push/PR: install deps, typecheck, build. **No EC2 setup required** for CI. |
| **Your commits** | Your laptop **or** this instance | `git push` → GitHub → triggers CI. |
| **Deploy** (`deploy-ec2.yml`) | GitHub runner **SSHs into this EC2** | Runs `git fetch`, `npm ci`, `npm run build`, then your `pm2`/systemd command. |

So: **connecting “GitHub to the instance”** means (1) **git remote + auth** on the instance for pull/push, and (2) **SSH from GitHub Actions into the instance** for deploy.

---

## Part A — Git on this instance (commit & push)

Run on the instance (replace paths/user if different).

### 1. Install git (if needed)

```bash
sudo apt update && sudo apt install -y git
```

### 2. Identity for commits

```bash
git config --global user.name "Your Name"
git config --global user.email "you@example.com"
```

### 3. SSH key for GitHub (recommended)

```bash
ssh-keygen -t ed25519 -C "ec2-onenexium" -f ~/.ssh/id_ed25519_github -N ""
chmod 600 ~/.ssh/id_ed25519_github
```

Show the **public** key and copy it:

```bash
cat ~/.ssh/id_ed25519_github.pub
```

**Add it to GitHub**

- **Option A — Your user (push any repo your account can access):**  
  GitHub → **Settings → SSH and GPG keys → New SSH key** → paste.

- **Option B — Deploy key (this repo only):**  
  Repo → **Settings → Deploy keys → Add deploy key** → paste.  
  Turn **Allow write access** on only if this instance must `git push` to that repo.

### 4. Use this key for github.com

`~/.ssh/config`:

```
Host github.com
  HostName github.com
  User git
  IdentityFile ~/.ssh/id_ed25519_github
  IdentitiesOnly yes
```

```bash
chmod 600 ~/.ssh/config
```

Test:

```bash
ssh -T git@github.com
```

You should see: *Hi username! You've successfully authenticated…*

### 5. Clone or fix `origin`

**New clone:**

```bash
cd ~
git clone git@github.com:YOUR_ORG/onenexium_platform.git
cd onenexium_platform
```

**Existing folder** (already has code):

```bash
cd /path/to/onenexium_platform
git remote -v
# If missing or wrong:
git remote add origin git@github.com:YOUR_ORG/onenexium_platform.git
# or
git remote set-url origin git@github.com:YOUR_ORG/onenexium_platform.git
```

### 6. Push a branch

```bash
git checkout -b main   # or your default branch name
git add .
git commit -m "chore: connect repo"
git push -u origin main
```

If the repo was created empty on GitHub, you may need `git push -u origin main` after first commit.

**HTTPS + PAT (alternative):** use `https://github.com/ORG/REPO.git` and a [fine-grained or classic PAT](https://github.com/settings/tokens) as the password when prompted; less ideal on shared servers than SSH.

---

## Part B — Let GitHub Actions deploy **into** this instance (SSH)

This uses a **second** key pair: **private key** stored only in GitHub **Secrets**; **public key** on the instance in `authorized_keys`.

### 1. Create a deploy key (on your laptop or the instance)

```bash
ssh-keygen -t ed25519 -C "github-actions-deploy" -f ./gha_deploy_ed25519 -N ""
```

- **Never** commit `gha_deploy_ed25519` (private) to the repo.

### 2. Install the **public** key on this instance

As the user that will run deploy (e.g. `ubuntu`):

```bash
mkdir -p ~/.ssh
chmod 700 ~/.ssh
cat >> ~/.ssh/authorized_keys << 'EOF'
(paste contents of gha_deploy_ed25519.pub here, one line)
EOF
chmod 600 ~/.ssh/authorized_keys
```

### 3. SSH server and firewall

- **sshd** must allow public-key auth (default on Ubuntu).
- **Security group / firewall:** allow **TCP 22** to this instance from the internet **or** from your IP only.  
  GitHub-hosted runners use **many IPs**; people often allow `0.0.0.0/0` on :22 and rely on **key-only** login (no password). Tighter options: **AWS SSM** instead of SSH, or a **self-hosted runner** on EC2 (advanced).

### 4. Confirm login with the deploy private key

From your laptop:

```bash
ssh -i gha_deploy_ed25519 ubuntu@YOUR_EC2_PUBLIC_IP
```

### 5. Configure GitHub repo

1. **Settings → Environments → New environment** → name: **`production`** (must match the workflow).

2. **Environment `production` → Environment secrets**

   | Secret | Value |
   |--------|--------|
   | `DEPLOY_HOST` | Public DNS or IP of this instance |
   | `DEPLOY_USER` | e.g. `ubuntu` |
   | `DEPLOY_SSH_PRIVATE_KEY` | Full contents of **`gha_deploy_ed25519`** (private file), including `BEGIN`/`END` lines |

3. **Variables** (repo **Variables** tab or **Environment** variables — both work in `vars` context when the job uses `production`):

   | Variable | Example |
   |----------|---------|
   | `DEPLOY_APP_PATH` | `/home/ubuntu/onenexium_platform` (absolute path to the **git clone** on EC2) |
   | `DEPLOY_POST_BUILD` | e.g. `pm2 reload onenexium --update-env` (one line; optional but usual) |

4. **On the instance**, that directory must be a git repo whose `origin` can **`git fetch`** from GitHub:

   - **Deploy key (read-only)** on the repo is enough for `fetch`/`checkout`, **or**
   - Use the same SSH key as in Part A if it has read access.

   Test on the server:

   ```bash
   cd "$DEPLOY_APP_PATH"
   git fetch origin
   ```

### 6. Run deploy

**Actions → Deploy (EC2) → Run workflow** → choose branch (e.g. `main`) → **Run workflow**.

---

## Part C — CI only (no EC2)

After code is on GitHub, **CI runs automatically** on push/PR. You only need:

- Default branch named **`main`** or **`master`** (or edit `.github/workflows/ci.yml` to match your branch).

No EC2 configuration is required for CI.

---

## Checklist

- [ ] Instance: SSH key added to GitHub; `ssh -T git@github.com` works.
- [ ] Instance: repo cloned or `origin` set; `git push` works.
- [ ] GitHub: **Actions** enabled; CI workflow green on `main`.
- [ ] EC2: deploy public key in `authorized_keys`; `DEPLOY_*` secrets/vars set; `DEPLOY_APP_PATH` matches clone path.
- [ ] EC2: Node 20, `npm`, and production env / PM2 (or your `DEPLOY_POST_BUILD`) as in your ops docs.

---

## Common problems

| Symptom | Fix |
|---------|-----|
| `Permission denied (publickey)` to GitHub | Fix `~/.ssh/config` and deploy key on GitHub (user key or deploy key with read access). |
| `Permission denied` from Actions to EC2 | Wrong `DEPLOY_SSH_PRIVATE_KEY`, wrong user, or security group blocks port 22. |
| Deploy: `git fetch` fails on server | Repo on disk has no `origin`, or deploy key cannot read the repo. |
| CI never runs | Workflow file not on default branch, or Actions disabled for the repo. |
