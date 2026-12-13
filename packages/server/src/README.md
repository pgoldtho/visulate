# Visulate Server Source (`packages/server/src`)

## Functional Overview

`packages/server/src` is the root source directory for the modernized TypeScript/Node.js Visulate Property Management backend server. It provides the core application bootstrap, environment configuration loading, PostgreSQL connection pooling and transaction abstractions, standardized HTTP/domain error classes, and Express.js application assembly.

Rather than embedding SQL or business rules directly at the root level, this directory acts as the composition root and shared infrastructure layer—injecting the database pool and domain/AI services into REST API routers (`api/`), encapsulating property management domain logic (`domains/`), and exposing AI-assisted intake and transaction workflows (`ai/`).

---

## Files & Component Responsibilities

| File | Responsibility |
| :--- | :--- |
| `app.ts` | Express.js application factory (`createApp`). Defines `AppDependencies` for dependency injection, configures CORS and middleware, wires all domain services (`PropertyService`, `TenancyService`, `ContactService`, `NavigationService`, `AccountingService`, `BillingService`, `PaymentService`, `PayablesService`) and AI services (`DocumentIntakeService`, `PaymentMatcherService`, `TransactionCopilotService`, `YardiIngestionService`) into their corresponding REST routers, and registers centralized error handling using `AppError`. |
| `config.ts` | Environment and runtime configuration module (`AppConfig`, `loadConfig`, `parseEnvFile`). Deterministically parses `.env` files—handling quoted values and whitespace-delimited inline `#` comments so credentials containing embedded `#` characters are preserved—and exposes typed server, CORS, and PostgreSQL connection settings. |
| `db.ts` | PostgreSQL database access infrastructure built on `pg`. Defines `IDatabasePool` and `QueryExecutor` interfaces, wraps `pg.Pool` via `PgDatabasePoolWrapper` (`createPool`), manages atomic `BEGIN`/`COMMIT` transactions, and provides typed query helpers (`queryOne`, `queryOneOrNone`, `queryMany`). |
| `errors.ts` | Application-wide operational error hierarchy. Defines the base `AppError` (carrying HTTP `statusCode` and `isOperational` metadata) along with typed subclasses: `ValidationError` (400), `NotFoundError` (404), `ConflictError` (409), `DomainError` (422), `PeriodClosedError` (422), and `RuleNotFoundError` (422). |
| `index.ts` | Package barrel export and standalone server entry point. Re-exports core infrastructure, AI services/types, domain services/types, and API routers. When executed directly (`require.main === module`), it loads configuration, initializes the database pool, starts the HTTP server, and registers graceful shutdown routines to close the HTTP listener and database pool cleanly. |

---

## Database Dependencies & Interactions

### Direct Dependencies
None of the top-level files in `packages/server/src` (`app.ts`, `config.ts`, `db.ts`, `errors.ts`, `index.ts`) reference specific database tables, views, or stored procedures directly.

### Indirect / Infrastructure Interactions
- **Connection & Transaction Layer (`db.ts`)**: Provides the single PostgreSQL `IDatabasePool` abstraction injected into all downstream services. Domain services use `pool.query(...)` and `pool.transaction(...)` (along with `queryOne`, `queryOneOrNone`, and `queryMany`) to execute parameterized SQL safely against the modernized PostgreSQL schema (`packages/database`).
- **Downstream Schema Coverage**: Through dependency injection configured in `app.ts`, downstream services in `domains/` and `ai/` interact with the migrated property management tables and views, including:
  - **Accounting & Ledger**: `RNT_ACCOUNTS`, `RNT_ACCOUNT_PERIODS`, `RNT_LEDGER_ENTRIES`, `RNT_PT_RULES`, `RNT_PAYMENT_TYPES`
  - **Billing, Payments & Payables**: `RNT_ACCOUNTS_RECEIVABLE`, `RNT_ACCOUNTS_PAYABLE`, `RNT_PAYMENTS`, `RNT_PAYMENT_ALLOCATIONS`, `RNT_SUPPLIERS_ALL`
  - **Properties, Tenancy & Contacts**: `RNT_PROPERTIES`, `RNT_PROPERTY_UNITS`, `RNT_TENANCY_AGREEMENT`, `RNT_TENANT`, `RNT_AGREEMENT_ACTIONS`, `RNT_PEOPLE`, `RNT_PEOPLE_BU`, `RNT_BUSINESS_UNITS`, `V_ACTIVE_TENANCY_AGREEMENTS`, `V_BUSINESS_UNITS_HIERARCHY`
  - **Navigation & RBAC**: `RNT_MENUS`, `RNT_MENU_TABS`, `RNT_MENU_PAGES`, `RNT_MENU_LINKS`, `RNT_MENU_ROLES`, `RNT_USER_ROLES`

---

## Submodules / Subdirectories

- **`ai/`**: Implements AI-assisted parsing, entity-matching, and ingestion services for vendor bills, payment notifications, conversational transaction prompts (aligned with `RNT_PAYMENTS`), and Yardi CSV backfill data.
- **`api/`**: Serves as the HTTP API boundary for the Visulate server, organizing the dependency-injected Express.js v1 REST routers under `routes/` while keeping all business logic and database access decoupled in downstream services.
- **`domains/`**: Organizes the server-side business logic and PostgreSQL data-access services into eight modular domain subdirectories (`accounting`, `billing`, `contacts`, `navigation`, `payables`, `payments`, `properties`, and `tenancy`) that modernize the legacy property management PL/SQL and PHP backend.
- **`types/`**: Holds shared TypeScript interfaces (`ai.types.ts`) defining the data contracts for AI bill intake, supplier/payment matching, and transaction copilot workflows with no direct database dependencies.

---

## Maintenance & Modernization Notes

- **Dependency Injection for Testability**: `createApp` in `app.ts` accepts optional service overrides in `AppDependencies` alongside the `IDatabasePool` interface. Maintain this pattern when adding new domain modules or AI services so integration and unit tests (`packages/server/tests/`) can inject mock pools or stubbed services cleanly.
- **Transaction Safety**: Multi-statement financial and tenancy mutations (replacing legacy Oracle PL/SQL package procedures) rely on `IDatabasePool.transaction()` in `db.ts`. Always pass the transaction-scoped `PoolClient` (`QueryExecutor`) through service helpers rather than executing queries on the top-level pool inside a transaction.
- **Consistent Error Mapping**: Domain validation failures and accounting rule violations (such as posting to closed periods or missing GL rules) should throw subclasses of `AppError` from `errors.ts` (`PeriodClosedError`, `RuleNotFoundError`, `ConflictError`, etc.) so the Express error middleware translates them consistently to HTTP status codes.
- **Environment Parsing**: Preserve the whitespace-prefixed comment stripping rule (`\s+#`) in `config.ts` (`parseEnvFile`) to avoid regressions with database passwords or secrets containing `#`.
- **Barrel Exports (`index.ts`)**: Keep `index.ts` updated whenever new routers, services, or shared types are added so external consumers and test suites can import from the package root consistently.
