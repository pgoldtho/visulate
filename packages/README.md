# Packages

## Functional Overview

The `packages` directory is the monorepo workspace root housing the modernized Visulate Property Management application stack. While the repository retains legacy PL/SQL packages (`code/database/plsql`) and PHP classes (`code/php`), `packages` contains the TypeScript and Vue-based replacement architecture separated into three cohesive tiers:

1. **Database (`packages/database`)**: Owns the relational schema migrations, analytical views, trigger functions, migration runner, seed data, and schema validation tests.
2. **Server (`packages/server`)**: Implements domain-driven TypeScript application services (accounting, billing, contacts, navigation, payables, payments, properties, tenancy) and AI-assisted transaction capabilities (`transaction_copilot.service.ts`) backed by the `property_mgmt` database.
3. **Web (`packages/web`)**: Provides the Vue-based web frontend layer (e.g., application layouts and UI views) consuming the backend services and navigation metadata.

---

## Files & Component Responsibilities

There are no standalone files directly within the `packages` directory. All source code, migrations, tests, and UI assets are organized inside its three child package subdirectories:

| Path | Type | Primary Responsibility |
| :--- | :--- | :--- |
| `packages/database/` | Subdirectory | SQL schema migrations, database views, migration tracking (`migrate.ts`), reference data seeding (`seed.ts`), and schema validation tests. |
| `packages/server/` | Subdirectory | Backend TypeScript domain services, AI copilot service, and integration test helpers interacting with the `property_mgmt` database. |
| `packages/web/` | Subdirectory | Vue frontend application layouts and user interface components. |

---

## Database Dependencies & Interactions

While `packages/` itself contains no direct source files, its child packages collectively define, seed, and operate against the `PUBLIC` schema of the `property_mgmt` database. The indexed database objects across `packages/*` fall into the following functional areas:

### 1. Schema Management & Triggers
- **`SCHEMA_MIGRATIONS` (TABLE)**: Managed by `packages/database/src/migrate.ts` to track applied SQL migrations.
- **`SET_UPDATED_AT` (FUNCTION)**: Defined in `packages/database/migrations/001_initial_schema.sql` for timestamp maintenance.

### 2. Core Property, Unit & Organization Model
- **Tables**: `RNT_BUSINESS_UNITS`, `RNT_PROPERTIES`, `RNT_PROPERTY_UNITS`, `RNT_PROPERTY_EXPENSES`, `RNT_EXPENSE_ITEMS`, `RNT_PROPERTY_VALUE`, `RNT_PROPERTY_PHOTOS`, `RNT_LOANS`, `RNT_DOC_TEMPLATES`.
- **Views**: `V_BUSINESS_UNITS_HIERARCHY`, `V_PROPERTIES_SUMMARY`.
- **Primary Consumers**: `packages/database/migrations/` (schema & views), `packages/database/src/seed.ts`, `property.service.ts`, `contact.service.ts`, `billing.service.ts`, `payable.service.ts`, `tenancy.service.ts`, `payment.service.ts`.

### 3. Tenancy, Contacts, Leads & Section 8
- **Tables**: `RNT_PEOPLE`, `RNT_PEOPLE_BU`, `RNT_TENANT`, `RNT_TENANCY_AGREEMENT`, `RNT_AGREEMENT_ACTIONS`, `RNT_LEADS`, `RNT_LEAD_ACTIONS`, `RNT_SECTION8_OFFICES`, `RNT_SECTION8_OFFICES_BU`.
- **Views**: `V_ACTIVE_TENANCY_AGREEMENTS`.
- **Primary Consumers**: `tenancy.service.ts`, `contact.service.ts`, `billing.service.ts`, `payment.service.ts`, and `packages/server/tests/test_helper.ts`.

### 4. Billing, Payments, Payables & Suppliers
- **Tables**: `RNT_ACCOUNTS_RECEIVABLE`, `RNT_ACCOUNTS_PAYABLE`, `RNT_PAYMENTS`, `RNT_PAYMENT_ALLOCATIONS`, `RNT_PAYMENT_TYPES`, `RNT_SUPPLIERS_ALL`, `RNT_BU_SUPPLIERS`.
- **Views**: `V_AR_AGING`.
- **Primary Consumers**: `billing.service.ts`, `payment.service.ts`, `payable.service.ts`, `accounting.service.ts`, and `packages/server/src/ai/transaction_copilot.service.ts` (`RNT_PAYMENTS`).

### 5. General Ledger & Accounting Engine
- **Tables**: `RNT_ACCOUNTS`, `RNT_ACCOUNT_PERIODS`, `RNT_LEDGER_ENTRIES`, `RNT_PT_RULES`.
- **Views**: `V_ACCOUNT_PERIOD_BALANCES`, `V_LEDGER_TRANSACTIONS`.
- **Primary Consumers**: `accounting.service.ts`, `packages/database/src/seed.ts`, and `packages/database/migrations/002_views.sql`.

