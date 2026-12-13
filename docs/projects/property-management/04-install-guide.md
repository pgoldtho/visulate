---
status: draft
phase: setup
slug: property-management
project_type: modernization
source_dialect: oracle
target_dialect: postgres
---

# Visulate Property Management — Environment Setup & Installation Guide

## 1. Overview & Audience

This guide walks through provisioning, configuring, deploying, operating, and verifying the runtime and migration environment for **Visulate Property Management**. It is specifically written for technical operators, database administrators, and DevOps/system engineers who understand enterprise system administration and relational database concepts, **without assuming prior deep operational experience with the modern target stack** (`PostgreSQL 16+`, `Node.js 18+`, `TypeScript`, `Nuxt 3 / Vue 3`, or `Python 3.11+` streaming ETL).

Every major step includes the conceptual rationale (*why* it is configured this way), exact copy-pasteable commands, and verification checks showing expected healthy output.

### Related Project Documents
- [Requirements Specification](./01-requirements-sow.md)
- [01-core-schema-tdd.md](./02-designs/01-core-schema-tdd.md)
- [02-application-services-tdd.md](./02-designs/02-application-services-tdd.md)
- [data-migration-plan.md](./02-designs/data-migration-plan.md)
- [implementation-plan.md](./02-designs/implementation-plan.md)
- [wp-01-schema.md](./02-designs/work-packages/wp-01-schema.md)
- [wp-02-data-migration.md](./02-designs/work-packages/wp-02-data-migration.md)
- [wp-03-backend-domain-services.md](./02-designs/work-packages/wp-03-backend-domain-services.md)
- [wp-04-accounting-ledger-engine.md](./02-designs/work-packages/wp-04-accounting-ledger-engine.md)
- [wp-05-ai-intake-copilot.md](./02-designs/work-packages/wp-05-ai-intake-copilot.md)
- [wp-06-web-frontend.md](./02-designs/work-packages/wp-06-web-frontend.md)
- [wp-07-verification-reconciliation.md](./02-designs/work-packages/wp-07-verification-reconciliation.md)

### Detected Repository Deployment & Build Files
- `.env.example` — Template for isolated secrets (gitignored; never committed)
- `config/default.env` — Source-controlled non-sensitive operational defaults
- `packages/database/package.json` — Target PostgreSQL schema migrations, PostGIS models, and test runner
- `packages/database/migrations/004_accounting_optimizations.sql` — Performance covering indexes for FIFO payment allocation, rent roll duplicate prevention, and ledger reconciliation
- `packages/server/package.json` — Core Backend Domain Services, General Ledger & Billing Engine, REST API routes, AI Intake OCR, Smart Payment Matching, Natural Language Copilot, and Yardi Ingestion Engine
- `packages/web/package.json` — Responsive Nuxt 3 / Vue 3 / shadcn-vue web application and management dashboard
- `packages/web/nuxt.config.ts` — Nuxt 3 runtime configuration, Tailwind CSS, Pinia, and Nitro API gateway proxy
- `tools/migration/requirements.txt` — Python dependencies for pure thin-mode Oracle extraction and PostgreSQL streaming ETL
- `tools/migration/run-dryrun.sh` — Multi-environment shell runner for testbed rehearsals (`pdb22`) and production cutover (`pdb21`)

---

### Legacy to Target Concept Quick Reference

For Oracle DBAs and administrators transitioning to PostgreSQL, the following table maps familiar Oracle concepts to their PostgreSQL and modern Linux/container equivalents:

| Familiar Oracle / Legacy Concept | Target PostgreSQL / Modern Equivalent | Key Operational Difference |
| :--- | :--- | :--- |
| **Oracle Instance / CDB + PDB** | PostgreSQL Server Cluster + Database | In Oracle, a Container Database (CDB) houses Pluggable Databases (PDBs). In PostgreSQL, a single cluster process (port 5432) manages multiple logically isolated databases. Cross-database queries require `postgres_fdw` rather than transparent schema references. |
| **Oracle User / Schema (1:1)** | Role (Login) + Schema (Namespace) | In Oracle, creating a user automatically creates a schema of the same name. In PostgreSQL, **roles** (users/groups) and **schemas** (namespaces) are decoupled. A database can have multiple schemas (e.g. `public`, `audit`), and roles are granted permissions on those schemas. |
| **`sqlplus` / `sqlcl`** | `psql` | PostgreSQL's interactive CLI client. Meta-commands begin with a backslash (`\dt` lists tables, `\di` lists indexes, `\dv` lists views, `\dn` lists schemas, `\du` lists roles, `\timing` toggles query execution timing, `\q` quits). |
| **`tnsnames.ora` / EZCONNECT** | Connection URI / `pg_service.conf` / Environment Variables | Standard format: `postgresql://<user>:<password>@<host>:5432/<database>?sslmode=prefer`. Connection settings can also be passed via standard `PG*` environment variables (`PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`, `PGDATABASE`). |
| **`expdp` / `impdp` (Data Pump)** | `pg_dump` / `pg_restore` | Logical backup and restore utilities. Use `pg_dump -Fc` (custom archive format) to enable fast multi-threaded parallel restoration via `pg_restore -j <cores>`. |
| **`init.ora` / `SPFILE` + `sqlnet.ora`** | `postgresql.conf` + `pg_hba.conf` | PostgreSQL server engine parameters reside in `postgresql.conf`. Client authentication rules (host, database, user, CIDR IP mask, authentication method like `scram-sha-256`) reside in `pg_hba.conf`. |
| **`DBA_TABLES` / `ALL_TAB_COLS`** | `information_schema.tables` / `information_schema.columns` / `pg_class` | Standard ANSI SQL catalog views are in `information_schema`. PostgreSQL-internal system catalogs reside in `pg_catalog`. |
| **`V$SESSION` / `V$LOCKED_OBJECT`** | `pg_stat_activity` / `pg_locks` | Real-time session monitoring view. Shows connected client PIDs, client IP addresses, execution states (`active`, `idle in transaction`), lock waits, and active query text. |
| **Oracle Sequences (`seq.NEXTVAL`)** | PostgreSQL Sequences (`nextval('seq')`) / `IDENTITY` | PostgreSQL supports ANSI `GENERATED ALWAYS AS IDENTITY` as well as sequence objects. Query sequence state via `SELECT currval('seq_name')` or update via `SELECT setval('seq_name', max_val)`. |
| **Oracle `SDO_GEOMETRY`** | PostGIS `geometry(Point, 4326)` | Spatial data is managed by the PostGIS extension. PostGIS natively ingests Well-Known Text (WKT) like `POINT(-80.123 26.456)` directly during streaming bulk load and supports fast spatial indexing via GiST indexes (`USING GIST (geom)`). |
| **`NVL()`, `DECODE()`** | `COALESCE()`, `CASE ... WHEN` | ANSI standard SQL replacements. `COALESCE(val, fallback)` handles null replacement; standard `CASE` statements replace procedural `DECODE()`. |
| **Oracle Instant Client / OCI8** | `python-oracledb` Thin Mode / Node `pg` | Extraction requires **zero C libraries or Oracle Instant Client installations**. `python-oracledb` communicates directly over the Oracle Net TCP wire protocol in pure Python thin mode. |
| **Legacy Smarty Templates (`.tpl`)** | Nuxt 3 / Vue 3 SFC (`.vue`) + shadcn-vue | Smarty server-rendered templates tightly coupled to PHP sessions and Oracle SQL queries are replaced by reactive Vue 3 Single File Components with TypeScript `<script setup>`, Pinia stores, Tailwind CSS, and Nitro API routes. |
| **Procedural Packages (`RNT_LEDGER_PKG`, `RNT_ACCOUNTS_RECEIVABLE_PKG`, `RNT_PAYMENTS_PKG`)** | TypeScript Domain Services (`AccountingService`, `BillingService`, `PaymentService`, `PayablesService`) | Complex procedural database code and cursor loops are deconstructed into stateless Node.js domain services with ACID PostgreSQL transactions, pessimistic row-locking (`FOR UPDATE`), and strict distinct-account check constraints. |

---

## 2. Prerequisites & Required Software

Before provisioning the databases or running migrations, verify that the host machine (or development workstation/CI runner) has the necessary runtimes and database client tools installed.

### Component Matrix & Verification Commands

| Component | Minimum Version | Target Version | Purpose | Verify Command |
| :--- | :--- | :--- | :--- | :--- |
| **PostgreSQL Server & Client** | 14.0+ | **16.2+** | Target relational datastore for modern schema & ANSI views | `psql --version` |
| **PostGIS Extension** | 3.2+ | **3.4+** | Spatial coordinates, parcel centroids, and GIS bounding queries | `psql -U postgres -d property_mgmt -c "SELECT PostGIS_Version();"` |
| **Node.js** | 18.0 LTS+ | **20 LTS+** | TypeScript migration runner, backend server, and Nuxt 3 frontend | `node --version` |
| **npm** | 9.0+ | **10.0+** | Package manager for `@visulate/database`, `@visulate/server`, and `@visulate/web` | `npm --version` |
| **Python** | 3.9+ | **3.11+** | Self-contained streaming ETL pipeline & verification suite | `python3 --version` |
| **Git** | 2.30+ | **2.40+** | Source control and work-package branch management | `git --version` |
| **Oracle Network Access** | N/A | Oracle 19c | Network reachability to Oracle listener (port 1521/1522) | `nc -zv <ORACLE_HOST> <ORACLE_PORT>` or `telnet` |

---

### Step-by-Step Prerequisite Installation

#### A. Ubuntu / Debian Linux (Target & CI Environment)
```bash
# 1. Update system packages
sudo apt-get update && sudo apt-get install -y curl wget gnupg2 lsb-release ca-certificates

# 2. Add PostgreSQL Official APT Repository and install PostgreSQL 16 + PostGIS 3
sudo install -d /etc/apt/keyrings
curl -fsSL https://www.postgresql.org/media/keys/ACCC4CF8.asc | sudo gpg --dearmor -o /etc/apt/keyrings/postgresql.gpg
echo "deb [signed-by=/etc/apt/keyrings/postgresql.gpg] http://apt.postgresql.org/pub/repos/apt $(lsb_release -cs)-pgdg main" | sudo tee /etc/apt/sources.list.d/pgdg.list
sudo apt-get update
sudo apt-get install -y postgresql-16 postgresql-client-16 postgresql-16-postgis-3

# 3. Install Node.js 20 LTS
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs

# 4. Install Python 3.11 with venv and development headers
sudo apt-get install -y python3 python3-pip python3-venv python3-dev build-essential
```

