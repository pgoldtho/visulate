# Database Migrations (`packages/database/migrations`)

## Functional Overview

This directory contains the sequential PostgreSQL 16+ SQL migration scripts that define, evolve, and optimize the operational database schema for the modernized Visulate Property Management subsystem. These migrations translate the legacy Oracle (`pdb22.RNTMGR2`) relational model into PostgreSQL with PostGIS spatial support, ANSI SQL views, double-entry accounting optimizations, multi-tenant business unit hierarchies, and role-based navigation metadata.

Migrations in this directory are ordered numerically (`001_` through `007_`) and are applied and tracked by the migration runner in `packages/database/src/migrate.ts` via the `SCHEMA_MIGRATIONS` table. Downstream TypeScript domain services (`packages/server/src/domains/*`), database seeders (`packages/database/src/seed.ts`), schema validation tests (`packages/database/tests/schema_validation.test.ts`), and data migration ETL scripts (`tools/migration/etl_pipeline.py`) depend on the tables, constraints, indexes, and views established here.

---

## Files & Component Responsibilities

| File | Scope | Responsibilities |
| :--- | :--- | :--- |
| `001_initial_schema.sql` | Core DDL & Extensions | Enables required PostgreSQL extensions (`uuid-ossp`, `postgis`, `pgcrypto`), defines the reusable `set_updated_at()` audit trigger function, and creates all 37 operational and navigation tables with identity sequences, foreign keys, spatial columns, and audit timestamps. |
| `002_views.sql` | Reporting & Domain Views | Modernizes legacy Oracle `(+)` outer-join views into ANSI SQL and replaces static account balance snapshots with dynamic ledger aggregations. Creates 6 core views covering active leases, AR aging, account period balances, ledger transactions, property summaries, and business unit hierarchies. |
| `003_ar_ap_amount_check.sql` | Accounting Constraints | Relaxes the `amount` check constraints on `rnt_accounts_receivable` (`rnt_accounts_receivable_amount_check`) and `rnt_accounts_payable` (`rnt_accounts_payable_amount_check`) from `amount > 0` to `amount >= 0` to support valid zero-dollar charges (e.g., 100% Section 8 subsidized tenant portions, rent concessions, promo periods, warranty repairs, and fee waivers) while continuing to disallow negative values. |
| `004_accounting_optimizations.sql` | Performance Indexes | Adds partial and composite B-tree indexes to support FIFO payment allocation (`idx_rnt_ar_tenant_status_due`), duplicate prevention in monthly rent roll generation (`idx_rnt_ar_agreement_due`), source-document ledger reconciliation (`idx_rnt_ledger_ar_id`, `idx_rnt_ledger_ap_id`, `idx_rnt_ledger_pay_alloc_id`), and closed accounting period checks (`idx_rnt_account_periods_check`). |
| `005_navigation_menus.sql` | Navigation Schema | Idempotently defines (`CREATE TABLE IF NOT EXISTS`) the role-based navigation hierarchy tables (`rnt_menu_tabs`, `rnt_menu_roles`, `rnt_menus`, `rnt_menu_pages`, `rnt_menu_links`), along with parent/role indexes, `set_updated_at()` triggers, and descriptive schema comments for Level 1/Level 2 tabs and contextual side menus. |
| `006_business_units_schema_cleanup.sql` | Multi-Tenant Refactoring | Ensures the self-referencing `parent_business_id` foreign key and index (`idx_rnt_business_units_parent`) exist on `rnt_business_units`, idempotently backfills hierarchy relationships for pre-existing child units, removes redundant contact/address columns (`tax_id`, `contact_name`, `contact_phone`, `contact_email`, `address1`, `address2`, `city`, `state`, `zipcode`) normalized into `rnt_people`, `rnt_people_bu`, and `rnt_bu_suppliers`, and recreates `v_business_units_hierarchy`. |
| `007_navigation_cleanup.sql` | Navigation Data Migration | Removes obsolete mobile-only (`mobi` / `mobi_%`) menu tabs, promotes legacy `pc` child tabs to top-level tabs (`parent_tab = NULL`) while removing the `pc` container, and rewrites legacy `.php` `tab_href` script paths in `rnt_menu_tabs` to modern Nuxt 3 routes (such as `/business/summary`, `/business/units`, `/properties`, etc.). |