### 6. Navigation, Users & Role-Based Access
- **Tables**: `RNT_USERS`, `RNT_USER_ROLES`, `RNT_USER_ASSIGNMENTS`, `RNT_MENUS`, `RNT_MENU_TABS`, `RNT_MENU_PAGES`, `RNT_MENU_LINKS`, `RNT_MENU_ROLES`.
- **Primary Consumers**: `navigation.service.ts`, `packages/database/src/seed.ts`, `packages/database/migrations/007_navigation_cleanup.sql`, and `packages/web/layouts/default.vue` (`RNT_MENUS`).

---

## Submodules / Subdirectories

### `packages/database`
Defines and manages the full relational schema for the modernized property management application.
- **Migrations**: Includes `001_initial_schema.sql` (core `RNT_*` tables and `SET_UPDATED_AT`), `002_views.sql` (reporting/query views `V_ACTIVE_TENANCY_AGREEMENTS`, `V_AR_AGING`, `V_ACCOUNT_PERIOD_BALANCES`, `V_LEDGER_TRANSACTIONS`, `V_PROPERTIES_SUMMARY`, `V_BUSINESS_UNITS_HIERARCHY`), `006_business_units_schema_cleanup.sql`, and `007_navigation_cleanup.sql`.
- **Tooling & Testing**: Contains the migration runner (`src/migrate.ts`), seed script (`src/seed.ts`) populating chart of accounts, payment types/rules, business units, and menu/role metadata, and schema validation tests (`tests/schema_validation.test.ts`).

### `packages/server`
Houses the backend business logic organized into domain modules under `src/domains/` plus AI services under `src/ai/`:
- **`accounting`** (`accounting.service.ts`): Account periods, chart of accounts, payment type rules, and general ledger entries.
- **`billing`** (`billing.service.ts`): Accounts receivable generation and tenant/property billing workflows.
- **`contacts`** (`contact.service.ts`): Business units, organizational hierarchy (`V_BUSINESS_UNITS_HIERARCHY`), people, and tenant contact management.
- **`navigation`** (`navigation.service.ts`): Dynamic role-based menu, tab, page, and link resolution.
- **`payables`** (`payable.service.ts`): Accounts payable and supplier management.
- **`payments`** (`payment.service.ts`): Payment recording and receivable allocation (`RNT_PAYMENTS`, `RNT_PAYMENT_ALLOCATIONS`).
- **`properties`** (`property.service.ts`): Property and unit catalog operations.
- **`tenancy`** (`tenancy.service.ts`): Tenancy agreements, agreement actions, and active lease lookups (`V_ACTIVE_TENANCY_AGREEMENTS`).
- **`ai`** (`transaction_copilot.service.ts`): AI-assisted transaction processing interacting with `RNT_PAYMENTS`.
- **`tests`** (`tests/test_helper.ts`): Shared test setup/teardown utilities referencing the core `RNT_*` tables and views.

### `packages/web`
Contains the Vue frontend application (including `layouts/default.vue`, which integrates with `RNT_MENUS`-driven navigation). See `packages/web/README.md` for component, routing, and frontend build details.

---

## Maintenance & Modernization Notes

- **Dual-Stack Schema Compatibility**: Most `RNT_*` tables defined in `packages/database/migrations/001_initial_schema.sql` map directly to legacy Oracle PL/SQL packages (`code/database/plsql/`) and PHP data access classes (`code/php/classes/database/`), as well as the data migration pipeline (`tools/migration/etl_pipeline.py`). Any breaking DDL changes in `packages/database` must be coordinated with ETL scripts and remaining legacy consumers.
- **View & Service Synchronization**: Several server services and test helpers depend directly on database views (`V_ACTIVE_TENANCY_AGREEMENTS`, `V_BUSINESS_UNITS_HIERARCHY`) defined in `002_views.sql` and modified in subsequent cleanup migrations (e.g., `006_business_units_schema_cleanup.sql`). Keep view definitions, `schema_validation.test.ts`, and `packages/server/tests/test_helper.ts` aligned when refactoring tables.
- **Unmigrated Domain Tables**: Several legacy tables present in `001_initial_schema.sql` (such as `RNT_LOANS`, `RNT_PROPERTY_EXPENSES`, `RNT_EXPENSE_ITEMS`, `RNT_PROPERTY_VALUE`, `RNT_PROPERTY_PHOTOS`, `RNT_LEADS`, `RNT_LEAD_ACTIONS`, `RNT_SECTION8_OFFICES*`, `RNT_DOC_TEMPLATES`, and `RNT_USER_ASSIGNMENTS`) do not yet have indexed service references in `packages/server/src/domains/`. Verify whether new domain services are needed as remaining PHP/PLSQL features are migrated.
- **Deterministic Seeding & Migrations**: Ensure any changes to `RNT_MENUS`, `RNT_MENU_TABS`, `RNT_PT_RULES`, `RNT_ACCOUNTS`, or `RNT_USER_ROLES` are reflected in `packages/database/src/seed.ts` so fresh environments and automated tests initialize cleanly.
