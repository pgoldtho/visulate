# `@visulate/server` (`packages/server`)

## Functional Overview

`packages/server` is the Node.js/TypeScript backend package (`@visulate/server` v1.0.0) for the Visulate Property Management platform—described in `package.json` as the **Application Services, Accounting & AI Intake Engine**. It modernizes the legacy Oracle PL/SQL and PHP application logic into a modular Express HTTP API and service layer backed by PostgreSQL (`pg`).

At the package root, this directory defines the NPM package manifest, locked dependency tree, TypeScript compiler configuration, and execution/test scripts for building, running, and testing the server.

### Runtime & Scripts

- **Runtime Stack:** Node.js, TypeScript (`^5.3.3`), Express (`^4.18.2`), `pg` (`^8.11.3`), `cors` (`^2.8.5`), and `dotenv` (`^16.4.5`).
- **Build & Execution Scripts (`package.json`):**
  - `npm run build` — Compiles `src/**/*` into `dist/` (`dist/index.js` and `.d.ts` declarations) using `tsc`.
  - `npm start` — Runs the server directly via `ts-node src/index.ts`.
  - `npm test` — Executes the full automated test suite (`ts-node tests/run_tests.ts`).
  - `npm run test:accounting` — Runs the double-entry accounting engine tests (`ts-node tests/accounting_engine.test.ts`).
  - `npm run test:ai` — Runs the AI copilot tests (`ts-node tests/ai_copilot.test.ts`).

---

## Files & Component Responsibilities

| File | Responsibility |
| :--- | :--- |
| `package.json` | Defines the `@visulate/server` package metadata, CommonJS entry point (`dist/index.js`), TypeScript declaration entry (`dist/index.d.ts`), runtime dependencies (`express`, `pg`, `cors`, `dotenv`), development dependencies (`typescript`, `ts-node`, `@types/*`), and build/start/test scripts. |
| `package-lock.json` | Lockfile (`lockfileVersion: 3`) pinning exact dependency versions and integrity hashes for reproducible installs across environments. |
| `tsconfig.json` | Configures TypeScript compilation targeting `ES2022` with `commonjs` module output, `strict` type checking, `declaration` emission, `rootDir: ./src`, and `outDir: ./dist`. Explicitly excludes `node_modules`, `dist`, and `tests/**/*` from production builds. |

---

## Database Dependencies & Interactions

The root configuration files (`package.json`, `package-lock.json`, `tsconfig.json`) contain no direct SQL queries. Database connectivity is provided via the `pg` client configured in `src/` and executed against the PostgreSQL `property_mgmt` schema (migrated from legacy Oracle `RNT_*` tables and views defined in `packages/database/migrations/`).

Across its `src/` domain/AI services and `tests/test_helper.ts` in-memory mock database harness, `@visulate/server` interacts with **26 database objects** (24 tables and 2 views):

### Core Domain Tables

| Database Object | Type | Consuming Modules in `packages/server` |
| :--- | :--- | :--- |
| `PUBLIC.RNT_PROPERTIES` | TABLE | `src/domains/properties/property.service.ts`, `src/domains/tenancy/tenancy.service.ts`, `src/domains/billing/billing.service.ts`, `src/domains/payables/payable.service.ts`, `src/domains/contacts/contact.service.ts`, `tests/test_helper.ts` |
| `PUBLIC.RNT_PROPERTY_UNITS` | TABLE | `src/domains/properties/property.service.ts`, `src/domains/tenancy/tenancy.service.ts`, `src/domains/billing/billing.service.ts`, `src/domains/payments/payment.service.ts`, `tests/test_helper.ts` |
| `PUBLIC.RNT_TENANCY_AGREEMENT` | TABLE | `src/domains/tenancy/tenancy.service.ts`, `src/domains/billing/billing.service.ts`, `src/domains/payments/payment.service.ts`, `tests/test_helper.ts` |
| `PUBLIC.RNT_TENANT` | TABLE | `src/domains/tenancy/tenancy.service.ts`, `src/domains/contacts/contact.service.ts`, `src/domains/billing/billing.service.ts`, `src/domains/payments/payment.service.ts`, `tests/test_helper.ts` |
| `PUBLIC.RNT_AGREEMENT_ACTIONS` | TABLE | `src/domains/tenancy/tenancy.service.ts`, `tests/test_helper.ts` |
| `PUBLIC.RNT_BUSINESS_UNITS` | TABLE | `src/domains/contacts/contact.service.ts`, `tests/test_helper.ts` |
| `PUBLIC.RNT_PEOPLE` | TABLE | `src/domains/contacts/contact.service.ts`, `src/domains/billing/billing.service.ts`, `tests/test_helper.ts` |
| `PUBLIC.RNT_PEOPLE_BU` | TABLE | `src/domains/contacts/contact.service.ts`, `tests/test_helper.ts` |
| `PUBLIC.RNT_SUPPLIERS_ALL` | TABLE | `src/domains/payables/payable.service.ts` |

### Accounting, Billing, Payables & Payments Tables