---

## Database Dependencies & Interactions

All objects below reside in the `PUBLIC` schema of the `property_mgmt` PostgreSQL database and map back to modernized counterparts of the legacy Oracle `RNT_*` tables.

### Functions & Triggers
- **`SET_UPDATED_AT` (FUNCTION)** — Defined in `001_initial_schema.sql` and attached via `BEFORE UPDATE` triggers (including in `005_navigation_menus.sql`) to automatically stamp `updated_at` with `clock_timestamp()`.

### Operational Tables (Created in `001_initial_schema.sql`)

| Domain Area | Tables | Primary Downstream Consumers |
| :--- | :--- | :--- |
| **Security, Users & Multi-Tenant Directory** | `RNT_USER_ROLES`, `RNT_USERS`, `RNT_USER_ASSIGNMENTS`, `RNT_BUSINESS_UNITS`, `RNT_PEOPLE`, `RNT_PEOPLE_BU`, `RNT_SUPPLIERS_ALL`, `RNT_BU_SUPPLIERS`, `RNT_SECTION8_OFFICES`, `RNT_SECTION8_OFFICES_BU`, `RNT_DOC_TEMPLATES` | `contact.service.ts`, `payable.service.ts`, `navigation.service.ts`, `seed.ts`, `schema_validation.test.ts` |
| **Navigation & UI Hierarchy** | `RNT_MENU_TABS`, `RNT_MENU_ROLES`, `RNT_MENUS`, `RNT_MENU_PAGES`, `RNT_MENU_LINKS` | `navigation.service.ts`, `seed.ts`, `packages/web/layouts/default.vue`, `schema_validation.test.ts` |
| **Properties & Asset Management** | `RNT_PROPERTIES`, `RNT_PROPERTY_UNITS`, `RNT_PROPERTY_PHOTOS`, `RNT_PROPERTY_VALUE`, `RNT_PROPERTY_EXPENSES`, `RNT_EXPENSE_ITEMS`, `RNT_LOANS` | `property.service.ts`, `tenancy.service.ts`, `billing.service.ts`, `payable.service.ts`, `contact.service.ts` |
| **Leasing, Tenancy & CRM** | `RNT_TENANT`, `RNT_TENANCY_AGREEMENT`, `RNT_AGREEMENT_ACTIONS`, `RNT_LEADS`, `RNT_LEAD_ACTIONS` | `tenancy.service.ts`, `billing.service.ts`, `payment.service.ts`, `contact.service.ts` |
| **Accounting, Billing & General Ledger** | `RNT_ACCOUNTS`, `RNT_ACCOUNT_PERIODS`, `RNT_PAYMENT_TYPES`, `RNT_PT_RULES`, `RNT_ACCOUNTS_RECEIVABLE`, `RNT_PAYMENTS`, `RNT_PAYMENT_ALLOCATIONS`, `RNT_ACCOUNTS_PAYABLE`, `RNT_LEDGER_ENTRIES` | `accounting.service.ts`, `billing.service.ts`, `payment.service.ts`, `payable.service.ts`, `transaction_copilot.service.ts`, `seed.ts`, `tools/migration/etl_pipeline.py` |

### Views (Created in `002_views.sql`, Maintained in `006_business_units_schema_cleanup.sql`)

