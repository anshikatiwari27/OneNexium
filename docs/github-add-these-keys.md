# Add these on GitHub (one-time)

Keys were generated on the **EC2 `ubuntu`** user (`2026-04-11`). After you finish, you can delete this file from the repo if you prefer not to store public key text in git.

## 1. Allow `git push` / `git pull` from this server

**Repo:** `https://github.com/onenexium/Onenexium_platform`

**Option A — Deploy key (recommended for the server only)**  
1. GitHub → **onenexium / Onenexium_platform** → **Settings → Deploy keys → Add deploy key**  
2. Title: `EC2 ubuntu (git read/write)`  
3. Key: paste the **entire line** below (starts with `ssh-ed25519`).  
4. Enable **Allow write access**.

```
ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIPfPLIyMU3JrqxDe8qOlF/jj2zJhY/IW0PcoZ2FXflFk ec2-ubuntu-onenexium-git
```

**Option B — Personal SSH key**  
Add the same line under your **user** → **Settings → SSH and GPG keys** if you prefer account-level access.

---

## 2. GitHub Actions → deploy to this EC2 (SSH)

### A. Environment `production`

1. Repo → **Settings → Environments** → **Create** environment named **`production`** (exact name).

### B. Secrets (environment `production`)

| Name | What to paste |
|------|----------------|
| `DEPLOY_HOST` | This instance’s **public IPv4** or **public DNS** (from AWS EC2 console). |
| `DEPLOY_USER` | `ubuntu` |
| `DEPLOY_SSH_PRIVATE_KEY` | **Full private key** from the server (see below). |

**Private key for `DEPLOY_SSH_PRIVATE_KEY`:** on the instance run:

```bash
sudo cat /home/ubuntu/.ssh/gha_deploy_ed25519
```

Copy **everything**, including the lines:

`-----BEGIN OPENSSH PRIVATE KEY-----`  
…  
`-----END OPENSSH PRIVATE KEY-----`

Paste into the secret. **Never commit this file or paste it into the repo.**

The matching **public** key is already in `/home/ubuntu/.ssh/authorized_keys` for `ubuntu`.

### C. Variables (repository or `production` environment)

| Name | Value |
|------|--------|
| `DEPLOY_APP_PATH` | `/home/ubuntu/onenexium_platform` |
| `DEPLOY_POST_BUILD` | Your restart command, e.g. `pm2 reload all --update-env` or a specific app name (optional). |

---

## 3. After step 1 — test on the server

```bash
sudo -u ubuntu ssh -T git@github.com
```

Expect: `Hi onenexium/...! You've successfully authenticated...`

Then push:

```bash
cd /home/ubuntu/onenexium_platform
sudo -u ubuntu git push origin main
```

`origin` is set to: `git@github.com:onenexium/Onenexium_platform.git` (same repo as HTTPS).

---

## 4. Security notes

- Rotate keys if this document or the private key ever leaks.  
- Restrict SSH (port 22) in the security group if you can; GitHub Actions needs SSH reachability from its runners unless you switch to SSM.
