# Visulate Codebase

## Functional Overview
This is the root directory of the Visulate repository (`property_mgmt`), organizing the full lifecycle of the Visulate Property Management platform. The repository co-locates the legacy Oracle PL/SQL and PHP web application alongside the modernized multi-package TypeScript/Vue platform, SQL schema migrations, Python data-migration ETL tooling, architectural design documentation, and historical functional specifications.

## Getting Started (Development Environment)
This quickstart covers running the modernized application stack (`packages/database`, `packages/server`, and `packages/web`) locally. For full DBA provisioning, PostgreSQL tuning, Google Drive/GCS storage setup, and troubleshooting, see [`docs/projects/property-management/04-install-guide.md`](docs/projects/property-management/04-install-guide.md).

### Prerequisites
* **PostgreSQL 14+** (target **16.2+**) with **PostGIS 3.2+** (target **3.4+**) — local installation or Docker (`postgis/postgis:16-3.4-alpine`).
* **Node.js 18 LTS+** (target **20 LTS+**) and **npm 9+** (target **10+**).
* **Python 3.9+** (target **3.11+**) — *optional*, only required for running the legacy Oracle-to-PostgreSQL streaming ETL pipeline (`tools/migration/`).

### 1. Configure Environment Variables
Configuration uses a dual-layer hierarchy with precedence `process.env > .env > config/default.env`:
* `config/default.env` (tracked): non-sensitive defaults (ports, database host/name, storage driver, AI model settings).
* `.env` (gitignored): local secrets and overrides created from `.env.example`.

```bash
cp .env.example .env
chmod 600 .env
```

Edit `.env` to set at minimum your PostgreSQL credentials (`DB_USER`, `DB_PASSWORD`) and auth secrets (`JWT_SECRET`, `REFRESH_TOKEN_SECRET`, `SESSION_SECRET`). Wrap passwords containing `#` or special characters in double quotes (e.g., `DB_PASSWORD="your_secure#password"`).

| Variable | Default (`config/default.env`) | Purpose |
| :--- | :--- | :--- |
| `DB_HOST` / `DB_PORT` / `DB_NAME` | `localhost` / `5432` / `property_mgmt` | Target PostgreSQL connection (`DATABASE_URL` or `PG*` vars also supported) |
| `DB_USER` / `DB_PASSWORD` | `rntmgr_app` / *(set in `.env`)* | DB role (`DB_USER=postgres` or `PGUSER=postgres` required for initial migrations) |
| `API_PORT` (or `SERVER_PORT`) | `4004` | Backend Express API listen port (`API_URL=http://localhost:4004`) |
| `PORT` / `HOST` | `3003` / `0.0.0.0` | Nuxt 3 web frontend listen port & bind host (`APP_URL=http://localhost:3003`) |
| `CORS_ORIGIN` | `http://localhost:3003` | Allowed frontend origin(s) for `packages/server` |
| `BACKEND_API_URL` | `http://localhost:4004` | Upstream backend URL for Nuxt Nitro `/api/*` proxy (falls back to `API_URL`) |
| `STORAGE_DRIVER` / `UPLOAD_DIR` | `local` / `./uploads` | File storage (`local`, `google_drive`, or `gcs`) |
| `GEMINI_API_KEY` / `AI_COPILOT_ENABLED` | *(set in `.env`)* / `true` | Optional Gemini API key for multimodal OCR & AI Copilot (`AI_DEFAULT_MODEL=gemini-3.8-flash`) |

### 2. Provision PostgreSQL
Start PostgreSQL locally (or launch a PostGIS container) and create the `property_mgmt` database:

```bash
# Option A: Local PostgreSQL cluster
createdb -h localhost -p 5432 -U postgres property_mgmt

# Option B: Docker quickstart (creates property_mgmt automatically)
docker run -d \
  --name property-mgmt-postgres \
  -e POSTGRES_DB=property_mgmt \
  -e POSTGRES_USER=postgres \
  -e POSTGRES_PASSWORD=your_secure_password \
  -p 5432:5432 \
  postgis/postgis:16-3.4-alpine
```