| View | Underlying Tables Referenced | Purpose & Consumers |
| :--- | :--- | :--- |
| `V_ACTIVE_TENANCY_AGREEMENTS` | `RNT_TENANCY_AGREEMENT`, `RNT_PROPERTY_UNITS`, `RNT_PROPERTIES`, `RNT_TENANT`, `RNT_PEOPLE` | Joins active leases with property, unit, and tenant contact details. Used by `tenancy.service.ts` and test helpers. |
| `V_AR_AGING` | `RNT_ACCOUNTS_RECEIVABLE` (and related lease/tenant tables) | Provides dynamic accounts receivable aging calculations. |
| `V_ACCOUNT_PERIOD_BALANCES` | `RNT_LEDGER_ENTRIES`, `RNT_ACCOUNTS` | Computes dynamic trial balances per accounting period, replacing legacy static snapshot tables. |
| `V_LEDGER_TRANSACTIONS` | `RNT_LEDGER_ENTRIES`, `RNT_ACCOUNTS` | Exposes detailed general ledger transaction rows with account metadata. |
| `V_PROPERTIES_SUMMARY` | `RNT_PROPERTIES`, `RNT_PROPERTY_UNITS` (and related property tables) | Aggregates property-level metrics and summaries. |
| `V_BUSINESS_UNITS_HIERARCHY` | `RNT_BUSINESS_UNITS` | Resolves multi-tenant parent/child business unit portfolio hierarchies. Recreated in `006_business_units_schema_cleanup.sql` and queried by `contact.service.ts`. |

### Cross-Migration Modifications
- **`RNT_ACCOUNTS_RECEIVABLE` & `RNT_ACCOUNTS_PAYABLE`**: Check constraints updated in `003_ar_ap_amount_check.sql`; accounting indexes added to `RNT_ACCOUNTS_RECEIVABLE`, `RNT_LEDGER_ENTRIES`, and `RNT_ACCOUNT_PERIODS` in `004_accounting_optimizations.sql`.
- **`RNT_MENU_TABS`, `RNT_MENU_ROLES`, `RNT_MENUS`, `RNT_MENU_PAGES`, `RNT_MENU_LINKS`**: Reinforced idempotently with triggers/comments in `005_navigation_menus.sql`; `RNT_MENU_TABS` rows cleaned and migrated to Nuxt routes in `007_navigation_cleanup.sql`.
- **`RNT_BUSINESS_UNITS` & `V_BUSINESS_UNITS_HIERARCHY`**: Schema cleaned up, hierarchy FK backfilled, and view rebuilt in `006_business_units_schema_cleanup.sql`.

---

## Maintenance & Modernization Notes

- **Forward-Only, Immutable Migrations**: Because applied migration filenames are recorded in `SCHEMA_MIGRATIONS` by `packages/database/src/migrate.ts`, never modify already-deployed migration files to change existing environments. Introduce new numbered scripts (`008_*.sql`, etc.) for subsequent schema changes.
- **Idempotency Patterns**: Follow the patterns established in migrations `003`–`006`—use `IF EXISTS` / `IF NOT EXISTS`, guarded `DO $$ ... $$` blocks for conditional `ALTER TABLE` statements, and `CREATE OR REPLACE VIEW` so scripts safely handle partially migrated or re-seeded databases.
- **View Dependency Management**: Dropping or altering columns on base tables (as seen with `RNT_BUSINESS_UNITS` in `006_business_units_schema_cleanup.sql`) requires dropping/recreating dependent views (`V_BUSINESS_UNITS_HIERARCHY`). Always verify dependent views in `002_views.sql` and update `packages/database/tests/schema_validation.test.ts` when changing table schemas.
- **ETL & Legacy Parity**: Many `RNT_*` tables retain legacy column semantics to maintain compatibility with the Oracle-to-PostgreSQL ETL pipeline (`tools/migration/etl_pipeline.py`). Coordinate any breaking column renames or constraint tightening (such as `amount >= 0` in `003_ar_ap_amount_check.sql`) with the ETL pipeline and `packages/database/src/seed.ts`.
- **PostgreSQL Extensions**: Fresh target databases must have permissions to install `uuid-ossp`, `postgis`, and `pgcrypto` before running `001_initial_schema.sql`.
