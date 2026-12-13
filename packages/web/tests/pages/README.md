# Web Page Tests (`packages/web/tests/pages`)

## Functional Overview

This directory contains Vitest unit test suites validating the state management, portfolio aggregation logic, and financial calculation parity backing key pages of the Visulate web frontend (`packages/web`). Rather than querying a live backend or database, these tests exercise Pinia stores and domain calculation logic in isolation using deterministic in-memory fixtures.

## Files & Component Responsibilities

| File | Test Framework & Dependencies | Responsibilities |
| :--- | :--- | :--- |
| `properties.spec.ts` | `vitest`, `pinia`, `@/stores/properties` (`usePropertiesStore`) | Verifies property directory and portfolio aggregation logic for the Properties page. Initializes an isolated Pinia instance per test (`beforeEach`), seeds `businessUnits` and `properties` state, and validates unit/occupancy rollups, gross rent metrics, and search/filtering behavior. |
| `trial-balance.spec.ts` | `vitest` | Verifies General Ledger Trial Balance parity logic. Evaluates mock trial balance datasets across standard accounting categories (`ASSET`, `LIABILITY`, `EQUITY`, `REVENUE`, `EXPENSE`) to ensure total debits equal total credits with a floating-point variance tolerance of `<= 0.0001`. |

## Database Dependencies & Interactions

**Direct Database Dependencies:** None.

According to the codebase dependency index, neither test file interacts directly with PostgreSQL/Oracle tables, views, or stored procedures. All tests execute entirely in memory against mocked frontend data structures.

**Conceptual Domain Alignment:**
Although isolated from the database, the fixtures and assertions in this directory model frontend representations of data originating from the following backend/database domains:
- **Properties & Portfolio Hierarchy** (`properties.spec.ts`): Mirrors API payloads derived from `RNT_PROPERTIES`, `RNT_PROPERTY_UNITS`, `RNT_BUSINESS_UNITS`, and `V_PROPERTIES_SUMMARY`.
- **General Ledger & Trial Balance** (`trial-balance.spec.ts`): Mirrors financial reporting structures backed by `RNT_ACCOUNTS`, `RNT_LEDGER_ENTRIES`, `RNT_ACCOUNT_PERIODS`, and `V_ACCOUNT_PERIOD_BALANCES`.

## Submodules / Subdirectories

This directory contains no subdirectories.

## Maintenance & Modernization Notes

- **Fixture-to-Contract Drift:** Because these tests rely on manually constructed inline fixtures (e.g., `store.businessUnits`, `store.properties`, and `trialBalanceAccounts`), any refactoring of Pinia store shapes or backend API response DTOs requires updating the corresponding mock objects here to prevent false positives.
- **Component & Integration Coverage:** Currently, `properties.spec.ts` focuses on Pinia store state logic and `trial-balance.spec.ts` tests pure JavaScript arithmetic inline. When expanding frontend test coverage, consider importing shared calculation utilities directly (rather than duplicating aggregation logic inside specs) and adding Vue component mount tests (`@vue/test-utils`) for UI rendering and user interactions.
- **Monetary Precision:** `trial-balance.spec.ts` accounts for IEEE-754 floating-point drift using a `0.0001` variance threshold. If the frontend migrates to integer-cent arithmetic or a decimal library (e.g., `decimal.js`) to match strict accounting rules, update the assertions accordingly.
