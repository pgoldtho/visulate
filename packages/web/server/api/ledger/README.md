# Ledger Web API (`packages/web/server/api/ledger`)

## Functional Overview

This directory contains Nuxt/Nitro (`h3`) server API route handlers that serve as a Backend-for-Frontend (BFF) proxy layer for general ledger reporting in the web application (`packages/web`).

Handlers in this directory validate incoming query parameters from the frontend UI, forward requests to the core backend REST API (`apiBackendUrl`), and normalize the response payloads into a consistent camelCase schema expected by the web client.

## Files & Component Responsibilities

| File | HTTP Endpoint | Responsibility |
| :--- | :--- | :--- |
| `trial-balance.get.ts` | `GET /api/ledger/trial-balance` | Validates the required `businessId` (and optional `period`) query parameters, proxies the request to `${apiBackendUrl}/api/v1/ledger/trial-balance` (mapping `period` to `periodMonth`), normalizes camelCase/snake_case account fields (`accountCode`, `accountName`, `accountType`, `debit`, `credit`), computes fallback totals and a balanced-ledger flag (`\|totalDebit - totalCredit\| < 0.01`), and returns the formatted trial balance payload. |

### Query Parameters (`trial-balance.get.ts`)
- `businessId` (**required**): Portfolio / business unit identifier. Missing values trigger an HTTP `400` error (`businessId parameter is required. Please select a portfolio.`).
- `period` (*optional*): Accounting period filter forwarded upstream as `periodMonth` (defaults to `'All Time'` in the normalized response when omitted).

### Runtime Configuration
- `config.apiBackendUrl`: Base URL of the backend service resolved via `useRuntimeConfig()`, defaulting to `http://localhost:4004`.

## Database Dependencies & Interactions

- **Direct Database Dependencies:** None. Files in this directory do not establish database connections or execute SQL queries directly.
- **Indirect Downstream Dependencies:** Requests are delegated over HTTP to the backend server's `/api/v1/ledger/trial-balance` endpoint. In the backend accounting domain (`packages/server/src/domains/accounting/accounting.service.ts`), general ledger and trial balance operations rely on tables such as `RNT_ACCOUNTS`, `RNT_LEDGER_ENTRIES`, `RNT_ACCOUNT_PERIODS`, and related ledger reporting views (e.g., `V_ACCOUNT_PERIOD_BALANCES`, `V_LEDGER_TRANSACTIONS`).

## Submodules / Subdirectories

None. This directory has no subdirectories.

## Maintenance & Modernization Notes

- **Contract Standardization & Type Safety:** `trial-balance.get.ts` currently uses `any` when mapping upstream account rows and supports both camelCase and snake_case property fallbacks (`accountNumber` / `account_number`, `debit` / `total_debit`, `totalDebits` / `totalDebit`). Once the `/api/v1/ledger/trial-balance` contract is stabilized, introduce shared TypeScript DTO interfaces and remove redundant field fallbacks.
- **Error Propagation & Resilience:** Non-OK upstream responses are currently converted into a generic `Error`. Consider propagating upstream HTTP status codes (e.g., `401`, `403`, `404`, `502`) via `createError` and configuring explicit timeouts for the `fetch` call.
- **Auth & Context Forwarding:** If authentication or tenant scoping headers/cookies are required by the backend ledger service, ensure relevant request headers are explicitly forwarded from the incoming `h3` event.
- **Financial Precision:** Fallback totals and balance validation use JavaScript `Number` arithmetic with a `0.01` tolerance. Prefer authoritative server-computed totals from the backend accounting engine to avoid floating-point rounding discrepancies.