#### B. macOS (Homebrew Development Workstation)
```bash
# Install PostgreSQL, PostGIS, Node.js, and Python 3.11
brew install postgresql@16 postgis node@20 python@3.11 git
brew services start postgresql@16
```

#### C. Containerized Quickstart Alternative (Docker / Docker Compose)
If deploying or testing with Docker, you can run PostgreSQL with PostGIS pre-installed via the official `postgis/postgis` image:
```bash
docker run -d \
  --name property-mgmt-postgres \
  -e POSTGRES_DB=property_mgmt \
  -e POSTGRES_USER=postgres \
  -e POSTGRES_PASSWORD=your_actual_postgres_password \
  -p 5432:5432 \
  postgis/postgis:16-3.4-alpine
```

---

## 3. Target Database Setup & Configuration

### 3.1 Provisioning the Target Database

1. Ensure the PostgreSQL cluster is running:
   ```bash
   sudo systemctl status postgresql
   ```
2. Create the target operational database (`property_mgmt` for development/production, or `property_mgmt_test` for testbed migration rehearsals):
   ```bash
   # Create database owned by administrative user (postgres)
   createdb -h localhost -p 5432 -U postgres property_mgmt
   createdb -h localhost -p 5432 -U postgres property_mgmt_test
   ```

---

### 3.2 Roles, Schemas & Least-Privilege Permissions

In PostgreSQL, privilege separation is standard practice:
- **Administrative / Superuser Role (`postgres`)**: Required for database initialization, superuser extension installation (`postgis`, `uuid-ossp`, `pgcrypto`), and schema alterations.
- **Application Runtime Role (`rntmgr_app`)**: Least-privilege role used by backend web services and API daemons during steady-state runtime (DML only: `SELECT`, `INSERT`, `UPDATE`, `DELETE`).

Execute the following SQL script as `postgres` to configure roles and permissions:

```bash
psql -h localhost -p 5432 -U postgres -d property_mgmt << 'EOF'
-- 1. Create dedicated application runtime user if not already present
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'rntmgr_app') THEN
    CREATE USER rntmgr_app WITH ENCRYPTED PASSWORD 'your_actual_postgres_password';
  END IF;
END
$$;

-- 2. Grant connection and namespace usage
GRANT CONNECT ON DATABASE property_mgmt TO rntmgr_app;
GRANT USAGE ON SCHEMA public TO rntmgr_app;

-- 3. Grant default privileges so future tables and sequences are accessible to the app user
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO rntmgr_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO rntmgr_app;
EOF
```

> **Privilege Note for Migrations**: Initial migration scripts (`packages/database/migrations/001_initial_schema.sql`) execute `CREATE EXTENSION IF NOT EXISTS "postgis"`, `uuid-ossp`, and `pgcrypto`. In PostgreSQL, installing extensions requires database superuser (`postgres`) privileges. Therefore, run schema migrations with administrative credentials (`DB_USER=postgres` or `PGUSER=postgres`).

---

### 3.3 Essential Database Configuration & Tuning

Edit `postgresql.conf` (typically in `/etc/postgresql/16/main/postgresql.conf` on Linux or `/opt/homebrew/var/postgresql@16/postgresql.conf` on macOS) to configure performance parameters for bulk migration streaming:

```ini
# Memory Configuration for Bulk Loading & Analytics
shared_buffers = 1GB                  # 25% of total system RAM for dedicated DB hosts
work_mem = 64MB                       # Sized for in-memory sorting & hash joins
maintenance_work_mem = 256MB          # Accelerates index creation and VACUUM
effective_cache_size = 3GB            # Estimated OS filesystem cache size

# Write-Ahead Log (WAL) Tuning for Bulk Ingestion
wal_level = replica
max_wal_size = 4GB
min_wal_size = 1GB
checkpoint_completion_target = 0.9

# Connection & Timezone Defaults
max_connections = 100
timezone = 'UTC'
client_encoding = 'UTF8'
```

#### Network Access (`pg_hba.conf`)
Ensure client machines and application containers can connect by reviewing `pg_hba.conf`:
```text
# TYPE  DATABASE        USER            ADDRESS                 METHOD
local   all             postgres                                peer
local   all             all                                     md5
host    all             all             127.0.0.1/32            scram-sha-256
host    all             all             ::1/128                 scram-sha-256
```

#### Safe Reload Command
To reload configuration without restarting the database engine:
```bash
# Via psql
psql -h localhost -p 5432 -U postgres -c "SELECT pg_reload_conf();"

# Or via systemctl
sudo systemctl reload postgresql
```

---

### 3.4 Verify Database Connectivity

Confirm administrative connection and extension availability:

```bash
psql -h localhost -p 5432 -U postgres -d property_mgmt -c "
SELECT version();
SELECT current_user, current_database(), current_setting('timezone');
"
```

Expected healthy output:
```text
                                                 version                                                  
----------------------------------------------------------------------------------------------------------
 PostgreSQL 16.2 on x86_64-pc-linux-gnu, compiled by gcc (Ubuntu 11.4.0-1ubuntu1~22.04) 11.4.0, 64-bit
(1 row)

 current_user | current_database | current_setting 
--------------+------------------+-----------------
 postgres     | property_mgmt    | UTC
(1 row)
```

---

## 4. Application & Service Configuration

The platform adheres to a strict **dual-layer configuration hierarchy**:
1. **Committed Non-Sensitive Defaults (`config/default.env`)**: Source-controlled operational defaults, ports, hostnames, pool sizing, and storage driver settings.
2. **Isolated Secrets (`.env`)**: Private database passwords, JWT cryptographic keys, and service account tokens. **Never committed to Git** (enforced in `.gitignore`).

**Precedence Order**:
$$\text{Process Environment Variables } (\texttt{os.environ}) > \texttt{.env} \text{ (Secrets)} > \texttt{config/default.env} \text{ (Defaults)}$$

---

### 4.1 Environment Variables Reference

Initialize your local `.env` file from the repository template:

```bash
# From repository root:
cp .env.example .env
chmod 600 .env
```

| Variable Name | Required | Default (`config/default.env`) | Example / Placeholder (`.env`) | Description |
| :--- | :---: | :--- | :--- | :--- |
| **`DB_HOST`** / `PGHOST` | Yes | `localhost` | `127.0.0.1` | PostgreSQL database host address |
| **`DB_PORT`** / `PGPORT` | Yes | `5432` | `5432` | PostgreSQL database port |
| **`DB_NAME`** / `PGDATABASE`| Yes | `property_mgmt` | `property_mgmt` | Target PostgreSQL database name |
| **`DB_USER`** / `PGUSER` | Yes | `rntmgr_app` | `postgres` *(for migrations)* | Database role for connection |
| **`DB_PASSWORD`** / `PGPASSWORD` | Yes | *(None)* | `"your_actual_postgres_password"` | Database password. **Wrap in double quotes if containing `#` or special characters.** |
| **`DATABASE_URL`** | No | *(None)* | `postgresql://postgres:<pw>@localhost:5432/property_mgmt` | Optional standard URI string (overrides individual `DB_*` vars) |
| **`PORT`** | No | `3003` | `3003` | HTTP listen port for Nuxt 3 web frontend application (`APP_URL`) |
| **`API_PORT`** / `SERVER_PORT` | No | `4004` | `4004` | HTTP listen port for backend domain & AI services API server (`API_URL`) |
| **`APP_URL`** | No | `http://localhost:3003` | `http://localhost:3003` | Base public URL for frontend web application |
| **`API_URL`** | No | `http://localhost:4004` | `http://localhost:4004` | Base public URL for backend domain API server |
| **`CORS_ORIGIN`** | No | `http://localhost:3003` | `http://localhost:3003` | Allowed CORS origins for backend API (comma-separated or single URL) |
| **`BACKEND_API_URL`** | No | `http://localhost:4004` | `http://localhost:4004` | Upstream backend domain API gateway target URL for Nuxt Nitro server proxy |
| **`API_BASE_URL`** | No | `/api` | `/api` | Base path for frontend API calls in Nuxt 3 client components |
| **`ORACLE_HOST`** | Yes *(ETL)* | `192.168.1.170` | `oracle-server.internal` | Legacy Oracle database listener host |
| **`ORACLE_PORT`** | Yes *(ETL)* | `1522` | `1521` | Legacy Oracle database listener port |
| **`ORACLE_SERVICE_NAME`** | Yes *(ETL)* | `pdb21.goldthorp.org` | `pdb22` *(testbed)* / `pdb21` *(production)* | Oracle Pluggable Database (PDB) service name |
| **`ORACLE_USER`** | Yes *(ETL)* | `RNTMGR2` | `RNTMGR2` | Source Oracle schema user to extract |
| **`ORACLE_PASSWORD`** | Yes *(ETL)* | *(None)* | `"your_actual_oracle_password"` | Oracle schema password. Wrap in quotes if containing `#`. |
| **`MIGRATION_ENV`** | No | `testbed` | `testbed` or `production` | Active execution profile for `run-dryrun.sh` |
| **`ETL_BATCH_SIZE`** | No | `5000` | `5000` | Cursor fetch array size for `python-oracledb` thin client |
| **`ETL_TRUNCATE_TARGET`** | No | `true` | `true` | Auto-truncates target tables in reverse topological order before streaming |
| **`ETL_DATE_CUTOFF`** | No | `2025-12-31 23:59:59`| `2025-12-31 23:59:59` | Upper cutoff timestamp for operational financial records |
| **`STORAGE_DRIVER`** | Yes | `local` | `google_drive`, `gcs`, or `local` | File storage driver for property photos and lease PDFs |
| **`GOOGLE_DRIVE_FOLDER_ID`** | If GDrive | `root` | `1AbCdEfGhIjKlMnOpQrStUvWxYz` | Google Drive folder ID shared with Service Account |
| **`GOOGLE_APPLICATION_CREDENTIALS`**| If GDrive/GCS| *(None)* | `/path/to/google-service-account-key.json` | Path to Google Cloud Service Account JSON key |
| **`JWT_SECRET`** | Yes | *(None)* | Generate via `openssl rand -hex 32` | 32+ character high-entropy key for access tokens |
| **`REFRESH_TOKEN_SECRET`**| Yes | *(None)* | Generate via `openssl rand -hex 32` | 32+ character high-entropy key for refresh tokens |
| **`SESSION_SECRET`** | Yes | *(None)* | Generate via `openssl rand -hex 32` | Web session encryption key |
| **`GEMINI_API_KEY`** | No *(AI)* | *(None)* | `AIzaSy...` | API key for Google Gemini multimodal vision extractor & OCR |
| **`AI_COPILOT_ENABLED`** | No | `true` | `true` | Toggles multimodal OCR and natural language copilot endpoints |
| **`AI_DEFAULT_MODEL`** | No | `gemini-1.5-flash` | `gemini-1.5-flash` | Default vision and reasoning model |
| **`AI_CONFIDENCE_THRESHOLD`** | No | `0.85` | `0.85` | Minimum confidence score to permit auto-staging without review flag |