> **Privilege Note**: Initial migrations install extensions (`postgis`, `uuid-ossp`, `pgcrypto`), which requires superuser privileges (`postgres`). For least-privilege runtime setup of `rntmgr_app`, see Section 3.2 of `docs/projects/property-management/04-install-guide.md`.

### 3. Install Package Dependencies
There is no root `package.json`; install dependencies for each package under `packages/`:

```bash
npm --prefix packages/database install
npm --prefix packages/server install
npm --prefix packages/web install
```

### 4. Run Schema Migrations & Seed Data
Apply sequential SQL migrations (`001`–`007`), then optionally load baseline reference fixtures (user roles, navigation menus, payment types, default chart of accounts, and GL posting rules) for a fresh standalone development database:

```bash
# Apply SQL schema migrations (superuser required for extension creation)
PGUSER=postgres npm --prefix packages/database run migrate

# Optional: inspect and load seed reference data (standalone/fresh dev setup)
npm --prefix packages/database run seed:dry-run
npm --prefix packages/database run seed
```

### 5. Optional: Legacy Oracle Data Migration (ETL)
To populate PostgreSQL from a legacy Oracle `RNTMGR2` schema instead of using standalone seed data, configure `ORACLE_*` variables in `.env` and run the thin-mode Python streaming ETL pipeline (requires schema migrations from Step 4 to be applied first):

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r tools/migration/requirements.txt

# Validate topological tiers and SQL queries offline
python3 tools/migration/etl_pipeline.py --dry-run

# Run live streaming ETL (truncates target tables by default; pass --no-truncate to append)
bash tools/migration/run-dryrun.sh testbed
# Or directly: python3 tools/migration/etl_pipeline.py
```

### 6. Start Backend & Frontend Services
Run the backend API server (`:4004`) and Nuxt 3 web frontend (`:3003`) in two terminals:

```bash
# Terminal 1 — Backend API & AI Services (http://localhost:4004)
npm --prefix packages/server start

# Terminal 2 — Nuxt 3 Web Frontend with HMR (http://localhost:3003)
npm --prefix packages/web run dev
```

Open **`http://localhost:3003`** in your browser. Nuxt's Nitro server proxies `/api/*` requests to the backend on `http://localhost:4004`.

*(For production builds: `npm --prefix packages/server run build && node packages/server/dist/index.js` and `npm --prefix packages/web run build && npm --prefix packages/web run preview`.)*

### 7. Health Check & Smoke Verification
With both servers running, verify connectivity:

```bash
# Backend health & PostgreSQL connectivity (expects {"status":"ok","database":"connected",...})
curl -s http://localhost:4004/health

# Backend REST API smoke check
curl -s http://localhost:4004/api/v1/properties

# Frontend HTTP availability (expects HTTP/1.1 200 OK)
curl -sI http://localhost:3003
```

### 8. Run Tests & Type Checks
```bash
# Database static schema validation
npm --prefix packages/database test

# Backend test suite (full, accounting engine, and AI copilot)
npm --prefix packages/server test
npm --prefix packages/server run test:accounting
npm --prefix packages/server run test:ai

# Frontend unit tests (Vitest) and Vue/TypeScript type check
npm --prefix packages/web test
npm --prefix packages/web run typecheck

# Optional: Python ETL pipeline unit tests
python3 -m unittest discover -s tools/migration -p "test_*.py" -v
```

## Files & Component Responsibilities
No standalone application source files reside directly in the root directory. Instead, this directory serves as the top-level organizational boundary, segregating legacy source code, modern application packages, configuration, documentation, specifications, and migration utilities into dedicated subdirectories:

| Path | Type | Primary Responsibility |
| :--- | :--- | :--- |
| `code/` | Directory | Legacy application implementation containing Oracle PL/SQL packages, SQL reports, and PHP web/database access classes. |
| `config/` | Directory | Repository-level and environment configuration files. |
| `docs/` | Directory | Modernization documentation, including technical design documents (TDDs), work packages, data migration plans, and installation guides. |
| `packages/` | Directory | Modernized application workspaces comprising SQL database migrations/seeding (`database`), domain-driven TypeScript backend services (`server`), and the Vue web frontend (`web`). |
| `specs/` | Directory | Legacy functional specifications, bookkeeping/domain design documents, and analytical SQL scripts. |
| `tools/` | Directory | Supporting engineering and data-migration utilities, including the Python ETL pipeline for transitioning legacy data. |

