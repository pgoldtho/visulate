# Web Frontend Tests (`packages/web/tests`)

## Functional Overview
This directory serves as the root test suite container for the `packages/web` frontend application (Nuxt 3, Vue 3, and Pinia). It organizes isolated **Vitest** unit tests and reusable Nuxt 3 composable mocks by architectural layer—covering AI-assisted UI components, page-level data aggregations and accounting calculations, and Pinia state stores. All suites execute in-memory using mocked API responses and fixtures, enabling fast, deterministic verification of frontend logic without requiring a running API server or database instance.

## Files & Component Responsibilities
This directory currently contains no standalone source or test files at its root level. All test implementations and shared test utilities are organized within the subdirectories documented below.

| Path | Type | Responsibility |
| :--- | :--- | :--- |
| `components/` | Subdirectory | Isolated Vitest and Vue Test Utils suites for AI-assisted frontend components. |
| `mocks/` | Subdirectory | Lightweight Vitest mocks for Nuxt 3 auto-imported routing and data-fetching composables. |
| `pages/` | Subdirectory | Vitest unit tests verifying page-level portfolio aggregations and general ledger trial balance parity logic. |
| `stores/` | Subdirectory | Isolated Vitest unit tests for Pinia navigation and properties stores. |

## Database Dependencies & Interactions
- **Direct Database Dependencies:** None. No database tables, views, packages, or procedures are directly referenced or indexed in `packages/web/tests` or any of its subdirectories.
- **Data Isolation Strategy:** Frontend tests decouple from the database layer by mocking Nuxt 3 data-fetching composables (`useFetch`, `useAsyncData`) and supplying in-memory fixtures. While the mocked payloads represent domain data served by `packages/server` (such as navigation menus, property portfolios, business units, and general ledger trial balances), database schema and query verification is handled separately in `packages/database/tests` and `packages/server/tests`.

## Submodules / Subdirectories

- **`components/`**  
  Contains isolated Vitest and Vue Test Utils unit test suites for AI-assisted frontend components (`BillIntakeDropzone.vue` and `TransactionCopilotModal.vue`) in `packages/web`, verifying UI rendering and Pinia store interactions without direct database dependencies.

- **`mocks/`**  
  Provides lightweight Vitest mocks for Nuxt 3 auto-imported routing and data-fetching composables (`useRoute`, `useAsyncData`, `useFetch`, `navigateTo`) to enable isolated unit testing of the `packages/web` frontend with no direct database dependencies.

- **`pages/`**  
  Houses Vitest unit tests verifying Pinia store portfolio aggregations for the properties page and debit/credit parity calculations for the general ledger trial balance page using isolated in-memory fixtures.

- **`stores/`**  
  Contains isolated Vitest unit test suites for the web frontend's Pinia navigation and properties stores, validating reactive state, filtering, business-unit switching, and mocked API behavior without direct database dependencies.

## Maintenance & Modernization Notes
- **Keep Mocks Synchronized with API Contracts:** Because unit tests rely on in-memory fixtures and mocked Nuxt composables rather than live database queries, updates to backend response shapes in `packages/server` (e.g., navigation, properties, or accounting endpoints) must be reflected in the corresponding test fixtures under `stores/`, `pages/`, and `components/`.
- **Nuxt 3 Composable Coverage:** When frontend modules adopt additional Nuxt 3 auto-imported composables, add corresponding lightweight stubs to `mocks/` so component and store suites remain isolated from the Nuxt runtime.
- **Test Layer Boundaries:** Preserve the strict separation of concerns—keep `packages/web/tests` focused on fast, deterministic UI, store, and client-side calculation tests, while validating SQL views, constraints, and API persistence in `packages/database/tests` and `packages/server/tests`.
