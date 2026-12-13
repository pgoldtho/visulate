# Database Seeds (`packages/database/seeds`)

## Functional Overview

The `packages/database/seeds` directory contains declarative JSON datasets used to bootstrap a Visulate Property Management database with foundational reference data, accounting templates, role definitions, and application navigation structures.

These files act as the single source of truth for initial system configuration and are ingested by the database seeding runner (`packages/database/src/seed.ts`). They define:
- **Role-Based Access Control (RBAC):** Standard system user roles and menu visibility permissions.
- **Application Navigation:** Hierarchical navigation tabs, routes, display ordering, and role assignments.
- **Financial & Accounting Foundations:** Standard property management payment categories, a default double-entry Chart of Accounts, and automated General Ledger (GL) posting rules mapping payment transactions to debit and credit accounts.

---

## Files & Component Responsibilities

| File | Size | Purpose & Key Schema Fields |
| :--- | :--- | :--- |
| `default_accounts.json` | ~9.7 KB | Defines the default double-entry Chart of Accounts template (e.g., `1100` Cash, `1110` Escrow - Tax and Insurance, `1200` Accounts Receivable, `1300` Capital Improvements). Each entry includes `account_number`, `name`, `account_type`, `current_balance_yn`, and `description`. |
| `default_pt_rules.json` | ~15.6 KB | Defines default General Ledger posting rules that map payment types and lifecycle transaction events (e.g., `APS` for AP Scheduled, `APP` for AP Paid) to balanced debit and credit GL accounts. Fields: `payment_type_name`, `transaction_type`, `transaction_desc`, `debit_account`, `credit_account`. |
| `navigation_menus.json` | ~8.6 KB | Defines the application's hierarchical navigation tabs, routes, and role-based access mappings (e.g., `home` -> `property_home_summary`, `property_business_units`, `property_partners`, `property_supplier`). Fields: `tab_name`, `tab_title`, `parent_tab`, `display_seq`, `tab_href`, `roles`. |
| `payment_types.json` | ~7.5 KB | Defines core Accounts Receivable (AR) and Accounts Payable (AP) payment classifications (e.g., `Rental Income`, `Section 8 Rent`, `Late Fee Income`, `Security Deposit`, `Other Income`) along with financial reporting attributes. Fields: `payment_type_name`, `receivable_yn`, `payable_yn`, `depreciation_term`, `service_life`, `noi_yn`, `description`. |
| `user_roles.json` | ~1.6 KB | Defines the canonical set of system user roles (`ADMIN`, `MANAGER`, `OWNER`, `MANAGER_OWNER`, `BUSINESS_OWNER`, `BOOKKEEPING`, `BUYER`, `ADVERTISE`). Fields: `role_id`, `role_name`, `description`. |

---

## Database Dependencies & Interactions

Because these files are static JSON datasets, they do not contain executable SQL or direct database calls. Instead, they are read and loaded into PostgreSQL/Oracle-compatible schema tables by **`packages/database/src/seed.ts`** and subsequently consumed across backend services and frontend layouts.

### Target Tables & Codebase Consumers

| Seed File | Target Database Table(s) | Primary Application Consumers |
| :--- | :--- | :--- |
| `default_accounts.json` | `PUBLIC.RNT_ACCOUNTS` (scoped alongside `PUBLIC.RNT_BUSINESS_UNITS`) | `packages/database/src/seed.ts`, `packages/server/src/domains/accounting/accounting.service.ts`, `packages/database/migrations/002_views.sql` |
| `default_pt_rules.json` | `PUBLIC.RNT_PT_RULES` | `packages/database/src/seed.ts`, `packages/server/src/domains/accounting/accounting.service.ts` |
| `payment_types.json` | `PUBLIC.RNT_PAYMENT_TYPES` | `packages/database/src/seed.ts`, `packages/server/src/domains/accounting/accounting.service.ts`, `packages/server/src/domains/billing/billing.service.ts` |
| `user_roles.json` | `PUBLIC.RNT_USER_ROLES` | `packages/database/src/seed.ts`, `packages/server/src/domains/navigation/navigation.service.ts` |
| `navigation_menus.json` | `PUBLIC.RNT_MENU_TABS`, `PUBLIC.RNT_MENUS`, `PUBLIC.RNT_MENU_ROLES`, `PUBLIC.RNT_MENU_PAGES`, `PUBLIC.RNT_MENU_LINKS` | `packages/database/src/seed.ts`, `packages/server/src/domains/navigation/navigation.service.ts`, `packages/web/layouts/default.vue` |

### Cross-File Referential Integrity
The JSON files have implicit logical dependencies that must be preserved during seeding and updates:
1. **`default_pt_rules.json` -> `payment_types.json`**: Every `payment_type_name` in `default_pt_rules.json` must match a corresponding entry in `payment_types.json`.
2. **`default_pt_rules.json` -> `default_accounts.json`**: Every `debit_account` and `credit_account` code in `default_pt_rules.json` (e.g., `1100`, `1750`, `2200`, `5000`) must correspond to a valid `account_number` in `default_accounts.json`.
3. **`navigation_menus.json` -> `user_roles.json`**: Every role name listed in a menu item's `roles` array must match a `role_name` defined in `user_roles.json`. Additionally, `parent_tab` values must reference valid `tab_name` entries within `navigation_menus.json`.

---

## Submodules / Subdirectories

This directory contains no subdirectories.

---

## Maintenance & Modernization Notes

- **Idempotent Seeding Order:** When modifying `packages/database/src/seed.ts` or extending these JSON files, maintain the dependency insertion order: `user_roles.json` -> `navigation_menus.json` and `payment_types.json` + `default_accounts.json` -> `default_pt_rules.json`. Ensure upserts (`ON CONFLICT`) remain idempotent so re-running seeds does not duplicate records or corrupt existing ledger history.
- **Schema & Navigation Migrations:** Changes to navigation tables (such as `packages/database/migrations/007_navigation_cleanup.sql`) or business unit schemas (`006_business_units_schema_cleanup.sql`) must be kept in sync with `navigation_menus.json` and `packages/database/tests/schema_validation.test.ts`.
- **Accounting Integrity & Legacy Parity:** The Chart of Accounts (`default_accounts.json`), payment types (`payment_types.json`), and posting rules (`default_pt_rules.json`) codify core double-entry bookkeeping rules migrated from legacy Oracle PL/SQL packages (`rnt_ledger_pkg.sql`, `rnt_pt_rules_pkg.sql`, `rnt_accounts_pkg.sql`). Changing `account_number` values, `noi_yn` flags, or `debit_account`/`credit_account` pairs directly impacts Net Operating Income (NOI) reporting, trial balances, and automated AP/AR ledger postings.
- **Validation Opportunity:** Because cross-file references (account numbers, payment type names, role names, and parent tab names) are maintained in plain JSON, adding a JSON schema or automated test validation step in `packages/database/tests/` is recommended to catch broken references before seed execution.
