# Accounting Pages (`packages/web/pages/accounting`)

## Functional Overview

This directory contains the Nuxt/Vue frontend pages for the **Accounting** module of the Visulate Property Management web application. Pages in this directory provide financial reporting and general ledger views scoped to the currently selected business unit and accounting period.

Currently, this module implements the **Trial Balance** report view (`/accounting/trial-balance`), allowing users to inspect debit and credit totals across account categories (`ASSET`, `LIABILITY`, `EQUITY`, `REVENUE`, `EXPENSE`) and verify that the general ledger is balanced for a given period.

---

## Files & Component Responsibilities

| File | Size | Responsibilities |
| :--- | :--- | :--- |
| `trial-balance.vue` | 6,824 B | Nuxt page component (`<script setup lang="ts">`) implementing the Trial Balance report UI. Reads the active business unit from `usePropertiesStore` (`@/stores/properties`), ensures business units are loaded on initialization, manages the `selectedPeriod` state, and reactively fetches trial balance data from `GET /api/ledger/trial-balance` using `useAsyncData`. Renders account rows, debit/credit totals, and balance status indicators using `@/components/ui/*` components (`Card`, `Table`, `Button`, `Badge`) and `lucide-vue-next` icons (`CheckCircle2`, `AlertTriangle`, `RefreshCw`). |

### Key TypeScript Interfaces (`trial-balance.vue`)

- **`TrialBalanceRow`**: Represents a single general ledger account line item (`accountCode`, `accountName`, `accountType`, `debit`, `credit`).
- **`TrialBalanceResponse`**: Represents the API payload returned by `/api/ledger/trial-balance` (`accounts`, `totalDebit`, `totalCredit`, `isBalanced`, `period`).

---

## Database Dependencies & Interactions

### Direct Database Dependencies
- **None.** As a frontend presentation directory, `packages/web/pages/accounting` has no direct database queries or indexed database dependencies.

### Indirect Backend & Data Flow
`trial-balance.vue` interacts with the backend exclusively via HTTP API calls:

- **`GET /api/ledger/trial-balance`**
  - **Query Parameters:** `businessId` (from `propertiesStore.selectedBusinessUnitId`) and `period` (e.g., `YYYY-MM`).
  - **Backing Service & Schema:** Served by the backend accounting domain (`packages/server/src/domains/accounting/accounting.service.ts`), which operates against the core accounting schema objects (`RNT_ACCOUNTS`, `RNT_LEDGER_ENTRIES`, `RNT_ACCOUNT_PERIODS`, and `RNT_BUSINESS_UNITS`, along with reporting views such as `V_ACCOUNT_PERIOD_BALANCES`).
- **Business Unit Context:** Triggered via `propertiesStore.fetchBusinessUnits()`, which retrieves business unit hierarchy data backed by `RNT_BUSINESS_UNITS`.

---

## Submodules / Subdirectories

This directory contains no subdirectories.

---

## Maintenance & Modernization Notes

- **Default Accounting Period:** `selectedPeriod` in `trial-balance.vue` is currently initialized to a hardcoded string (`'2026-11'`). Consider dynamically defaulting to the current calendar month or fetching the active open period from `RNT_ACCOUNT_PERIODS` via an accounting periods API endpoint.
- **Shared API Types:** `TrialBalanceRow` and `TrialBalanceResponse` are defined locally inside `trial-balance.vue`. Moving these contracts to a shared types package or composable would prevent drift between the Nuxt frontend and `packages/server`.
- **Error & Empty State Handling:** Because `useAsyncData` returns `null` when `selectedBusinessUnitId` is unset, ensure UI states clearly distinguish between "no business unit selected", "loading (`pending`)", API error states, and an empty trial balance for the chosen period.
- **Additional Accounting Views:** Future accounting pages (e.g., General Ledger journal detail, Chart of Accounts management, Account Periods, Income Statement / Balance Sheet) should be colocated in this directory and follow the same reactive `usePropertiesStore` business-unit scoping pattern.
