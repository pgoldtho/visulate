# `@visulate/database` (`packages/database`)

## Functional Overview

The `packages/database` directory houses the `@visulate/database` TypeScript package, which serves as the foundational PostgreSQL database layer for the modernized Visulate Property Management platform. It encapsulates the complete relational schema definition (migrated from the legacy Oracle database), sequential SQL migrations, static seed fixtures, connection pooling utilities, and schema validation tests.

The package provides CLI scripts for compiling TypeScript exports, applying schema migrations, seeding baseline reference data (including dry-run support), and running static schema validation checks:

- `npm run build` — Compiles TypeScript sources into `./dist` with type declarations (`dist/index.d.ts`).
- `npm run migrate` — Executes sequential SQL migrations via `ts-node src/migrate.ts`.
- `npm run seed` — Populates baseline reference datasets via `ts-node src/seed.ts`.
- `npm run seed:dry-run` — Validates seed execution without committing changes (`ts-node src/seed.ts --dry-run`).
- `npm test` / `npm run test:schema` — Runs static schema and seed validation tests (`ts-node tests/schema_validation.test.ts`).

## Files & Component Responsibilities

| File | Responsibility |
| :--- | :--- |
| `package.json` | Defines the `@visulate/database` (v1.0.0) package manifest, entry points (`dist/index.js`, `dist/index.d.ts`), lifecycle scripts (`build`, `migrate`, `seed`, `seed:dry-run`, `test:schema`, `test`), runtime dependencies (`pg`, `dotenv`), and TypeScript development dependencies. |
| `package-lock.json` | Locks exact dependency versions and integrity hashes (lockfile v3) for deterministic installs of `pg`, `dotenv`, `typescript`, `ts-node`, and type definitions. |
| `tsconfig.json` | Configures the TypeScript compiler targeting `ES2022` and `commonjs` modules with `strict` type-checking, `.d.ts` declaration generation, output directory `./dist`, and source inclusion across `src/**/*` and `tests/**/*`. |

## Database Dependencies & Interactions

The root configuration files (`package.json`, `package-lock.json`, `tsconfig.json`) do not directly query the database. Instead, this package as a whole owns, initializes, and validates the modernized PostgreSQL `property_mgmt` (`PUBLIC`) schema through its `migrations/`, `src/`, `seeds/`, and `tests/` subdirectories.

### Managed Database Objects

- **Migration Metadata Table**:
  - `SCHEMA_MIGRATIONS` — Created and updated by `src/migrate.ts` to track applied SQL migration scripts.
- **Core Operational Tables (`migrations/001_initial_schema.sql`, refined in `002`–`007`)**:
  - **Organization, Users & Navigation**: `RNT_BUSINESS_UNITS`, `RNT_USERS`, `RNT_USER_ROLES`, `RNT_USER_ASSIGNMENTS`, `RNT_MENUS`, `RNT_MENU_TABS`, `RNT_MENU_PAGES`, `RNT_MENU_LINKS`, `RNT_MENU_ROLES`.
  - **Properties & Portfolio**: `RNT_PROPERTIES`, `RNT_PROPERTY_UNITS`, `RNT_PROPERTY_EXPENSES`, `RNT_EXPENSE_ITEMS`, `RNT_PROPERTY_VALUE`, `RNT_PROPERTY_PHOTOS`, `RNT_LOANS`.
  - **Contacts, Leads & Vendors**: `RNT_PEOPLE`, `RNT_PEOPLE_BU`, `RNT_LEADS`, `RNT_LEAD_ACTIONS`, `RNT_SUPPLIERS_ALL`, `RNT_BU_SUPPLIERS`, `RNT_SECTION8_OFFICES`, `RNT_SECTION8_OFFICES_BU`.
  - **Tenancy & Agreements**: `RNT_TENANT`, `RNT_TENANCY_AGREEMENT`, `RNT_AGREEMENT_ACTIONS`, `RNT_DOC_TEMPLATES`.
  - **Accounting, Billing & Payments**: `RNT_ACCOUNTS`, `RNT_ACCOUNT_PERIODS`, `RNT_PAYMENT_TYPES`, `RNT_PT_RULES`, `RNT_ACCOUNTS_RECEIVABLE`, `RNT_ACCOUNTS_PAYABLE`, `RNT_PAYMENTS`, `RNT_PAYMENT_ALLOCATIONS`, `RNT_LEDGER_ENTRIES`.