> **CRITICAL Password Parsing Notice**: If your database or Oracle password contains the `#` character (for example, `DBpwd#99`), standard `.env` parsers will treat `#` as an inline comment and truncate the password unless it is wrapped in double quotes. Always wrap passwords in quotes in `.env`:
> ```env
> DB_PASSWORD="DBpwd#99"
> ORACLE_PASSWORD="Oracle#Pass#2026!"
> ```

---

### 4.2 Storage Configuration (Google Drive / GCS / Local Fallback)

Legacy AWS S3 dependencies have been replaced with **Google Drive (preferred)** or **Google Cloud Storage (GCS)** for property images, receipts, and PDF lease documents:

#### Option A: Google Drive Setup (Preferred)
1. In Google Cloud Console, enable the **Google Drive API**.
2. Create a Service Account (e.g. `pm-storage-sa@visulate-platform.iam.gserviceaccount.com`).
3. Generate and download a JSON key to `config/google-sa-key.json` (gitignored).
4. In Google Drive, create a folder for Property Management, click **Share**, and grant the Service Account email address **Editor** permissions.
5. In `.env`:
   ```env
   STORAGE_DRIVER=google_drive
   GOOGLE_DRIVE_FOLDER_ID=your_shared_folder_id_from_url
   GOOGLE_APPLICATION_CREDENTIALS=config/google-sa-key.json
   ```

#### Option B: Local Filesystem Fallback (Offline Development)
For offline development without cloud credentials:
```env
STORAGE_DRIVER=local
UPLOAD_DIR=./uploads
```

---

### 4.3 Python Virtual Environment Setup

A dedicated Python virtual environment is **mandatory** (and enforced on modern Linux systems complying with PEP 668) to isolate binary database drivers (`python-oracledb`, `psycopg[binary]`):

```bash
# 1. From repository root, create virtual environment
python3 -m venv .venv

# 2. Activate virtual environment
source .venv/bin/activate

# 3. Upgrade pip and install migration dependencies
pip install --upgrade pip
pip install -r tools/migration/requirements.txt
```

Verify that all drivers import cleanly:
```bash
python3 -c "import oracledb, psycopg, dotenv; print('Python migration dependencies verified successfully!')"
```

> **Note**: `tools/migration/run-dryrun.sh` automatically detects and activates `.venv` if present at the repository root.

---

### 4.4 Node.js Database Package Setup

Install dependencies for the target database schema runner and validation suite:

```bash
# Install npm dependencies for packages/database
npm --prefix packages/database install
```

---

### 4.5 Node.js Backend Server Package Setup

Install dependencies for the backend domain services, REST API layer, double-entry accounting engine, and AI Assistant engine (`@visulate/server`):

```bash
# Install npm dependencies for packages/server
npm --prefix packages/server install
```

---

### 4.6 Nuxt 3 Web Frontend Package Setup

Install dependencies for the responsive Nuxt 3 / Vue 3 / Tailwind CSS / shadcn-vue web application (`@visulate/web`):

```bash
# Install npm dependencies for packages/web
npm --prefix packages/web install
```

---

## 5. Schema Deployment & Data Migration

Executing a clean migration requires following an exact ordered sequence:
1. Apply PostgreSQL schema migrations (DDL: extensions, 37 operational and navigation tables, views, constraints, performance indexes).
2. (Optional) Load seed / reference data.
3. Run offline ETL dry-run validation.
4. Execute live native Python streaming ETL.
5. Verify sequence synchronization and post-ETL balance reconciliation.

---

### 5.1 Target PostgreSQL Schema DDL Deployment (CRITICAL PREREQUISITE)

> **Important**: The target PostgreSQL tables, views, constraints, and sequences **must exist before running the live ETL extraction pipeline**. The streaming ETL engine streams directly into PostgreSQL relations via `COPY <table_name> (...) FROM STDIN`.

Execute schema migrations using the `@visulate/database` TypeScript runner:

```bash
# Run migrations using superuser role to permit extension creation
PGUSER=postgres npm --prefix packages/database run migrate
```

The migration runner applies migrations in sequential order:
- `001_initial_schema.sql`: Installs extensions (`postgis`, `uuid-ossp`, `pgcrypto`), creates trigger function `set_updated_at()`, and declares all 37 operational and navigation tables with PostGIS geometry Point columns, GiST spatial indexes, and audit triggers.
- `002_views.sql`: Creates 6 ANSI SQL operational views (`v_active_tenancy_agreements`, `v_ar_aging`, `v_account_period_balances`, `v_ledger_transactions`, `v_properties_summary`, `v_business_units_hierarchy`).
- `003_ar_ap_amount_check.sql`: Configures non-negative check constraints (`CHECK (amount >= 0)`) on `rnt_accounts_receivable` and `rnt_accounts_payable` to accommodate legitimate zero-amount subsidized entries (e.g. 100% subsidized Section 8 tenant portions, promotional concessions, and fee waivers).
- `004_accounting_optimizations.sql`: Adds covering performance indexes for high-throughput FIFO payment allocation (`idx_rnt_ar_tenant_status_due`), monthly rent roll duplicate prevention (`idx_rnt_ar_agreement_due`), ledger entry source reconciliation (`idx_rnt_ledger_ar_id`, `idx_rnt_ledger_ap_id`, `idx_rnt_ledger_pay_alloc_id`), and accounting period status verification (`idx_rnt_account_periods_check`).
- `005_navigation_menus.sql`: Establishes role-based navigation and dynamic menus (`rnt_menu_tabs`, `rnt_menu_roles`, `rnt_menus`, `rnt_menu_pages`, `rnt_menu_links`).
- `006_business_units_schema_cleanup.sql`: Enforces self-referencing foreign key `parent_business_id` and index `idx_rnt_business_units_parent` on `rnt_business_units` for multi-tenant portfolio hierarchy, drops redundant flat contact/address columns normalized via `rnt_people_bu` and `rnt_bu_suppliers`, and refreshes recursive tree view `v_business_units_hierarchy`.
- `007_navigation_cleanup.sql`: Removes legacy mobile-specific menu tabs (`mobi`), flattens legacy `pc` container parent tabs to root level, and normalizes legacy .php `tab_href` paths to modern Nuxt 3 routes.

#### Direct `psql` Fallback (Optional)
If deploying in environments without Node.js, apply the SQL migrations directly via `psql`:
```bash
psql -h "${PG_HOST:-localhost}" -p "${PG_PORT:-5432}" -U "${PG_USER:-postgres}" -d "${PG_DATABASE:-property_mgmt}" -f packages/database/migrations/001_initial_schema.sql
psql -h "${PG_HOST:-localhost}" -p "${PG_PORT:-5432}" -U "${PG_USER:-postgres}" -d "${PG_DATABASE:-property_mgmt}" -f packages/database/migrations/002_views.sql
psql -h "${PG_HOST:-localhost}" -p "${PG_PORT:-5432}" -U "${PG_USER:-postgres}" -d "${PG_DATABASE:-property_mgmt}" -f packages/database/migrations/003_ar_ap_amount_check.sql
psql -h "${PG_HOST:-localhost}" -p "${PG_PORT:-5432}" -U "${PG_USER:-postgres}" -d "${PG_DATABASE:-property_mgmt}" -f packages/database/migrations/004_accounting_optimizations.sql
psql -h "${PG_HOST:-localhost}" -p "${PG_PORT:-5432}" -U "${PG_USER:-postgres}" -d "${PG_DATABASE:-property_mgmt}" -f packages/database/migrations/005_navigation_menus.sql
psql -h "${PG_HOST:-localhost}" -p "${PG_PORT:-5432}" -U "${PG_USER:-postgres}" -d "${PG_DATABASE:-property_mgmt}" -f packages/database/migrations/006_business_units_schema_cleanup.sql
psql -h "${PG_HOST:-localhost}" -p "${PG_PORT:-5432}" -U "${PG_USER:-postgres}" -d "${PG_DATABASE:-property_mgmt}" -f packages/database/migrations/007_navigation_cleanup.sql
```

#### Verify Table & Extension Creation
```bash
psql -h localhost -p 5432 -U postgres -d property_mgmt -c "\dt"
```
You should see all 37 operational and navigation tables listed (`rnt_user_roles`, `rnt_menu_tabs`, `rnt_menu_roles`, `rnt_menus`, `rnt_menu_pages`, `rnt_menu_links`, `rnt_people`, `rnt_business_units`, `rnt_properties`, `rnt_property_units`, `rnt_tenancy_agreement`, `rnt_accounts`, `rnt_accounts_receivable`, `rnt_payments`, `rnt_ledger_entries`, etc.).

---

### 5.2 Loading Seed & Reference Data (For Standalone / Fresh Setups)

For fresh development or testing without migrating legacy Oracle history:
```bash
# Dry run seed fixtures inspection
npm --prefix packages/database run seed:dry-run

# Apply seed fixtures
npm --prefix packages/database run seed
```

---

### 5.3 Offline ETL Dry-Run Validation

Before connecting to live databases or writing any data, run the offline dry-run validator. This confirms the 5-tier topological dependency order, column mappings against the Oracle data dictionary, SQL query syntax, and date cutoff parameters (`<= 2025-12-31 23:59:59`):

```bash
# Directly with Python:
python3 tools/migration/etl_pipeline.py --dry-run

# Or via wrapper:
bash tools/migration/run-dryrun.sh testbed --dry-run
```

---

### 5.4 Live Streaming Data Extraction & Ingestion