| Database Object | Type | Consuming Modules in `packages/server` |
| :--- | :--- | :--- |
| `PUBLIC.RNT_ACCOUNTS` | TABLE | `src/domains/accounting/accounting.service.ts`, `tests/test_helper.ts` |
| `PUBLIC.RNT_ACCOUNT_PERIODS` | TABLE | `src/domains/accounting/accounting.service.ts`, `tests/test_helper.ts` |
| `PUBLIC.RNT_LEDGER_ENTRIES` | TABLE | `src/domains/accounting/accounting.service.ts`, `tests/test_helper.ts` |
| `PUBLIC.RNT_PT_RULES` | TABLE | `src/domains/accounting/accounting.service.ts`, `tests/test_helper.ts` |
| `PUBLIC.RNT_PAYMENT_TYPES` | TABLE | `src/domains/accounting/accounting.service.ts`, `src/domains/billing/billing.service.ts`, `tests/test_helper.ts` |
| `PUBLIC.RNT_ACCOUNTS_RECEIVABLE` | TABLE | `src/domains/billing/billing.service.ts`, `src/domains/payments/payment.service.ts`, `tests/test_helper.ts` |
| `PUBLIC.RNT_ACCOUNTS_PAYABLE` | TABLE | `src/domains/payables/payable.service.ts`, `tests/test_helper.ts` |
| `PUBLIC.RNT_PAYMENTS` | TABLE | `src/domains/payments/payment.service.ts`, `src/ai/transaction_copilot.service.ts`, `tests/test_helper.ts` |
| `PUBLIC.RNT_PAYMENT_ALLOCATIONS` | TABLE | `src/domains/payments/payment.service.ts`, `tests/test_helper.ts` |

### Navigation & Role-Based Access Tables

| Database Object | Type | Consuming Modules in `packages/server` |
| :--- | :--- | :--- |
| `PUBLIC.RNT_MENUS` | TABLE | `src/domains/navigation/navigation.service.ts`, `tests/test_helper.ts` |
| `PUBLIC.RNT_MENU_TABS` | TABLE | `src/domains/navigation/navigation.service.ts`, `tests/test_helper.ts` |
| `PUBLIC.RNT_MENU_PAGES` | TABLE | `src/domains/navigation/navigation.service.ts`, `tests/test_helper.ts` |
| `PUBLIC.RNT_MENU_LINKS` | TABLE | `src/domains/navigation/navigation.service.ts`, `tests/test_helper.ts` |
| `PUBLIC.RNT_MENU_ROLES` | TABLE | `src/domains/navigation/navigation.service.ts` |
| `PUBLIC.RNT_USER_ROLES` | TABLE | `src/domains/navigation/navigation.service.ts`, `tests/test_helper.ts` |

### Database Views

| Database Object | Type | Consuming Modules in `packages/server` |
| :--- | :--- | :--- |
| `PUBLIC.V_ACTIVE_TENANCY_AGREEMENTS` | VIEW | `src/domains/tenancy/tenancy.service.ts`, `tests/test_helper.ts` |
| `PUBLIC.V_BUSINESS_UNITS_HIERARCHY` | VIEW | `src/domains/contacts/contact.service.ts`, `tests/test_helper.ts` |

---

## Submodules / Subdirectories

- **`src/`** — The composition root and shared infrastructure layer for the Visulate TypeScript/Express backend, providing configuration loading, PostgreSQL pooling/transaction utilities, standardized error classes, and dependency-injected assembly of all `api/`, `domains/`, `ai/`, and `types/` submodules.
- **`tests/`** — Provides a self-contained, hermetic automated test suite and an in-memory PostgreSQL/PostGIS mock database pool (`test_helper.ts`) validating `@visulate/server`'s domain services, double-entry accounting engine, AI copilot services, and HTTP API routes against 24 emulated database tables and views.

---

## Maintenance & Modernization Notes

- **Production Execution vs. `ts-node`:** The current `start` script executes `ts-node src/index.ts`. For production deployments, prefer building with `npm run build` and running the compiled JavaScript output (`node dist/index.js`) to reduce startup latency and runtime memory overhead.
- **Type-Checking Test Files:** `tsconfig.json` excludes `tests/**/*` so tests are not emitted to `dist/`. When modifying shared domain types or service interfaces in `src/`, run `npm test` (or add a dedicated `tsconfig.test.json` / type-check script) to verify that test suites remain type-safe under `strict: true`.
- **Schema & Mock Parity:** Whenever migrations in `packages/database/migrations/` alter table schemas or views, update both the SQL queries in `src/domains/` (and `src/ai/`) and the emulated tables/views in `tests/test_helper.ts`. Note that `RNT_SUPPLIERS_ALL` and `RNT_MENU_ROLES` are queried by services in `src/` without currently being represented among the 24 objects in `tests/test_helper.ts`; consider expanding test coverage or adding real PostgreSQL integration tests for queries involving those tables and reporting views (`V_AR_AGING`, `V_ACCOUNT_PERIOD_BALANCES`, `V_LEDGER_TRANSACTIONS`, `V_PROPERTIES_SUMMARY`) as they are adopted.
- **Legacy Parity:** Several legacy Oracle tables migrated into `packages/database` (such as `RNT_LOANS`, `RNT_PROPERTY_EXPENSES`, `RNT_EXPENSE_ITEMS`, `RNT_LEADS`, `RNT_PROPERTY_VALUE`, `RNT_PROPERTY_PHOTOS`, and `RNT_SECTION8_OFFICES`) are not yet consumed by `@visulate/server` services; consult `packages/database` and `code/database/plsql/` when implementing additional migrated domains.