## Database Dependencies & Interactions
While no database operations are executed directly from the root directory, the codebase as a whole targets the `property_mgmt` database (`PUBLIC` schema) across 45 indexed database objects (38 tables, 6 views, and 1 function). Both the legacy stack (`code/database/plsql/`, `code/php/classes/database/`) and the modernized stack (`packages/database/`, `packages/server/src/domains/`, `tools/migration/`) interact with this shared domain model:

### Core Tables by Domain
*   **Properties & Assets**: `RNT_PROPERTIES`, `RNT_PROPERTY_UNITS`, `RNT_PROPERTY_VALUE`, `RNT_PROPERTY_PHOTOS`, `RNT_PROPERTY_EXPENSES`, `RNT_EXPENSE_ITEMS`, `RNT_LOANS`
*   **Business Units, Contacts & Suppliers**: `RNT_BUSINESS_UNITS`, `RNT_PEOPLE`, `RNT_PEOPLE_BU`, `RNT_LEADS`, `RNT_LEAD_ACTIONS`, `RNT_SUPPLIERS_ALL`, `RNT_BU_SUPPLIERS`, `RNT_SECTION8_OFFICES`, `RNT_SECTION8_OFFICES_BU`
*   **Tenancy & Leasing**: `RNT_TENANCY_AGREEMENT`, `RNT_TENANT`, `RNT_AGREEMENT_ACTIONS`, `RNT_DOC_TEMPLATES`
*   **Accounting, Billing, Payables & Payments**: `RNT_ACCOUNTS`, `RNT_ACCOUNT_PERIODS`, `RNT_LEDGER_ENTRIES`, `RNT_ACCOUNTS_RECEIVABLE`, `RNT_ACCOUNTS_PAYABLE`, `RNT_PAYMENTS`, `RNT_PAYMENT_ALLOCATIONS`, `RNT_PAYMENT_TYPES`, `RNT_PT_RULES`
*   **Users, Roles & Navigation**: `RNT_USERS`, `RNT_USER_ROLES`, `RNT_USER_ASSIGNMENTS`, `RNT_MENUS`, `RNT_MENU_TABS`, `RNT_MENU_PAGES`, `RNT_MENU_LINKS`, `RNT_MENU_ROLES`
*   **Schema Versioning**: `SCHEMA_MIGRATIONS` (managed by `packages/database/src/migrate.ts`)

### Database Views & Functions
*   **Views** (defined in `packages/database/migrations/002_views.sql` and refined in `006_business_units_schema_cleanup.sql`):
    *   `V_ACTIVE_TENANCY_AGREEMENTS` (consumed by `tenancy.service.ts`)
    *   `V_BUSINESS_UNITS_HIERARCHY` (consumed by `contact.service.ts`)
    *   `V_AR_AGING`, `V_ACCOUNT_PERIOD_BALANCES`, `V_LEDGER_TRANSACTIONS`, `V_PROPERTIES_SUMMARY`
*   **Functions**:
    *   `SET_UPDATED_AT` (defined in `packages/database/migrations/001_initial_schema.sql` for timestamp maintenance)

### Interaction Patterns
*   **Legacy Layer (`code/`)**: Encapsulates business logic in Oracle PL/SQL packages (`code/database/plsql/rnt_*_pkg.sql`, `mls_*_pkg*.sql`) and SQL reports (`code/database/reports/tax_summary.sql`), accessed by PHP data-access classes (`code/php/classes/database/rnt_*.class.php`).
*   **Modernized Layer (`packages/`)**: Manages schema DDL, views, cleanup migrations, and seed data in `packages/database/`, while `packages/server/src/domains/` implements TypeScript domain services (`accounting`, `billing`, `contacts`, `navigation`, `payables`, `payments`, `properties`, `tenancy`) plus AI-assisted transaction tooling (`packages/server/src/ai/transaction_copilot.service.ts`).
*   **ETL Layer (`tools/`)**: `tools/migration/etl_pipeline.py` extracts and loads core financial and entity tables (`RNT_ACCOUNTS_PAYABLE`, `RNT_ACCOUNTS_RECEIVABLE`, `RNT_PAYMENTS`, `RNT_PAYMENT_ALLOCATIONS`, `RNT_PEOPLE_BU`) during migration.