The migration pipeline operates in pure thin mode without intermediate files:
- **`python-oracledb` in Thin Mode**: Pure Python Oracle Net wire protocol with zero Instant Client dependencies. Cursor arraysize is set to 5000 rows.
- **`psycopg` (psycopg3) Memory `COPY` Streaming**: Streams rows directly from memory buffer generators into PostgreSQL sockets via `COPY ... FROM STDIN WITH (FORMAT text)`. Throughput exceeds 20,000 rows/second.
- **5 Strict Topological Tiers**: Respects relational integrity from core lookups (Tier 1) through double-entry accounting journals (Tier 5).
- **Idempotency & Re-Runnability**: Automatically truncates target operational tables in reverse topological order (`TRUNCATE ... RESTART IDENTITY CASCADE`) before streaming begins. Re-executing never causes `UniqueViolation` on primary keys (`rnt_user_roles_pkey`, etc.).
- **Deterministic PostGIS Conversion**: Converts parcel coordinates using `SDO_UTIL.TO_WKTGEOMETRY(COALESCE(pr.GEO_LOCATION, pr.GEO_COORDINATES))` directly into `geometry(Point, 4326)`.
- **Automatic Sequence Synchronization**: Resynchronizes all identity and serial sequence counters past `MAX(pk) + 1` via `synchronize_sequences()` after ingestion completes.

```bash
# Activate virtual environment
source .venv/bin/activate

# Execute live ETL against testbed (pdb22 -> property_mgmt_test):
bash tools/migration/run-dryrun.sh testbed

# Or run direct Python execution:
python3 tools/migration/etl_pipeline.py
```

> **Operator Flag**: If you want to append data without truncating existing tables, pass `--no-truncate`:
> ```bash
> python3 tools/migration/etl_pipeline.py --no-truncate
> ```

---

### 5.5 Multi-Environment Production Cutover

When rehearsals achieve 100% pass rates on `pdb22`, production cutover is executed against the designated production Oracle database (`pdb21` reference):

```bash
# Set production environment variables
export ORACLE_HOST="prod-oracle.internal"
export ORACLE_PORT="1521"
export ORACLE_SERVICE_NAME="pdb21.goldthorp.org"
export ORACLE_USER="RNTMGR2"
export ORACLE_PASSWORD="your_production_oracle_password"

export PG_HOST="prod-postgres.internal"
export PG_PORT="5432"
export PG_DATABASE="property_mgmt_prod"
export PG_USER="postgres"
export PG_PASSWORD="your_production_pg_password"

# Execute production migration cutover
bash tools/migration/run-dryrun.sh production
```

---

## 6. Running & Operating Application Components

### 6.1 Component Architecture & Assigned Ports Overview

Visulate Property Management comprises two independent application runtimes backed by PostgreSQL 16+:
1. **Backend Domain Services & AI Copilot Daemon (`packages/server`)**:
   - Express & TypeScript application service layer providing RESTful domain endpoints for Properties, Tenancy, Contacts, Double-Entry General Ledger, FIFO Payment Allocation, Accounts Payable, and Gemini-based multimodal AI Copilot.
   - **Assigned Listen Port**: `4004` (configured via `API_PORT=4004` or `SERVER_PORT=4004`; default public URL: `API_URL=http://localhost:4004`).
   - Connects to PostgreSQL on port `5432` (`DB_PORT=5432`).
2. **Responsive Web Management Frontend (`packages/web`)**:
   - Modern Nuxt 3 / Vue 3 / Pinia / Tailwind CSS / shadcn-vue Single Page Application with server-side Nitro gateway proxy.
   - **Assigned Listen Port**: `3003` (configured via `PORT=3003`; default public URL: `APP_URL=http://localhost:3003`).
   - Nuxt's Nitro server forwards backend API calls via `BACKEND_API_URL` (configured as `http://localhost:4004`).

| Component | Default Port | Protocol | Configuration Key | Environment Default | Description |
| :--- | :---: | :---: | :--- | :--- | :--- |
| **Backend API Server** | `4004` | HTTP | `API_PORT` / `SERVER_PORT` | `config/default.env` (`API_PORT=4004`) | Core domain routes, GL ledger engine, REST API, `/health` |
| **Web Frontend (Nuxt 3)** | `3003` | HTTP | `PORT` | `config/default.env` (`PORT=3003`) | Responsive property management dashboard, UI views, AI Copilot modal |
| **PostgreSQL Database** | `5432` | TCP | `DB_PORT` / `PGPORT` | `config/default.env` (`DB_PORT=5432`) | Primary datastore housing operational tables and PostGIS spatial geometry |

#### Configuration Validation
Before starting services, verify your environment settings and database connectivity using the central config loader:

```bash
# Validate dual-layer environment (.env + config/default.env)
python3 tools/migration/config_loader.py
```

Expected output:
```text
======================================================================
Visulate Configuration Loader - Active Environment Summary
======================================================================
Environment (MIGRATION_ENV): testbed
PostgreSQL Host:             localhost:5432
PostgreSQL Database:         property_mgmt
PostgreSQL User:             rntmgr_app
PostgreSQL Password:         [Configured: Yes]
Backend API Port (API_PORT): 4004 (URL: http://localhost:4004)
Frontend Web Port (PORT):    3003 (URL: http://localhost:3003)
CORS Origin:                 http://localhost:3003
Storage Driver:              local (./uploads)
AI Services Enabled:         True (Model: gemini-3.8-flash)
======================================================================
```

---

### 6.2 Starting the Backend Application Server (`packages/server`)

#### Prerequisites
Ensure target schema migrations have been deployed before booting the backend server:
```bash
# Run PostgreSQL schema migrations (if not already applied)
npm --prefix packages/database run migrate
```

#### Launching in Development Mode
Start the backend server using `ts-node` directly:
```bash
# From repository root:
npm --prefix packages/server start

# Or from within packages/server:
cd packages/server && npm start
```

Expected startup log output:
```text
Visulate Property Management Server listening on http://0.0.0.0:4004 (development)
```

#### Launching in Production Mode
Compile the TypeScript source to JavaScript and launch with standard `node`:
```bash
# 1. Compile TypeScript source to dist/
npm --prefix packages/server run build

# 2. Run compiled server daemon
node packages/server/dist/index.js
```

#### Port Overrides & Graceful Shutdown
- To run the backend server on a custom port, set `API_PORT` or `SERVER_PORT`:
  ```bash
  API_PORT=4004 npm --prefix packages/server start
  ```
- **Graceful Shutdown**: The server intercepts `SIGINT` (Ctrl+C) and `SIGTERM`, draining pending HTTP connections and safely terminating active PostgreSQL client connection pools before exiting.

---

### 6.3 Starting the Frontend Web Application (`packages/web`)

The frontend is built on Nuxt 3 with Nitro server engine. It serves both the client SPA bundle and the local `/api` proxy layer that communicates with the backend.

#### Launching in Development Mode (with Hot-Module Reloading)
```bash
# From repository root:
npm --prefix packages/web run dev

# Or from within packages/web:
cd packages/web && npm run dev
```

Expected startup log output:
```text
Nuxt 3.11.2 with Nitro 2.9.6
  > Local:    http://localhost:3003/
  > Network:  http://192.168.1.100:3003/
```

Access the application in your browser at **`http://localhost:3003`**.

#### Launching in Production Mode
```bash
# 1. Build optimized SSR/SPA client bundle
npm --prefix packages/web run build

# 2. Run production server
PORT=3003 node packages/web/.output/server/index.mjs

# Or use the preview script:
npm --prefix packages/web run preview
```

#### Frontend-to-Backend Proxy Configuration
- By default, client components send requests to `/api/...`.
- The Nuxt Nitro server engine proxies requests to the backend server endpoint defined by `BACKEND_API_URL` (defaults to `API_URL` / `http://localhost:4004`).
- If deploying frontend and backend to distinct hosts or containers, specify `BACKEND_API_URL` in `.env`:
  ```env
  BACKEND_API_URL="http://backend-service.internal:4004"
  ```

---

### 6.4 Verifying Health Check & Component Connectivity

Once both components are running, perform end-to-end connectivity verification:

#### 1. Backend Server Health Check
Verify the backend daemon is listening and successfully communicating with the PostgreSQL database:
```bash
curl -s http://localhost:4004/health
```

Expected response:
```json
{
  "status": "ok",
  "database": "connected",
  "timestamp": "2026-11-29T16:00:00.000Z"
}
```
> If this endpoint returns `503` (`{"status":"unhealthy","database":"disconnected"}`), check PostgreSQL credentials in `.env` and verify the PostgreSQL service is active (`sudo systemctl status postgresql`).

#### 2. Frontend Web Availability Check
Verify that the Nuxt 3 frontend server is serving pages on port `3003`:
```bash
curl -sI http://localhost:3003
```

Expected response:
```text
HTTP/1.1 200 OK
content-type: text/html; charset=utf-8
```

#### 3. Backend API Gateway Smoke Check
Verify that backend domain routes are responding on port `4004`:
```bash
curl -s http://localhost:4004/api/v1/properties
```

Expected response:
```json
[]
```
*(Returns an empty JSON array if fresh database, or list of properties if migration has been executed).*

---

### 6.5 Troubleshooting Component Startup & Common Issues

