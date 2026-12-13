# Server Domains (`packages/server/src/domains`)

## Functional Overview

The `packages/server/src/domains` directory is the core business logic layer of the Visulate property management server. Organized by bounded domain contexts, it houses the TypeScript service classes and domain data contracts responsible for executing transactional workflows, enforcing business rules, and persisting state against the PostgreSQL database (`PUBLIC.RNT_*` tables and `PUBLIC.V_*` views).

Together, these domain modules modernize and replace the legacy Oracle PL/SQL packages (`code/database/plsql/rnt_*_pkg.sql`) and PHP database access classes (`code/php/classes/database/rnt_*.class.php`). Financial domains (`billing`, `payables`, and `payments`) coordinate closely with the central `accounting` domain (`AccountingService`) to ensure double-entry general ledger integrity across receivables, payables, and cash disbursements/collections.

## Files & Component Responsibilities

This directory serves as a structural container for domain-specific subdirectories and contains **no direct source files**. All service implementations, domain types, and route/query helpers are encapsulated within the submodules listed below.

| Item | Type | Responsibility |
| :--- | :--- | :--- |
| `accounting/` | Subdirectory | General ledger engine, posting rule resolution, accounting period enforcement, and trial balance reporting. |
| `billing/` | Subdirectory | Monthly rent roll generation, accounts receivable (AR) aging reports, and billing-to-ledger integration. |
| `contacts/` | Subdirectory | People directory records, tenant profiles, and business unit hierarchy management. |
| `navigation/` | Subdirectory | Role-based menu resolution and legacy PHP-to-Nuxt route mapping. |
| `payables/` | Subdirectory | Accounts payable (AP) vendor bill recording, payment disbursements, and bill summary queries. |
| `payments/` | Subdirectory | Tenant payment recording, validation, and automated FIFO allocation against open AR balances. |
| `properties/` | Subdirectory | Property and property unit validation and lifecycle management. |
| `tenancy/` | Subdirectory | Lease agreement management, unit occupancy transitions, active tenancy views, and agreement actions. |

## Submodules / Subdirectories

- **[`accounting`](./accounting/README.md)**: Implements the server-side general ledger and double-entry accounting domain service, managing posting rule resolution, accounting period enforcement, ledger entry creation, and trial balance reporting across the `RNT_ACCOUNTS`, `RNT_ACCOUNT_PERIODS`, `RNT_LEDGER_ENTRIES`, `RNT_PAYMENT_TYPES`, and `RNT_PT_RULES` tables.
- **[`billing`](./billing/README.md)**: Implements the server-side billing domain service (`billing.service.ts`), handling monthly rent roll generation, accounts receivable aging reports, and accounting ledger integration across core receivable, tenancy, property, and tenant database tables.
- **[`contacts`](./contacts/README.md)**: Implements the TypeScript service layer and data contracts for managing people directory records, tenant profiles, and business unit hierarchies backed by PostgreSQL tables and views (`RNT_PEOPLE`, `RNT_PEOPLE_BU`, `RNT_TENANT`, `RNT_BUSINESS_UNITS`, `RNT_PROPERTIES`, and `V_BUSINESS_UNITS_HIERARCHY`).
- **[`navigation`](./navigation/README.md)**: Provides the role-based navigation service, TypeScript domain types, and legacy PHP-to-Nuxt route mapper backed by the `RNT_USER_ROLES` and `RNT_MENU_*` database tables.
- **[`payables`](./payables/README.md)**: Implements the server-side Accounts Payable domain (`PayablesService`), handling vendor bill recording, payment disbursements, and bill summary queries against `RNT_ACCOUNTS_PAYABLE`, `RNT_SUPPLIERS_ALL`, and `RNT_PROPERTIES` in coordination with `AccountingService`.
- **[`payments`](./payments/README.md)**: Implements `PaymentService` (`payment.service.ts`), which validates and records tenant payments, performs optional automated FIFO allocation against open accounts receivable across `RNT_PAYMENTS`, `RNT_PAYMENT_ALLOCATIONS`, and related tenancy/AR tables, and coordinates with `AccountingService` for ledger integrity.
- **[`properties`](./properties/README.md)**: Implements the TypeScript domain types and service layer (`PropertyService`) for validating and managing properties and property units backed by the `RNT_PROPERTIES` and `RNT_PROPERTY_UNITS` database tables.
- **[`tenancy`](./tenancy/README.md)**: Defines the TypeScript domain types and transactional database service (`TenancyService`) for managing lease agreements, unit occupancy transitions, active tenancy views, and agreement actions across the core `RNT_*` tenancy tables.

## Database Dependencies & Interactions

While `packages/server/src/domains` contains no direct database queries at the root level, its child domain services directly interact with **24 tables** and **2 views** in the `PUBLIC` schema (defined in `packages/database/migrations/001_initial_schema.sql` and `002_views.sql`).

### Domain-to-Database Object Mapping