- **Database Views (`migrations/002_views.sql`, updated in `006_business_units_schema_cleanup.sql`)**:
  - `V_ACTIVE_TENANCY_AGREEMENTS`, `V_AR_AGING`, `V_ACCOUNT_PERIOD_BALANCES`, `V_LEDGER_TRANSACTIONS`, `V_PROPERTIES_SUMMARY`, `V_BUSINESS_UNITS_HIERARCHY`.
- **Database Functions**:
  - `SET_UPDATED_AT` — Trigger function defined in `migrations/001_initial_schema.sql` for maintaining update timestamps.

### Downstream Codebase Consumers

The database objects managed by `@visulate/database` are consumed directly by:
- **`packages/server`**: Domain services (`accounting`, `billing`, `contacts`, `navigation`, `payables`, `payments`, `properties`, `tenancy`), AI services (`transaction_copilot.service.ts`), and integration test harnesses (`packages/server/tests/test_helper.ts`).
- **`packages/web`**: Navigation rendering (`layouts/default.vue` referencing `RNT_MENUS` data).
- **`tools/migration`**: ETL migration scripts (`etl_pipeline.py`, `test_etl_pipeline.py`) moving historical Oracle data into tables such as `RNT_ACCOUNTS_PAYABLE`, `RNT_ACCOUNTS_RECEIVABLE`, `RNT_PAYMENTS`, `RNT_PAYMENT_ALLOCATIONS`, and `RNT_PEOPLE_BU`.

## Submodules / Subdirectories

- **[`migrations/`](./migrations)**: Contains the sequential PostgreSQL 16+ SQL migration scripts (`001`–`007`) that create, index, refine, and normalize the 37 operational tables, 6 reporting views, accounting constraints, and navigation hierarchy for the modernized Visulate Property Management database.
- **[`seeds/`](./seeds)**: Provides the static JSON seed datasets for system user roles, hierarchical navigation menus, payment types, default chart of accounts, and GL posting rules used by `packages/database/src/seed.ts` to initialize the property management database.
- **[`src/`](./src)**: Provides the core TypeScript utilities for PostgreSQL connection pooling, layered environment configuration, schema migration execution (`SCHEMA_MIGRATIONS`), and baseline reference data seeding across business units, accounting, user roles, and navigation tables.
- **[`tests/`](./tests)**: Houses static schema validation tests (`schema_validation.test.ts`) that verify the presence and SQL structure of database migrations and seeds, including definitions and cleanup rules for `RNT_BUSINESS_UNITS` and `RNT_MENU_TABS`.

## Maintenance & Modernization Notes

- **Forward-Only Migration Discipline**: Schema changes must be introduced as newly numbered SQL scripts in `migrations/` rather than mutating already-applied migrations, since `src/migrate.ts` tracks applied scripts in `SCHEMA_MIGRATIONS`.
- **Schema & Seed Synchronization**: Whenever modifying structural definitions (such as `RNT_BUSINESS_UNITS`, `RNT_MENU_TABS`, `RNT_ACCOUNTS`, or `RNT_PT_RULES`), update corresponding JSON fixtures in `seeds/`, seeding logic in `src/seed.ts`, and static assertions in `tests/schema_validation.test.ts`. Run `npm run test:schema` and `npm run seed:dry-run` before committing.
- **Cross-Package Compatibility**: Because `packages/server` services and `tools/migration/etl_pipeline.py` depend directly on PostgreSQL table and view contracts (such as `V_ACTIVE_TENANCY_AGREEMENTS` and `V_BUSINESS_UNITS_HIERARCHY`), any breaking column or view change must be coordinated across the server domain services and ETL pipeline.
- **Build Artifact Exports**: Downstream workspace packages importing compiled utilities or types from `@visulate/database` rely on `dist/index.js` and `dist/index.d.ts`; run `npm run build` after changes to `src/`.