| Symptom / Error | Root Cause | Remediation |
| :--- | :--- | :--- |
| `Error: listen EADDRINUSE: address already in use :::4004` | Another process is already running on port 4004. | Identify and terminate conflicting process: `lsof -i :4004` then `kill -9 <PID>`, or assign a different port via `API_PORT=4005 npm --prefix packages/server start`. |
| `Error: listen EADDRINUSE: address already in use :::3003` | Another process is already bound to frontend port 3003. | Identify conflicting process: `lsof -i :3003` then `kill -9 <PID>`, or start Nuxt with `PORT=3004 npm --prefix packages/web run dev`. |
| `password authentication failed for user "rntmgr_app"` | Database user credentials mismatch or password contains unquoted `#` in `.env`. | Wrap password in double quotes in `.env` (e.g. `DB_PASSWORD="DBcd_0891#99"`), or test direct connection via `psql -U rntmgr_app -d property_mgmt -h localhost`. |
| `CORS Error: Blocked by CORS policy` in browser console | Backend received request from an origin not listed in `CORS_ORIGIN`. | Ensure `config/default.env` or `.env` defines `CORS_ORIGIN=http://localhost:3003`. If accessing via alternative domain/IP, append to `CORS_ORIGIN="http://localhost:3003,http://127.0.0.1:3003"`. |
| `Server starts but immediately terminates with exit code 0` | Server entrypoint not executed as main module. | Verify `packages/server/src/index.ts` has the `if (require.main === module)` execution block and start via `npm --prefix packages/server start`. |
| `WARN Two component files resolving to the same name Ui*` | Nuxt component scanner auto-imported both `index.ts` and `<Component>.vue` in `components/ui/*`. | Configure `components: [{ path: '~/components', extensions: ['.vue'] }]` in `packages/web/nuxt.config.ts` so barrel `index.ts` files are excluded from component auto-import. |
| `ERROR Pre-transform error: Failed to resolve import "#app-manifest"` | Nuxt experimental app manifest virtual module resolution failure in dev mode. | Add `experimental: { appManifest: false }` to `packages/web/nuxt.config.ts` or regenerate cache via `npx nuxi prepare`. |
| `WARN We recommend adding compatibilityDate: 'YYYY-MM-DD'` | Missing Nuxt compatibility date lock. | Add `compatibilityDate: '2026-11-29'` to `defineNuxtConfig` in `packages/web/nuxt.config.ts`. |

---

## 7. Verification & Smoke Tests

To confirm the environment is healthy end-to-end, execute the following automated verification suites:

### Suite 1: Automated Schema Validation Suite
Validates that all extensions, trigger functions, 37 operational and navigation tables, PostGIS spatial geometries, ANSI views, and security constraints are correctly defined:

```bash
npm --prefix packages/database run test
```

Expected output:
```text
====================================================
Running Schema Validation Test Suite for wp-01-schema & wp-04
====================================================

[PASS] 001_initial_schema.sql exists
[PASS] 002_views.sql exists
[PASS] 003_ar_ap_amount_check.sql exists
[PASS] 004_accounting_optimizations.sql exists
[PASS] Extensions: uuid-ossp defined
[PASS] Extensions: PostGIS defined
[PASS] Extensions: pgcrypto defined
[PASS] Trigger Function: set_updated_at() defined
[PASS] Operational Table Declared: rnt_user_roles
...
[PASS] Migration 004: FIFO payment index idx_rnt_ar_tenant_status_due defined
[PASS] Migration 004: Rent roll idempotency index idx_rnt_ar_agreement_due defined
[PASS] Migration 004: Ledger AR reconciliation index defined
====================================================
Test Results: 51 passed, 0 failed
====================================================
```

---

### Suite 2: Automated ETL Pipeline Unit Test Suite
Validates topological dependency ordering, column mappings against `ALL_TAB_COLS`, date cutoff bindings, composite key deduplication, pre-load truncation generation, PostGIS spatial coordinate extraction, sequence counter synchronization, and zero-amount handling across all 37 operational and navigation tables:

```bash
# Run unittest discovery or pytest across all 45 migration pipeline tests
python3 -m unittest discover -s tools/migration -p "test_*.py" -v
# or
pytest tools/migration/test_etl_pipeline.py -v
```

Expected output:
```text
tools/migration/test_etl_pipeline.py::TestMigrationPipeline::test_total_operational_tables_count PASSED
tools/migration/test_etl_pipeline.py::TestMigrationPipeline::test_topological_tier_progression PASSED
tools/migration/test_etl_pipeline.py::TestMigrationPipeline::test_rnt_properties_query_columns PASSED
tools/migration/test_etl_pipeline.py::TestMigrationPipeline::test_rnt_business_units_query_columns PASSED
tools/migration/test_etl_pipeline.py::TestMigrationPipeline::test_rnt_menu_tables_definitions PASSED
tools/migration/test_etl_pipeline.py::TestMigrationPipeline::test_truncate_target_tables_sql_generation PASSED
tools/migration/test_etl_pipeline.py::TestMigrationPipeline::test_synchronize_sequences PASSED
...
============================== 45 passed in 0.23s ==============================
```

---

### Suite 3: Domain Service Unit & Integration Test Suite (`packages/server`)

Execute automated tests covering Property, Tenancy, and Contact domain services:

```bash
npm --prefix packages/server test -- --grep "Property|Tenancy"
```

Expected output:
```text
--- PropertyService & Unit Domain Tests ---
  [PASS] 1. Creates property and generates WKT PostGIS point
  [PASS] 2. Automatically provisions single unit when units == 1
  [PASS] 3. Throws 409 Conflict on optimistic concurrency collision
  [PASS] 4. Enforces business unit multi-tenant isolation

--- TenancyService & Lease Lifecycle Tests ---
  [PASS] 1. Creating an active agreement transitions unit status from VACANT to OCCUPIED
  [PASS] 2. Prevents double leasing on already OCCUPIED unit
  [PASS] 3. Terminating lease records move-out and transitions unit back to VACANT

========================================================
Test Execution Summary:
  Total:   14
  Passed:  7
  Failed:  0
  Skipped: 7
========================================================
```

---

### Suite 3b: General Ledger, Billing & Accounting Engine (`packages/server` - WP-04)

Validates double-entry journal postings with debit != credit verification, amount > 0 validation, closed-period lockout, trial balance zero-variance balancing invariant, monthly rent roll generation with duplicate prevention, zero-dollar subsidized Section 8 charge support, FIFO payment allocation (single invoice, partial, and multi-invoice chronological allocation), and Accounts Payable billing (APS) and disbursement (APP):

```bash
npm --prefix packages/server test -- --grep "Accounting|Billing|Payment|Payables"
```

Expected output:
```text
========================================================
Running @visulate/server Automated Test Suite
========================================================

[Filter] Grep filter active: /Accounting|Billing|Payment|Payables/i

--- Accounting: Double-Entry Ledger & Financial Invariants ---
  [PASS] 1. Invariant - Rejects posting where debit_account == credit_account
  [PASS] 2. Invariant - Rejects posting with non-positive amount (amount <= 0)
  [PASS] 3. Invariant - Rejects posting to closed accounting period
  [PASS] 4. Invariant - Rejects posting when no matching rule is found
  [PASS] 5. Valid Ledger Postings - Verifies trial balance invariant (net balance 0.00)

--- Billing: Monthly Rent Roll & Idempotency ---
  [PASS] 1. Monthly Rent Roll - Generates active lease charges and posts ARS entries
  [PASS] 2. Rent Roll Idempotency - Prevents duplicate billing on repeated execution
  [PASS] 3. AR Aging - Returns aged receivables report

--- Payment: Recording & FIFO Allocation Engine ---
  [PASS] 1. FIFO Allocation - Full payment transitions status to PAID
  [PASS] 2. FIFO Allocation - Partial payment transitions status to PARTIAL
  [PASS] 3. FIFO Allocation - Multi-invoice payment allocates chronologically across due dates

--- Payables: Supplier Bills & Disbursements ---
  [PASS] 1. Record Bill - Creates AP bill and posts APS ledger entry
  [PASS] 2. Disburse Payment - Updates bill status and posts APP ledger entry
  [PASS] 3. Invariant - Rejects disbursement exceeding remaining bill balance

========================================================
Test Execution Summary:
  Total:   38
  Passed:  14
  Failed:  0
  Skipped: 24
========================================================
```

---

### Suite 4: Automated AI Assistant Engine Verification Suite (`packages/server` - WP-05)

Validates Multimodal Document OCR bill intake, line-item arithmetic integrity, Smart Payment Matcher (exact, partial, and overpayments), Conversational Transaction Copilot ("Daryl Terrace paid their rent on the 23rd"), and Yardi 2026-2027 interim report parser and backfill engine:

```bash
# Execute automated AI test suite with grep filter
npm --prefix packages/server test -- --grep "AI"
```

Expected output:
```text
========================================================
Running @visulate/server Automated Test Suite
========================================================

[Filter] Grep filter active: /AI/i

--- AI Assistant Engine - Multimodal Document OCR & Bill Intake ---
  [PASS] 1. Extracts supplier, invoice number, total amount, and line items from optical text
  [PASS] 2. Fuzzy matches supplier and property address, generating VALID draft AP with confidence >= 0.85
  [PASS] 3. Detects line-item arithmetic mismatch and sets status to NEEDS_REVIEW with warnings

--- AI Assistant Engine - Smart Payment Matcher ---
  [PASS] 1. Matches exact Zelle payment to tenant and recommends ALLOCATE_FULL
  [PASS] 2. Identifies partial payment ($1,000 vs $1,450 rent) and recommends ALLOCATE_PARTIAL
  [PASS] 3. Identifies overpayment ($2,000 vs $1,650 rent) and recommends FLAG_FOR_REVIEW
  [PASS] 4. Matches bank ACH description "ACH CREDIT 102 PINE ST APT 4 J SMITH 1200.00"

--- AI Assistant Engine - Natural Language Transaction Copilot ---
  [PASS] 1. Resolves "Daryl Terrace paid their rent on the 23rd" to Property 42, Robert Johnson, and standard rent $1,650.00
  [PASS] 2. Extracts check payment method and check number from conversational prompt
  [PASS] 3. Resolves contractor expense prompt "Paid $350 to Acme Roofing for roof leak repair at 102 Pine St yesterday"
  [PASS] 4. Simulates/executes database commit for confirmed transaction card

--- AI Assistant Engine - Yardi 2026-2027 Ingestion & Backfill Engine ---
  [PASS] 1. Ingests multi-month Yardi rent roll CSV and synthesizes AR charges, payments, and GL journals
  [PASS] 2. Formats deterministic reconciliation report confirming PASS (Zero Variance) and 100% parity

========================================================
Test Execution Summary:
  Total:   38
  Passed:  13
  Failed:  0
  Skipped: 25
========================================================
```

---

### Suite 5: REST API Smoke Tests (`curl`)

Verify live API responses while `packages/server` is running on port `4004`:

1. **Service Health Check**:
   ```bash
   curl -s http://localhost:4004/health
   ```
   Expected response:
   ```json
   {"status":"ok","database":"connected","timestamp":"2026-11-29T16:00:00.000Z"}
   ```