| Domain Submodule | Primary Service File | Tables Accessed (`PUBLIC.*`) | Views Accessed (`PUBLIC.*`) |
| :--- | :--- | :--- | :--- |
| `accounting` | `accounting.service.ts` | `RNT_ACCOUNTS`, `RNT_ACCOUNT_PERIODS`, `RNT_LEDGER_ENTRIES`, `RNT_PAYMENT_TYPES`, `RNT_PT_RULES` | — |
| `billing` | `billing.service.ts` | `RNT_ACCOUNTS_RECEIVABLE`, `RNT_PAYMENT_TYPES`, `RNT_PEOPLE`, `RNT_PROPERTIES`, `RNT_PROPERTY_UNITS`, `RNT_TENANCY_AGREEMENT`, `RNT_TENANT` | — |
| `contacts` | `contact.service.ts` | `RNT_BUSINESS_UNITS`, `RNT_PEOPLE`, `RNT_PEOPLE_BU`, `RNT_PROPERTIES`, `RNT_TENANT` | `V_BUSINESS_UNITS_HIERARCHY` |
| `navigation` | `navigation.service.ts` | `RNT_MENUS`, `RNT_MENU_LINKS`, `RNT_MENU_PAGES`, `RNT_MENU_ROLES`, `RNT_MENU_TABS`, `RNT_USER_ROLES` | — |
| `payables` | `payable.service.ts` | `RNT_ACCOUNTS_PAYABLE`, `RNT_PROPERTIES`, `RNT_SUPPLIERS_ALL` | — |
| `payments` | `payment.service.ts` | `RNT_ACCOUNTS_RECEIVABLE`, `RNT_PAYMENTS`, `RNT_PAYMENT_ALLOCATIONS`, `RNT_PROPERTY_UNITS`, `RNT_TENANCY_AGREEMENT`, `RNT_TENANT` | — |
| `properties` | `property.service.ts` | `RNT_PROPERTIES`, `RNT_PROPERTY_UNITS` | — |
| `tenancy` | `tenancy.service.ts` | `RNT_AGREEMENT_ACTIONS`, `RNT_PROPERTIES`, `RNT_PROPERTY_UNITS`, `RNT_TENANCY_AGREEMENT`, `RNT_TENANT` | `V_ACTIVE_TENANCY_AGREEMENTS` |

### High-Contention Shared Entities

Several core tables are read or mutated across multiple domains and require careful coordination during schema changes:

- **`RNT_PROPERTIES`** (5 domains): `billing`, `contacts`, `payables`, `properties`, `tenancy`
- **`RNT_PROPERTY_UNITS`** (4 domains): `billing`, `payments`, `properties`, `tenancy`
- **`RNT_TENANT`** (4 domains): `billing`, `contacts`, `payments`, `tenancy`
- **`RNT_TENANCY_AGREEMENT`** (3 domains): `billing`, `payments`, `tenancy`
- **`RNT_ACCOUNTS_RECEIVABLE`** (2 domains): `billing`, `payments`
- **`RNT_PAYMENT_TYPES`** (2 domains): `accounting`, `billing`
- **`RNT_PEOPLE`** (2 domains): `billing`, `contacts`

## Maintenance & Modernization Notes

1. **Cross-Domain Transaction Boundaries**: Financial operations spanning `billing`, `payables`, and `payments` invoke `AccountingService` to post balanced debit/credit rows to `RNT_LEDGER_ENTRIES` while enforcing open `RNT_ACCOUNT_PERIODS`. Any refactoring must preserve atomic database transactions across these domain boundaries so sub-ledger records (`RNT_ACCOUNTS_RECEIVABLE`, `RNT_ACCOUNTS_PAYABLE`, `RNT_PAYMENTS`, `RNT_PAYMENT_ALLOCATIONS`) never diverge from the general ledger.
2. **Legacy Schema & View Alignment**: Domain services operate on the PostgreSQL port of the legacy Oracle `RNT_*` schema. When evolving columns or migrating legacy reporting logic (e.g., adopting database views such as `V_AR_AGING`, `V_ACCOUNT_PERIOD_BALANCES`, `V_LEDGER_TRANSACTIONS`, or `V_PROPERTIES_SUMMARY` defined in `002_views.sql`), verify compatibility with `packages/database/migrations/` and the integration test fixtures in `packages/server/tests/test_helper.ts`.
3. **Domain Encapsulation**: Because core tables like `RNT_PROPERTIES`, `RNT_PROPERTY_UNITS`, and `RNT_TENANT` are joined across multiple services, prefer exposing read/write mutations through the owning domain service (`PropertyService`, `TenancyService`, `ContactService`) rather than duplicating write logic across domains.
4. **Legacy Route Deprecation**: The `navigation` domain currently maintains a legacy PHP-to-Nuxt route mapper tied to `RNT_MENU_*` tables. Once all legacy links in the database are migrated to native Nuxt routes, the route-translation layer can be simplified or retired.
