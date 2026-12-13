# Database Package Source (`packages/database/src`)

## Functional Overview

This directory contains the TypeScript source code for the `@visulate/database` (or `packages/database`) runtime utilities. It provides PostgreSQL connection pool initialization, dual-layer environment configuration loading, schema migration execution and tracking, and reference data seeding for the property management application.

Downstream packages (such as `packages/server` and test suites) consume this module's public entry point to establish database connectivity, apply versioned SQL migrations, and bootstrap foundational domain records including business units, chart of accounts, payment types, accounting posting rules, user roles, and navigation metadata.

---

## Files & Component Responsibilities

| File | Size | Responsibility |
| :--- | :--- | :--- |
| **`index.ts`** | 190 B | Public package barrel file. Re-exports `createDatabasePool` and `runMigrations` from `./migrate`, along with `runSeed` and the seed TypeScript interfaces (`AccountSeed`, `PostingRuleSeed`, `PaymentTypeSeed`, `UserRoleSeed`, `NavigationMenuSeed`) from `./seed`. |
| **`migrate.ts`** | 6.3 KB | Manages database configuration, connection pooling (`pg.Pool`), and SQL migration execution. Includes a deterministic `.env` parser (`parseEnvFile`) that supports quoted values and preserves embedded `#` characters in passwords (stripping inline comments only when preceded by whitespace). Loads settings using a dual-layer precedence model (`process.env` > `.env` secrets > `config/default.env` defaults) and tracks applied migrations in `SCHEMA_MIGRATIONS`. |
| **`seed.ts`** | 18.6 KB | Defines typed seed interfaces (`AccountSeed`, `PostingRuleSeed`, `PaymentTypeSeed`, `UserRoleSeed`, `NavigationMenuSeed`) and implements `runSeed` using `createDatabasePool` from `./migrate`. Populates baseline security roles, UI navigation structures, business units, general ledger accounts, payment types, and posting rules. |

---

## Database Dependencies & Interactions

All database interactions target PostgreSQL (`PUBLIC` schema) using the `pg` driver.

### 1. Migration Tracking (`migrate.ts`)

| Database Object | Type | Usage & Cross-Codebase Context |
| :--- | :--- | :--- |
| `PUBLIC.SCHEMA_MIGRATIONS` | TABLE | Exclusively managed by `migrate.ts` to record and verify which SQL migration files have already been applied to the database. |

### 2. Core Organization & Accounting Reference Data (`seed.ts`)

| Database Object | Type | Usage & Cross-Codebase Context |
| :--- | :--- | :--- |
| `PUBLIC.RNT_BUSINESS_UNITS` | TABLE | Seeded with baseline business unit records. Also referenced by `001_initial_schema.sql`, `002_views.sql`, `006_business_units_schema_cleanup.sql`, `schema_validation.test.ts`, `contact.service.ts`, and legacy PL/SQL/PHP modules. |
| `PUBLIC.RNT_ACCOUNTS` | TABLE | Seeded via `AccountSeed` (`ASSET`, `LIABILITY`, `EQUITY`, `REVENUE`, `EXPENSE`, balance indicators). Consumed by `accounting.service.ts`, `002_views.sql`, and legacy ledger/reporting packages. |
| `PUBLIC.RNT_PAYMENT_TYPES` | TABLE | Seeded via `PaymentTypeSeed` (payable/receivable flags, NOI/income indicators, depreciation/service life). Consumed by `accounting.service.ts` and `billing.service.ts`. |
| `PUBLIC.RNT_PT_RULES` | TABLE | Seeded via `PostingRuleSeed` mapping transaction types (`APS`, `APP`, `ARS`, `ARP`, `DEP`) and payment types to debit/credit ledger accounts. Consumed by `accounting.service.ts`. |

### 3. Role-Based Access & Navigation Metadata (`seed.ts`)

| Database Object | Type | Usage & Cross-Codebase Context |
| :--- | :--- | :--- |
| `PUBLIC.RNT_USER_ROLES` | TABLE | Seeded via `UserRoleSeed` with core application role definitions. Consumed by `navigation.service.ts` and legacy `rnt_users.class.php`. |
| `PUBLIC.RNT_MENU_TABS` | TABLE | Seeded via `NavigationMenuSeed` with top-level navigation tabs. Affected by `007_navigation_cleanup.sql` and consumed by `navigation.service.ts` and `schema_validation.test.ts`. |
| `PUBLIC.RNT_MENUS` | TABLE | Seeded with menu groupings. Consumed by `navigation.service.ts` and `packages/web/layouts/default.vue`. |
| `PUBLIC.RNT_MENU_PAGES` | TABLE | Seeded with page route definitions linked to menus. Consumed by `navigation.service.ts`. |
| `PUBLIC.RNT_MENU_LINKS` | TABLE | Seeded with navigation links associated with menus/pages. Consumed by `navigation.service.ts`. |
| `PUBLIC.RNT_MENU_ROLES` | TABLE | Seeded with role-to-menu visibility/access mappings. Consumed by `navigation.service.ts`. |

---

## Submodules / Subdirectories

This directory has no subdirectories.

---

## Maintenance & Modernization Notes

- **Schema Migration Synchronization**: Because `seed.ts` directly inserts/upserts into 10 core tables, any DDL cleanup migrations (such as `006_business_units_schema_cleanup.sql` for `RNT_BUSINESS_UNITS` or `007_navigation_cleanup.sql` for `RNT_MENU_TABS`) must be cross-checked against `seed.ts` and its TypeScript interfaces to prevent constraint violations or column mismatches.
- **Configuration & Secret Handling**: `migrate.ts` intentionally uses a custom `parseEnvFile` implementation rather than a naive parser so that database passwords containing `#` (e.g., `DBcd_0891#99`) are not truncated as comments. Preserve this behavior and the `process.env > .env > config/default.env` precedence order if migrating to a third-party configuration library.
- **Seed Idempotency & Accounting Integrity**: Changes to `AccountSeed`, `PaymentTypeSeed`, or `PostingRuleSeed` directly affect double-entry bookkeeping behavior in `packages/server/src/domains/accounting/accounting.service.ts` and `billing.service.ts`. Ensure seed operations remain idempotent and keep debit/credit rule mappings aligned with `RNT_ACCOUNTS` and `RNT_PAYMENT_TYPES`.
- **Navigation Coupling**: The `RNT_MENU_*` tables seeded here drive both backend authorization/navigation queries (`packages/server/src/domains/navigation/navigation.service.ts`) and frontend layout rendering (`packages/web/layouts/default.vue`), while still reflecting table structures originating from the legacy PHP application (`code/php/classes/database/rnt_menus.class.php`). Coordinate updates across both server and web layers when modifying seeded navigation data.
- **Connection Pool Lifecycle**: Both `migrate.ts` and `seed.ts` share `createDatabasePool`. When invoking `runMigrations` or `runSeed` from CLI scripts or test helpers (`packages/server/tests/test_helper.ts`), ensure pools are properly closed on completion or failure to prevent hanging Node.js processes.