2. **Generate Monthly Rent Roll (Billing)**:
   ```bash
   curl -s -X POST http://localhost:4004/api/v1/billing/generate-rent-roll \
     -H "Content-Type: application/json" \
     -d '{"businessId": 1, "targetMonth": "2026-04-01"}'
   ```
   Expected response:
   ```json
   {
     "businessId": "1",
     "targetMonth": "2026-04-01",
     "generatedCount": 3,
     "skippedCount": 0,
     "totalBilledAmount": 2700
   }
   ```

3. **Query General Ledger Trial Balance**:
   ```bash
   curl -s "http://localhost:4004/api/v1/ledger/trial-balance?businessId=1"
   ```
   Expected response:
   ```json
   {
     "businessId": "1",
     "totalDebits": 2400,
     "totalCredits": 2400,
     "difference": 0,
     "isBalanced": true
   }
   ```

4. **Record Payment & Trigger Automated FIFO Allocation**:
   ```bash
   curl -s -X POST http://localhost:4004/api/v1/payments \
     -H "Content-Type: application/json" \
     -d '{
       "tenantId": 301,
       "paymentDate": "2026-04-02",
       "amount": 1200,
       "paymentMethod": "ACH",
       "referenceNumber": "ACH-1001"
     }'
   ```
   Expected response:
   ```json
   {
     "paymentId": "1005",
     "allocation": {
       "paymentId": "1005",
       "allocatedAmount": 1200,
       "remainingUnallocated": 0,
       "allocations": [
         { "payAllocId": "1006", "arId": "101", "allocatedAmount": 1200, "newArStatus": "PAID" }
       ]
     }
   }
   ```

5. **Record Supplier Bill (Accounts Payable)**:
   ```bash
   curl -s -X POST http://localhost:4004/api/v1/payables/bills \
     -H "Content-Type: application/json" \
     -d '{
       "businessId": 1,
       "supplierId": 501,
       "propertyId": 10,
       "invoiceNumber": "INV-2026-001",
       "invoiceDate": "2026-03-10",
       "dueDate": "2026-03-31",
       "amount": 450,
       "paymentTypeId": 3,
       "description": "Emergency pipe repair"
     }'
   ```
   Expected response:
   ```json
   { "apId": "1007", "ledgerId": "1008" }
   ```

6. **Create a Property with PostGIS Coordinates**:
   ```bash
   curl -s -X POST http://localhost:4004/api/v1/properties \
     -H "Content-Type: application/json" \
     -d '{
       "businessId": 1,
       "name": "Harbor View Duplex",
       "address1": "1200 Harbor Dr",
       "city": "Melbourne",
       "state": "FL",
       "zipcode": "32901",
       "units": 1,
       "latitude": 28.0836,
       "longitude": -80.6081
     }'
   ```

7. **Natural Language Copilot Prompt ("Chat-to-Transaction")**:
   ```bash
   curl -s -X POST http://localhost:4004/api/v1/ai/chat-transaction \
     -H "Content-Type: application/json" \
     -d '{"prompt": "Daryl Terrace paid their rent on the 23rd", "referenceDate": "2026-11-27"}'
   ```

---

### Suite 6: Frontend UI & Pinia Store Test Suite (`packages/web`)

Execute automated Vitest component tests validating UI primitives, AI Copilot modal interactions, OCR dropzone reviews, property filtering, and General Ledger trial balance parity:

```bash
npm --prefix packages/web test
```

Expected output:
```text
 ✓ tests/components/TransactionCopilotModal.spec.ts (2)
   ✓ is closed by default and opens via store
   ✓ renders parsed transaction details card when result is present
 ✓ tests/components/BillIntakeDropzone.spec.ts (2)
   ✓ renders dropzone prompt and accepts file drag/drop events
   ✓ renders extracted bill review fields when bill is parsed
 ✓ tests/stores/properties.spec.ts (2)
   ✓ initializes with default business units and allows switching
   ✓ filters properties accurately by business unit and search query
 ✓ tests/pages/trial-balance.spec.ts (1)
   ✓ calculates zero variance between debits and credits for balanced trial balance

 Test Files  4 passed (4)
      Tests  7 passed (7)
```

---

## 8. Troubleshooting & Day-2 Operations

### 8.1 Logical Backup & Recovery (`pg_dump` vs. Oracle Data Pump)

| Operation | Oracle Data Pump (`expdp` / `impdp`) | PostgreSQL Native Utility (`pg_dump` / `pg_restore`) |
| :--- | :--- | :--- |
| **Full Database Backup** | `expdp system/password full=Y directory=DATA_PUMP_DIR dumpfile=full.dmp` | `pg_dump -Fc -h localhost -U postgres property_mgmt > property_mgmt_$(date +%Y%m%d).dump` |
| **Fast Multi-Threaded Restore** | `impdp system/password directory=DATA_PUMP_DIR dumpfile=full.dmp parallel=4` | `pg_restore -j 4 -h localhost -U postgres -d property_mgmt_restored property_mgmt.dump` |
| **Schema Only (DDL)** | `expdp ... content=METADATA_ONLY` | `pg_dump --schema-only -h localhost -U postgres property_mgmt > schema.sql` |
| **Data Only (DML)** | `expdp ... content=DATA_ONLY` | `pg_dump --data-only -h localhost -U postgres property_mgmt > data.sql` |

---

### 8.2 Real-Time Monitoring & Lock Diagnostics

#### Active Sessions & Query Latency (Equivalent to Oracle `V$SESSION`)
```sql
SELECT 
    pid,
    usename,
    client_addr,
    application_name,
    state,
    clock_timestamp() - query_start AS duration,
    query
FROM pg_stat_activity
WHERE state != 'idle'
ORDER BY duration DESC;
```

#### Lock Contention & Blocked Sessions (Equivalent to Oracle `V$LOCKED_OBJECT`)
```sql
SELECT 
    blocked_locks.pid     AS blocked_pid,
    blocked_activity.usename  AS blocked_user,
    blocking_locks.pid    AS blocking_pid,
    blocking_activity.usename AS blocking_user,
    blocked_activity.query    AS blocked_statement,
    blocking_activity.query   AS blocking_statement
FROM  pg_catalog.pg_locks         blocked_locks
JOIN pg_catalog.pg_stat_activity blocked_activity ON blocked_activity.pid = blocked_locks.pid
JOIN pg_catalog.pg_locks         blocking_locks 
    ON blocking_locks.locktype = blocked_locks.locktype
    AND blocking_locks.database IS NOT DISTINCT FROM blocked_locks.database
    AND blocking_locks.relation IS NOT DISTINCT FROM blocked_locks.relation
    AND blocking_locks.page IS NOT DISTINCT FROM blocked_locks.page
    AND blocking_locks.tuple IS NOT DISTINCT FROM blocked_locks.tuple
    AND blocking_locks.virtualxid IS NOT DISTINCT FROM blocked_locks.virtualxid
    AND blocking_locks.transactionid IS NOT DISTINCT FROM blocked_locks.transactionid
    AND blocking_locks.classid IS NOT DISTINCT FROM blocked_locks.classid
    AND blocking_locks.objid IS NOT DISTINCT FROM blocked_locks.objid
    AND blocking_locks.objsubid IS NOT DISTINCT FROM blocked_locks.objsubid
    AND blocking_locks.pid != blocked_locks.pid
JOIN pg_catalog.pg_stat_activity blocking_activity ON blocking_activity.pid = blocking_locks.pid
WHERE NOT blocked_locks.granted;
```

#### Terminating a Runaway Session
```sql
-- Graciously request query cancellation (equivalent to ALTER SYSTEM CANCEL SQL):
SELECT pg_cancel_backend(<pid>);

-- Force immediate session termination (equivalent to ALTER SYSTEM KILL SESSION):
SELECT pg_terminate_backend(<pid>);
```

#### Table Bloat, Statistics & VACUUM (Equivalent to Oracle Segment Shrink & `DBMS_STATS`)
PostgreSQL uses Multi-Version Concurrency Control (MVCC), where `UPDATE` and `DELETE` write new tuple versions. Old tuple versions are reclaimed by `VACUUM`:
```sql
-- Reclaim dead tuples and refresh planner statistics on a single table:
VACUUM ANALYZE rnt_ledger_entries;

-- Run full cluster statistics refresh:
ANALYZE;
```

---

### 8.3 Common Issues & Troubleshooting

