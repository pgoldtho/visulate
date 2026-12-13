# `@visulate/server` Automated Test Suite (`packages/server/tests`)

## Functional Overview

This directory contains the automated unit, domain, AI copilot, and HTTP API test suite for `@visulate/server`. The suite is designed to run hermetically and quickly in standard Node.js without requiring an external PostgreSQL database or third-party test runner.

To achieve fast, isolated execution, `test_helper.ts` provides an in-memory `MockDatabasePool` that implements the server's `IDatabasePool` interface and emulates PostgreSQL table state, views, transactions, PostGIS spatial functions, double-entry ledger journals, and FIFO payment allocations. A lightweight, self-contained runner (`run_tests.ts`) orchestrates suite discovery, lifecycle hooks (`beforeEach`/`afterEach`), and CLI filtering via `--grep`.

---

## Files & Component Responsibilities

| File | Responsibility |
| :--- | :--- |
| `run_tests.ts` | Self-contained Node.js test runner that defines global `describe`, `it`, `beforeEach`, and `afterEach` hooks, tracks pass/fail/skip counts, and supports regex filtering via `--grep "<pattern>"`. |
| `test_runner.d.ts` | Ambient TypeScript global declarations for `describe`, `it`, `beforeEach`, and `afterEach` used across test files. |
| `test_helper.ts` | Provides `mockResult` and `MockDatabasePool` (implementing `IDatabasePool`), emulating in-memory table/view stores, sequence counters, PostGIS helpers (`ST_SetSRID`, `ST_MakePoint`, `ST_AsGeoJSON`), transactions, double-entry ledger operations, and FIFO payment allocations. |
| `accounting_engine.test.ts` | Verifies double-entry ledger accounting, financial invariants, closed-period and missing-rule error handling (`PeriodClosedError`, `RuleNotFoundError`, `DomainError`), and billing, payment, payables, and accounting router workflows (`AccountingService`, `BillingService`, `PaymentService`, `PayablesService`). Includes a standalone runner shim when globals are absent. |
| `ai_copilot.test.ts` | Unit tests for AI workflows exported from `../src/ai` (`DocumentIntakeService`, `PaymentMatcherService`, `TransactionCopilotService`, and `YardiIngestionService`) using in-memory supplier, property, and tenant lookup fixtures. |
| `api.test.ts` | HTTP integration tests exercising the Express application returned by `createApp` against `MockDatabasePool`. Uses `supertest` when available and falls back to a built-in native Node `http` request chain supporting `GET`, `POST`, `PUT`, and `DELETE`. |
| `contact.service.test.ts` | Unit tests for `ContactService`, validating person and tenant creation, business unit associations (`peopleBu`), and required-field enforcement (`ValidationError`). |
| `property.service.test.ts` | Unit tests for `PropertyService`, testing property and unit creation rules (e.g., `units >= 1`, required `address1`, valid ZIP format) and conflict/validation error handling (`ConflictError`, `ValidationError`). |
| `tenancy.service.test.ts` | Unit tests for `TenancyService` (coordinated with `PropertyService` and `ContactService`), verifying lease lifecycle state transitions (such as moving a unit from `VACANT` to `OCCUPIED` upon active agreement creation) and constraint/validation errors. |

---

## Database Dependencies & Interactions

Individual `*.test.ts` files do not issue SQL directly against a database; instead, they exercise domain services and API routers backed by `MockDatabasePool` in `test_helper.ts`. `test_helper.ts` intercepts and emulates SQL queries targeting **24 indexed database objects** (22 tables and 2 views) in the `PUBLIC` schema:

### Properties & Units
- **`PUBLIC.RNT_PROPERTIES`** (`TABLE`): Emulated via `properties` store for property CRUD, address/ZIP validation, and PostGIS geolocation queries (`PropertyService`, `BillingService`, `PayablesService`, `TenancyService`, `ContactService`).
- **`PUBLIC.RNT_PROPERTY_UNITS`** (`TABLE`): Emulated via `units` store for unit creation, occupancy status transitions (`VACANT` / `OCCUPIED`), and lease/billing lookups.

### Contacts, People & Business Units
- **`PUBLIC.RNT_BUSINESS_UNITS`** (`TABLE`): Emulated via `businessUnits` store for multi-tenant organizational scoping.
- **`PUBLIC.RNT_PEOPLE`** (`TABLE`): Emulated via `people` store for contact directory records.
- **`PUBLIC.RNT_PEOPLE_BU`** (`TABLE`): Emulated via `peopleBu` store for associating people with business units.
- **`PUBLIC.V_BUSINESS_UNITS_HIERARCHY`** (`VIEW`): Emulated hierarchical view of business units queried by `ContactService`.