## Submodules / Subdirectories
*   **`code/`**: Houses the legacy Visulate Property Management codebase, including Oracle PL/SQL packages (`code/database/plsql/`), SQL reports (`code/database/reports/`), and PHP application and database classes (`code/php/classes/`).
*   **`config/`**: Stores shared configuration files supporting repository tooling and application environments.
*   **`docs/`**: Contains project documentation under `docs/projects/property-management/`, including core schema and application-service technical design documents (`01-core-schema-tdd.md`, `02-application-services-tdd.md`), data migration planning (`data-migration-plan.md`), implementation work packages (`wp-01-schema.md`, `wp-04-accounting-ledger-engine.md`, `wp-06-web-frontend.md`), and the installation guide (`04-install-guide.md`).
*   **`packages/`**: Contains the modernized application monorepo:
    *   `packages/database/`: Versioned SQL migrations (`001_initial_schema.sql`, `002_views.sql`, `006_business_units_schema_cleanup.sql`, `007_navigation_cleanup.sql`), TypeScript migration/seeding runners (`migrate.ts`, `seed.ts`), and schema validation tests.
    *   `packages/server/`: Domain-driven TypeScript API services (`accounting`, `billing`, `contacts`, `navigation`, `payables`, `payments`, `properties`, `tenancy`), AI transaction copilot service, and integration test helpers.
    *   `packages/web/`: Vue-based web frontend (e.g., `layouts/default.vue` integrating with dynamic navigation menus).
*   **`specs/`**: Central archive for legacy functional specifications and domain design documents (such as `Bookkeeping/general_ledger.doc`, `buyer_role/property_analysis.doc`, `advertise_properties.doc`) and standalone analytical SQL scripts (`vacancy_rate.sql`).
*   **`tools/`**: Houses operational and migration scripts, notably the Python ETL pipeline (`tools/migration/etl_pipeline.py`) and its test suite (`tools/migration/test_etl_pipeline.py`).

## Maintenance & Modernization Notes
*   **Co-Located Legacy and Modern Stacks**: The repository currently maintains both the legacy Oracle PL/SQL + PHP implementation (`code/`) and the modernized SQL/TypeScript/Vue platform (`packages/`). Developers should treat `packages/` as the target architecture and avoid adding new features to `code/` unless required for legacy parity or bug fixes.
*   **Schema Parity & Migration Discipline**: Any changes to core `RNT_*` tables or `V_*` views must be introduced as incremental SQL migrations under `packages/database/migrations/` (tracked via `SCHEMA_MIGRATIONS`), validated with `packages/database/tests/schema_validation.test.ts`, and reflected in `tools/migration/etl_pipeline.py` so legacy-to-modern data transfers remain consistent.
*   **Business Logic Migration from PL/SQL**: Financial workflows—especially general ledger posting (`RNT_LEDGER_ENTRIES`, `RNT_PT_RULES`), accounts receivable/payable tracking, and payment allocations—span legacy PL/SQL packages (`rnt_ledger_pkg.sql`, `rnt_accounts_receivable_pkg.sql`, `rnt_accounts_payable_pkg.sql`) and new TypeScript services (`accounting.service.ts`, `billing.service.ts`, `payable.service.ts`, `payment.service.ts`). Verify functional and accounting parity against `docs/projects/property-management/02-designs/` before retiring legacy routines.
*   **Navigation & Schema Cleanup**: Recent migrations (`006_business_units_schema_cleanup.sql`, `007_navigation_cleanup.sql`) actively simplify legacy Oracle structures (`RNT_BUSINESS_UNITS`, `RNT_MENU_TABS`). Ensure downstream queries in `packages/server/` and `packages/web/` stay synchronized with these cleanups.