| Symptom / Error Message | Likely Root Cause | Diagnostic Command | Concrete Resolution |
| :--- | :--- | :--- | :--- |
| `psycopg.errors.UniqueViolation: duplicate key value violates unique constraint "rnt_user_roles_pkey"` | Target tables contain rows from a prior load. `COPY` enforces primary keys even when `session_replication_role = 'replica'`. | `SELECT count(*) FROM rnt_user_roles;` | The pipeline includes automated pre-load truncation. If running manually, truncate target tables with `TRUNCATE TABLE rnt_ledger_entries, rnt_payments, rnt_user_roles RESTART IDENTITY CASCADE;`. |
| `psycopg.errors.InvalidTextRepresentation: invalid input syntax for type integer: "0.5"` | Legacy Oracle menu tables (`RNT_MENU_TABS`, `RNT_MENUS`, `RNT_MENU_PAGES`, `RNT_MENU_LINKS`) store `DISPLAY_SEQ` as Oracle `NUMBER` and contain fractional values (e.g. `0.5`) to order items without renumbering integers. The target schema initially defined `display_seq INTEGER`. | `SELECT tab_name, display_seq FROM rnt_menu_tabs WHERE display_seq % 1 <> 0;` | `001_initial_schema.sql` and `005_navigation_menus.sql` define `display_seq NUMERIC DEFAULT 0`. Re-running `python tools/migration/etl_pipeline.py` automatically executes `ensure_target_constraints()` to alter `display_seq` to `NUMERIC` before streaming. |
| `psycopg.errors.CheckViolation: ... violates check constraint "rnt_accounts_receivable_amount_check"` | Legacy Oracle contains legitimate $0.00 charges (100% subsidized Section 8 tenant portions or concessions), but the target schema had `CHECK (amount > 0)`. | `SELECT count(*) FROM rnt_accounts_receivable WHERE amount <= 0;` | Run migration `003_ar_ap_amount_check.sql` to update constraints to `CHECK (amount >= 0)`. The ETL pipeline automatically verifies this before streaming. |
| `psycopg.errors.CheckViolation: ... violates check constraint "rnt_loans_current_balance_check"` | Legacy Oracle PL/SQL amortization subtracted over-payments, resulting in negative loan balances (e.g. `-250.00`) on paid-off loans. | `SELECT count(*) FROM rnt_loans WHERE current_balance < 0;` | Handled automatically in `etl_pipeline.py` via `GREATEST(NVL(PRINCIPAL_BALANCE, 0.00), 0.00) AS CURRENT_BALANCE`. |
| `DomainError: Debit account (...) and Credit account (...) must be distinct` | General Ledger entry posted with identical debit and credit accounts, violating double-entry separation. | Inspect posting rule in `rnt_pt_rules`. | Update `rnt_pt_rules` so debit and credit accounts reference distinct chart of account IDs. |
| `PeriodClosedError: Cannot post ledger entries into a closed accounting period` | An attempt was made to post a financial transaction into an accounting period marked `closed_yn = 'Y'`. | `SELECT * FROM rnt_account_periods WHERE closed_yn = 'Y';` | Financial postings in closed periods are locked out by design. Reopen the period or post an adjusting journal into the active period. |
| `password authentication failed for user "postgres"` | Password in `.env` contains an unquoted `#` character (e.g. `DB_PASSWORD=Pass#123`), which was truncated at `#` by simple parsers. | Inspect password parsing in `python3 tools/migration/config_loader.py`. | Wrap the password in double quotes in `.env`: `DB_PASSWORD="Pass#123"`. |
| `permission denied to create extension "postgis"` | Migration runner was executed as standard app user (`rntmgr_app`) rather than database superuser (`postgres`). | `psql -c "SELECT current_user;"` | Prefix migration command with `PGUSER=postgres npm --prefix packages/database run migrate`. |
| `error: externally-managed-environment` | Modern Linux OS (Ubuntu 23+, Debian 12+) enforcing PEP 668 to prevent breaking system Python packages. | `which python3` | Create and activate a local virtual environment: `python3 -m venv .venv && source .venv/bin/activate && pip install -r tools/migration/requirements.txt`. |
| `psycopg.errors.UndefinedTable: relation "rnt_user_roles" does not exist` | Live ETL was executed before deploying PostgreSQL schema DDL. | `psql -d property_mgmt -c "\dt"` | Deploy schema migrations first: `PGUSER=postgres npm --prefix packages/database run migrate`. |
| `could not connect to server: Connection refused` | PostgreSQL server daemon is stopped, listening on a different port, or firewall blocks port 5432. | `sudo systemctl status postgresql` or `nc -zv localhost 5432` | Start service: `sudo systemctl start postgresql`. Check `port` in `postgresql.conf`. |

---

## 9. Maintenance History

