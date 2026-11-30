# Deploying Oasis Resort Skardu on Hostinger Shared Hosting (Node.js Web App)

This project runs as a single Node.js process (`dist/server.mjs`) that serves both the Express REST API (`/api/*`, `/uploads/*`) and the compiled React/Vite frontend (`dist/`), including the Staff & Admin Portal at `/admin`.

---

## 1. Hostinger hPanel Settings (GitHub Deployment)

In **hPanel → Websites → Add Website → Node.js Web App → Import Git Repository**:

| Setting | Value |
| --- | --- |
| **Node.js Version** | **22 LTS** (`>=22.13.0`) or **24 LTS** *(Required for built-in `node:sqlite`)* |
| **Root Directory** | `/` (repository root) |
| **Build Command** | `npm run build` *(or `npm install && npm run build` if install is not automatic)* |
| **Start Command** | `npm start` *(runs `NODE_ENV=production node dist/server.mjs`)* |
| **Entry File** *(if requested)* | `dist/server.mjs` |
| **Output Directory** *(if requested)* | `dist` |
| **Port** | Automatically provided by Hostinger via `process.env.PORT` (server binds `0.0.0.0:$PORT`) |

> **Why Node 22.13+ / 24 LTS is required:** SQLite uses Node's built-in `node:sqlite` (`DatabaseSync`) via `backend/src/config/nodeSqliteDialect.js`, avoiding native `node-gyp` C++ compilation on shared hosting. Node 18 and Node 20 do not include `node:sqlite`.

---

## 2. Required Environment Variables in Hostinger

Configure these in **hPanel → Node.js Web App → Environment Variables** (never commit secrets to Git):

### Core & Security (Required)
- `NODE_ENV=production`
- `JWT_SECRET=<random-string-at-least-32-chars>` *(Required: server refuses to boot in production without a 32+ char secret; generate with `openssl rand -hex 32`)*
- `APP_URL=https://yourdomain.com`
- `SITE_URL=https://yourdomain.com`
- `ADMIN_URL=https://yourdomain.com/admin`
- `CORS_ORIGINS=https://yourdomain.com`
- `COOKIE_SAME_SITE=lax` *(Recommended on your custom domain; leave blank to auto-detect `none` + `Partitioned` over HTTPS)*

### Database & Persistent Storage (Choose Option A or Option B)

#### Option A — Recommended for Shared Hosting: Hostinger MySQL + Persistent Uploads/Backups
Hostinger shared/business plans include managed MySQL/MariaDB databases that never get overwritten by GitHub redeployments:
- `DB_DIALECT=mysql`
- `DB_HOST=127.0.0.1` *(or the MySQL host shown in hPanel → Databases)*
- `DB_PORT=3306`
- `DB_NAME=<your_hostinger_db_name>`
- `DB_USER=<your_hostinger_db_user>`
- `DB_PASSWORD=<your_hostinger_db_password>`
- `DATA_DIR=/home/<your-hostinger-user>/oasis-data` *(stores uploads & backups outside the deploy folder)*
- `ALLOW_LOCAL_UPLOADS=true` *(or configure S3/Cloudflare R2 below for object storage)*

#### Option B — SQLite on Persistent Disk Outside the Deploy Folder
If using SQLite on Hostinger, point `DATA_DIR` to a writable directory **outside** the Git deployment directory so pushes do not overwrite your database, uploads, or backups:
- `DB_DIALECT=sqlite`
- `DATA_DIR=/home/<your-hostinger-user>/oasis-data`
  - Resolves automatically to:
    - Database: `$DATA_DIR/oasis.sqlite` (override with `DB_STORAGE`)
    - Uploads: `$DATA_DIR/uploads` (override with `UPLOAD_DIR`)
    - Backups: `$DATA_DIR/backups` (override with `BACKUP_DIR`)
- `ALLOW_LOCAL_UPLOADS=true`

### Optional Integrations
- **Cloud Object Storage (S3 / Cloudflare R2 / GCS):** `STORAGE_PROVIDER`, `STORAGE_BUCKET`, `STORAGE_REGION`, `STORAGE_ENDPOINT`, `R2_ACCOUNT_ID`, `STORAGE_ACCESS_KEY_ID`, `STORAGE_SECRET_ACCESS_KEY`, `STORAGE_PUBLIC_URL`
- **SMTP Email (Reset links & booking alerts):** `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`, `ADMIN_NOTIFY_EMAIL`
- **Initial Admin Bootstrap (if database is empty):** `ADMIN_EMAIL`, `ADMIN_PASSWORD` *(if omitted, visit `/admin` after first boot to claim the initial Super Admin account)*

---

## 3. Shared Hosting Plan Caveats

1. **On-Demand Process Sleep:** Hostinger's managed Node.js Web App hosting may put idle processes to sleep when there is no traffic and wake them on the next HTTP request. In-process timers (24-hour backups, 15-minute OTA iCal sync, and uptime watchdog) only run while the Node.js process is awake (backups do run a catch-up check 20 seconds after startup if overdue).
2. **GitHub Redeploy Persistence:** Always verify in Hostinger File Manager / SSH that your `DATA_DIR` path outside the deploy root persists across GitHub redeployments, or use Hostinger's managed MySQL + S3/R2 cloud storage to avoid any reliance on local container disk.
3. **Health Check:** After deployment, verify `GET https://yourdomain.com/api/health` returns `200` with `"ok": true` and `"db": "connected"`.