### Tenancy & Lease Management
- **`PUBLIC.RNT_TENANT`** (`TABLE`): Emulated via `tenants` store linking people to tenant profiles.
- **`PUBLIC.RNT_TENANCY_AGREEMENT`** (`TABLE`): Emulated via `agreements` store for lease agreements, status lifecycles, and rent schedules.
- **`PUBLIC.RNT_AGREEMENT_ACTIONS`** (`TABLE`): Emulated via `agreementActions` store for lease lifecycle events and actions.
- **`PUBLIC.V_ACTIVE_TENANCY_AGREEMENTS`** (`VIEW`): Emulated view returning active tenancy agreements queried by `TenancyService`.

### Navigation & Role-Based Access Control
- **`PUBLIC.RNT_USER_ROLES`** (`TABLE`): Emulated via `userRoles` store for role-based menu and endpoint authorization.
- **`PUBLIC.RNT_MENU_TABS`** (`TABLE`): Emulated via `menuTabs` store for top-level navigation tabs.
- **`PUBLIC.RNT_MENUS`** (`TABLE`): Emulated via `menus` store for navigation menu definitions.
- **`PUBLIC.RNT_MENU_PAGES`** (`TABLE`): Emulated via `menuPages` store for routable page metadata.
- **`PUBLIC.RNT_MENU_LINKS`** (`TABLE`): Emulated via `menuLinks` store for menu item links.

### Accounting, Billing, Payments & Payables
- **`PUBLIC.RNT_ACCOUNTS`** (`TABLE`): Emulated chart of accounts store used by `AccountingService`.
- **`PUBLIC.RNT_ACCOUNT_PERIODS`** (`TABLE`): Emulated accounting periods store used to enforce open/closed period invariants (`PeriodClosedError`).
- **`PUBLIC.RNT_LEDGER_ENTRIES`** (`TABLE`): Emulated double-entry general ledger journal store validating debit/credit balance invariants.
- **`PUBLIC.RNT_PAYMENT_TYPES`** (`TABLE`): Emulated payment type lookup store shared by accounting and billing services.
- **`PUBLIC.RNT_PT_RULES`** (`TABLE`): Emulated posting rules mapping payment types to debit/credit accounts (`RuleNotFoundError` enforcement).
- **`PUBLIC.RNT_ACCOUNTS_RECEIVABLE`** (`TABLE`): Emulated AR invoice/charge store for rent billing and balance tracking.
- **`PUBLIC.RNT_ACCOUNTS_PAYABLE`** (`TABLE`): Emulated AP vendor bill/expense store for `PayablesService`.
- **`PUBLIC.RNT_PAYMENTS`** (`TABLE`): Emulated cash/payment receipt store for `PaymentService` and transaction matching.
- **`PUBLIC.RNT_PAYMENT_ALLOCATIONS`** (`TABLE`): Emulated allocation store supporting FIFO application of payments across AR/AP items.

---

## Submodules / Subdirectories

None. All test specifications, mock database helpers, and test runner utilities reside directly within `packages/server/tests`.

---

## Maintenance & Modernization Notes

- **Mock-to-Schema Parity (`test_helper.ts`)**: Because `MockDatabasePool` (~43 KB) emulates SQL queries against in-memory `Map` structures, any schema migration (e.g., changes to `packages/database/migrations/001_initial_schema.sql`, `002_views.sql`, `006_business_units_schema_cleanup.sql`, or `007_navigation_cleanup.sql`) or modified SQL query in `packages/server/src/domains/` must be mirrored in `test_helper.ts`. Watch closely for drift in views (`V_ACTIVE_TENANCY_AGREEMENTS`, `V_BUSINESS_UNITS_HIERARCHY`) and auxiliary tables (such as `RNT_MENU_ROLES` and `RNT_SUPPLIERS_ALL`).
- **Supplementing with Real PostgreSQL Integration Tests**: In-memory SQL emulation guarantees speed and determinism, but it cannot catch PostgreSQL-specific syntax issues, foreign-key cascades, database triggers (such as `SET_UPDATED_AT`), index constraints, or true PostGIS spatial behavior. When refactoring complex queries or adding new migrations, pair these hermetic tests with integration tests against a real PostgreSQL/PostGIS instance.
- **Test Runner Consolidation**: The suite currently relies on a custom global runner (`run_tests.ts`), ambient declarations (`test_runner.d.ts`), a local `describeFn`/`itFn` shim in `accounting_engine.test.ts`, and an optional `supertest` fallback in `api.test.ts`. When modernizing tooling, consider migrating to Node's built-in `node:test` runner or Vitest/Jest for standardized reporting, watch mode, parallel execution, and native code coverage while retaining `MockDatabasePool` for fast unit suites.