| Date / Phase | Work Package / Changes | Summary of Environment Updates |
| :--- | :--- | :--- |
| **2026-11-28** | `packages/database/migrations/001_initial_schema.sql`<br>`packages/database/migrations/003_ar_ap_amount_check.sql`<br>`tools/migration/etl_pipeline.py`<br>`tools/migration/test_etl_pipeline.py` | Fixed `rnt_accounts_receivable_amount_check` violation on Tier 5 streaming. Adjusted check constraint on `rnt_accounts_receivable` (and `rnt_accounts_payable`) to `CHECK (amount >= 0)` to support legitimate zero-dollar charges (such as 100% subsidized Section 8 tenant portions where `SECTION8_TENANT_PAYS = 0`, concessions, and fee waivers). Added migration `003_ar_ap_amount_check.sql` for existing databases. Added pre-load constraint check `ensure_target_constraints()` in ETL runner and initialized zero-dollar AR/AP charges with `'PAID'` status. |
| **2026-11-28** | `tools/migration/etl_pipeline.py`<br>`tools/migration/test_etl_pipeline.py` | Fixed `rnt_loans_current_balance_check` violation on Tier 3 streaming. Clamped legacy negative loan balances (caused by legacy PL/SQL amortization over-subtraction on paid-off loans) to `0.00` via `GREATEST(NVL(PRINCIPAL_BALANCE, 0.00), 0.00) AS CURRENT_BALANCE` and enforced positive original amounts via `GREATEST(NVL(LOAN_AMOUNT, 1.00), 1.00)`. Added unit and transformation tests in `test_etl_pipeline.py`. |
| **2026-11-28** | `tools/migration/etl_pipeline.py`<br>`packages/database/src/migrate.ts` | Added automated pre-load table truncation (`TRUNCATE ... RESTART IDENTITY CASCADE`) in reverse topological order (Tier 5 down to Tier 1) and dynamic sequence synchronization (`setval(seq, MAX(pk)+1)`). Resolved `#` embedded password truncation in `.env` parsing. |
| **2026-11-29** | `docs/projects/property-management/04-install-guide.md` | Comprehensive rewrite to canonical specification. Added Legacy-to-Target concept translation matrix for Oracle DBAs; full dual-layer environment variable contracts; step-by-step role, database, PostGIS extension, and performance tuning configurations; schema migration & sequence verification workflows; Day-2 operations (`pg_dump` vs Data Pump, `pg_stat_activity`, `pg_locks`); and comprehensive troubleshooting guide. |
| **2026-11-29** | `packages/server/package.json`<br>`packages/server/src/domains/properties/property.service.ts`<br>`packages/server/src/domains/tenancy/tenancy.service.ts`<br>`packages/server/src/domains/contacts/contact.service.ts`<br>`packages/server/src/api/routes/*`<br>`packages/server/tests/*` | Implemented WP-03 Core Property, Tenancy & Contact Backend Services. Created TypeScript domain services replacing legacy PHP database classes (`rnt_properties.class.php`, `rnt_tenants.class.php`, `rnt_agreement.class.php`) with PostGIS spatial point creation and GeoJSON queries, optimistic concurrency checking via `updated_at` (409 Conflict), automatic single-unit creation for `units == 1`, multi-tenant business unit isolation, lease agreement state machine (`VACANT` $\leftrightarrow$ `OCCUPIED`), agreement action logging, and RESTful API endpoints with Express. Added automated test suite supporting `--grep "Property|Tenancy"`. |
| **2026-11-29** | `packages/web/package.json`<br>`packages/web/nuxt.config.ts`<br>`packages/web/components/*`<br>`packages/web/pages/*`<br>`packages/web/stores/*`<br>`packages/web/server/api/*`<br>`packages/web/tests/*` | Implemented WP-06 Responsive Nuxt 3 / Vue 3 / shadcn-vue UI & Management Dashboard. Replaced all 179 legacy Smarty templates and dynamic Oracle CMS menus with modular Vue 3 `<script setup>` components, Tailwind styling, Pinia multi-portfolio stores (`stores/properties.ts`, `stores/copilot.ts`), responsive dashboard shell (`layouts/default.vue`), Property Directory and unit matrix with PostGIS GIS preview (`pages/properties/*`), Billing & Rent Roll hub (`pages/billing/*`), General Ledger Trial Balance with zero-variance debit/credit parity indicator banner (`pages/accounting/trial-balance.vue`), and AI Intelligence Hub (`pages/ai-assistant.vue`) with natural language Copilot dialog and multimodal vendor bill OCR intake dropzone. Added Vitest unit test suites covering components, stores, and double-entry arithmetic. |
| **2026-11-29** | `packages/server/package.json`<br>`packages/server/src/types/ai.types.ts`<br>`packages/server/src/ai/document_intake.service.ts`<br>`packages/server/src/ai/payment_matcher.service.ts`<br>`packages/server/src/ai/transaction_copilot.service.ts`<br>`packages/server/src/ai/yardi_ingestion.service.ts`<br>`packages/server/src/api/routes/ai.router.ts`<br>`packages/server/tests/ai_copilot.test.ts` | Implemented WP-05 Document OCR, Smart Payment Allocation & Natural Language Copilot. Created DocumentIntakeService for multimodal bill/invoice OCR extraction, JSON schema validation, arithmetic balance checking, and fuzzy matching to draft AP bills; PaymentMatcherService for bank feed/Zelle memo parsing and FIFO allocation recommendations; TransactionCopilotService for natural language prompt resolution ("Daryl Terrace paid their rent on the 23rd" -> interactive confirmation card -> database commit); and YardiIngestionService for 2026-2027 interim backfill and deterministic reconciliation reporting. Added 20 automated tests in ai_copilot.test.ts and integrated with unified test runner. |
| **2026-11-29** | `packages/database/migrations/004_accounting_optimizations.sql`<br>`packages/database/tests/schema_validation.test.ts`<br>`packages/server/src/domains/accounting/accounting.service.ts`<br>`packages/server/src/domains/billing/billing.service.ts`<br>`packages/server/src/domains/payments/payment.service.ts`<br>`packages/server/src/domains/payables/payable.service.ts`<br>`packages/server/src/api/routes/accounting.router.ts`<br>`packages/server/src/app.ts`<br>`packages/server/src/index.ts`<br>`packages/server/tests/accounting_engine.test.ts`<br>`packages/server/tests/run_tests.ts` | Implemented WP-04 General Ledger, Billing & Double-Entry Accounting Service. Deconstructed legacy PL/SQL packages `RNT_LEDGER_PKG` (1,187 LOC), `RNT_ACCOUNTS_RECEIVABLE_PKG` (1,070 LOC), and `RNT_PAYMENTS_PKG` (420 LOC) into TypeScript services. Implemented atomic double-entry journal postings with debit != credit account validation, closed-period lockouts, trial balance zero-variance calculation, monthly rent roll generator with duplicate-prevention idempotency, zero-dollar subsidized Section 8 charge support, FIFO payment allocation engine with row-locking (`FOR UPDATE`), Accounts Payable bill recording (APS) and disbursement tracking (APP), property P&L calculations, Express REST router endpoints (`/api/v1/ledger`, `/api/v1/billing`, `/api/v1/payments`, `/api/v1/payables`), migration 004 covering performance indexes, and comprehensive test suite integrated with `run_tests.ts` supporting `--grep "Accounting|Billing|Payment"`. |
| **2026-11-30** | `docs/projects/property-management/01-requirements-sow.md`<br>`docs/projects/property-management/02-designs/01-core-schema-tdd.md`<br>`docs/projects/property-management/02-designs/02-application-services-tdd.md`<br>`packages/database/migrations/001_initial_schema.sql`<br>`packages/database/migrations/002_views.sql`<br>`tools/migration/etl_pipeline.py`<br>`tools/migration/test_etl_pipeline.py` | Restored business unit self-referencing organizational hierarchy (`parent_business_id`) and documented user context model dependency (VIS-MIG-009). Preserved `parent_business_id` in `rnt_business_units` with foreign key and index `idx_rnt_business_units_parent`. Added recursive CTE view `v_business_units_hierarchy` replacing legacy `CONNECT BY PRIOR business_id = parent_business_id` (`RNT_BUSINESS_UNITS_V`). Updated ETL pipeline to map Oracle legacy `0` / `-1` parent IDs to `NULL`, preserving root portfolio vs child operating entity relationships. Documented parent-to-child privilege cascading in application services and requirements. |
| **2026-12-01** | `packages/database/migrations/*`<br>`packages/database/seeds/*`<br>`packages/database/src/*`<br>`packages/database/tests/schema_validation.test.ts` | Completed Phase 3 implementation for Work Package `wp-01-schema` (Target PostgreSQL Schema & Migration Scripts). Verified all 37 active operational and navigation tables (including multi-tenant RBAC, Section 8, valuation log, and 5 dynamic navigation menu tables: `rnt_menu_tabs`, `rnt_menu_roles`, `rnt_menus`, `rnt_menu_pages`, `rnt_menu_links`), PostGIS `geometry(Point, 4326)` spatial indexes, automatic `updated_at` triggers, 6 ANSI SQL views (including dynamic balances `v_account_period_balances` and recursive hierarchy `v_business_units_hierarchy`), zero-amount charge checks (`amount >= 0`), covering performance indexes (`004_accounting_optimizations.sql`), JSON seed fixtures (`default_accounts.json`, `default_pt_rules.json`, `payment_types.json`, `user_roles.json`, `navigation_menus.json`), and migration/seed runners with dry-run support. Passed schema validation tests. |
| **2026-12-01** | `tools/migration/etl_pipeline.py`<br>`tools/migration/test_etl_pipeline.py`<br>`tools/migration/config.py`<br>`tools/migration/reset-sequences.sql`<br>`tools/migration/run-dryrun.sh` | Completed Phase 3 implementation for Work Package `wp-02-data-migration` (Oracle to PostgreSQL Data Extraction & Loading Pipeline). Executed and verified self-contained, pure thin-mode Python streaming ETL pipeline (`python-oracledb` pure thin mode + `psycopg3` direct memory COPY) across all 37 operational and navigation tables in 5 non-decreasing topological tiers. Verified dynamic sequence synchronization (`tools/migration/reset-sequences.sql`), parameterized date cutoff filtering (`<= 2025-12-31 23:59:59`) with Oracle bind variables (`:date_cutoff`), deterministic PostGIS spatial extraction via `SDO_UTIL.TO_WKTGEOMETRY`, loan negative balance clamping (`GREATEST(NVL(PRINCIPAL_BALANCE, 0.00), 0.00)`), zero-dollar AR/AP charge handling, automated pre-load truncation (`TRUNCATE ... RESTART IDENTITY CASCADE`) for clean re-runnability, multi-environment runner (`run-dryrun.sh`) supporting testbed (`pdb22`) and production (`pdb21`), and passed all 45 automated unit and pipeline validation tests. |
| **2026-12-01** | `packages/server/src/domains/navigation/*`<br>`packages/server/src/api/routes/navigation.router.ts`<br>`packages/server/src/domains/contacts/*`<br>`packages/server/src/app.ts`<br>`packages/server/tests/*`<br>`packages/web/stores/navigation.ts`<br>`packages/web/layouts/default.vue` | Implemented application code updates to reflect the updated data model: Added `NavigationService` and Express REST router (`/api/v1/navigation/roles`, `/api/v1/navigation/tabs`, `/api/v1/navigation/tree`, `/api/v1/navigation/menus/:tabName`, `/api/v1/navigation/pages/:tabName/:menuName/:pageName`) querying `rnt_menu_tabs`, `rnt_menu_roles`, `rnt_menus`, `rnt_menu_pages`, `rnt_menu_links`, and `rnt_user_roles`. Updated `ContactService` and contact router with hierarchical business unit support (`parentBusinessId`, `createBusinessUnit`, `getBusinessUnitsHierarchy` querying `v_business_units_hierarchy`, `getAccessibleBusinessUnitIds`). Added Pinia reactive navigation store (`packages/web/stores/navigation.ts`) and integrated role persona switcher (OWNER, MANAGER, BOOKKEEPING, BUYER, ADMIN) into the web application header shell (`packages/web/layouts/default.vue`). Updated integration tests with full test coverage. |
| **2026-12-02** | `packages/database/migrations/001_initial_schema.sql`<br>`packages/database/migrations/005_navigation_menus.sql`<br>`packages/database/tests/schema_validation.test.ts`<br>`tools/migration/etl_pipeline.py`<br>`tools/migration/test_etl_pipeline.py`<br>`docs/projects/property-management/02-designs/01-core-schema-tdd.md` | Fixed `psycopg.errors.InvalidTextRepresentation: invalid input syntax for type integer: "0.5"` during COPY streaming of `rnt_menu_tabs`. Altered `display_seq` column type from `INTEGER` to `NUMERIC` across all navigation menu tables (`rnt_menu_tabs`, `rnt_menus`, `rnt_menu_pages`, `rnt_menu_links`) in `001_initial_schema.sql` and `005_navigation_menus.sql`. Added idempotent `display_seq` type check and migration to `NUMERIC` in `ensure_target_constraints()` in `etl_pipeline.py` and migration `005` to fix pre-existing databases before loading. |
| **2026-12-02** | `packages/server/src/domains/navigation/*`<br>`packages/server/src/domains/contacts/*`<br>`packages/server/src/api/routes/*`<br>`packages/server/src/app.ts`<br>`packages/server/tests/*`<br>`docs/projects/property-management/02-designs/work-packages/wp-03-backend-domain-services.md`<br>`docs/projects/property-management/02-designs/02-application-services-tdd.md`<br>`docs/projects/property-management/02-designs/implementation-plan.md` | Completed WP-03 rework incorporating Navigation and Business Unit schema changes from WP-01 and WP-02. Enhanced `NavigationService` and `navigation.router.ts` with complete Level 3 menu, page, link, and tab administrative lifecycle (`createMenu`, `deleteMenu`, `createPage`, `deletePage`, `createLink`, `deleteLink`, `deleteTab`) replacing legacy `RNT_MENUS_PKG` and `RNT_MENU_TABS_PKG`. Enhanced `ContactService` and business unit endpoints with full portfolio hierarchy lifecycle: `updateBusinessUnit` with optimistic concurrency (`If-Match`), circular reference prevention, parent-scope name uniqueness (`RNT_BUSINESS_UNITS_PKG.check_unique`); `deleteBusinessUnit` with deletion guards (properties, child units, assigned users, ledger transactions matching `RNT_BUSINESS_UNITS_PKG.delete_row`); and `getPropertiesForBusinessUnit` grouping properties across portfolio subtrees (`Menu3.class.php` parity). Added dedicated `navigation.service.test.ts` test suite, expanded `contact.service.test.ts` and `api.test.ts`, and updated WP-03 specification, application services TDD, and implementation plan. |
| **2026-12-02** | `docs/projects/property-management/02-designs/work-packages/wp-06-web-frontend.md`<br>`docs/projects/property-management/02-designs/implementation-plan.md`<br>`docs/projects/property-management/program.json` | Updated WP-06 web frontend specification and project architecture to document the 3-tier dynamic navigation system (Level 1 root tabs, Level 2 subtabs, and Level 3 contextual side menus), role persona switching (RBAC), and portfolio hierarchy selector (`rnt_business_units.parent_business_id`). Formally decoupled WP-06 dependencies: established WP-03 as the primary prerequisite for the application shell, navigation framework, and core property/tenant views, while scoping WP-04 (accounting/GL) and WP-05 (AI copilot) to their specific child views. Updated program manifest and implementation plan dependency graph. |
| **2026-12-07** | `packages/web/layouts/default.vue`<br>`packages/web/stores/navigation.ts`<br>`packages/web/stores/properties.ts`<br>`packages/web/server/api/business-units/index.get.ts`<br>`packages/web/server/api/v1/navigation/menus/[tabName].get.ts`<br>`packages/web/server/api/v1/navigation/tabs.get.ts`<br>`packages/web/tests/stores/navigation.spec.ts`<br>`packages/web/tests/pages/properties.spec.ts` | Completed implementation of WP-06 3-tier dynamic navigation and management dashboard. Built unified application shell (`layouts/default.vue`) with Level 1 macro domain tabs, Level 2 functional subtabs bar, Level 3 collapsible contextual sidebar, runtime role persona switcher (RBAC) with instant reactive update, and hierarchical portfolio selector (`FolderTree` with parent/child indentation). Enhanced `stores/navigation.ts` with typed 3-tier navigation tree, subtab resolution, and contextual menu state. Added `parentBusinessId` mapping to `stores/properties.ts` and Nitro proxy `/api/business-units`. Added Nitro route `/api/v1/navigation/menus/[tabName]` and resilient offline fallbacks. Added automated Vitest test suites (`navigation.spec.ts`, `properties.spec.ts`) with all 14 tests passing and clean Nuxt 3 production build. |
| **2026-12-08** | `packages/web/layouts/default.vue`<br>`packages/web/stores/properties.ts`<br>`packages/web/server/api/properties/index.get.ts`<br>`packages/web/server/api/properties/[id].get.ts`<br>`packages/web/pages/properties/index.vue`<br>`packages/web/pages/properties/[id].vue`<br>`packages/web/tests/pages/properties.spec.ts`<br>`docs/projects/property-management/02-designs/work-packages/wp-06-web-frontend.md` | Addressed review findings and restored legacy PHP left menu property switching behavior (`code/php/classes/Menu3.class.php`, `left.tpl`, `header_units.tpl`). Built contextual property switcher sidebar in `layouts/default.vue` allowing instant property switching within the active business unit / portfolio hierarchy. Enhanced `stores/properties.ts` with `selectedPropertyId`, `selectedProperty`, `descendantBusinessUnitIds`, `sidebarProperties`, `sidebarPropertiesGrouped` (grouped by business unit), and reactive property synchronization. Updated `pages/properties/[id].vue` with reactive `propertyId` computed watcher and automatic portfolio synchronization. Relaxed `businessId` requirement in `/api/properties` proxy. Added automated unit tests validating left menu property switching. |
