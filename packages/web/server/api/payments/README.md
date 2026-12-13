# Payments API (`packages/web/server/api/payments`)

## Functional Overview

This directory contains Nuxt/Nitro server API route handlers (built on `h3`) for payment-related operations in the web application (`packages/web`). It exposes the `POST /api/payments/allocate` endpoint used to handle payment allocation requests from the frontend.

Currently, this endpoint operates as a **mock/stub implementation**, returning synthetic payment and ledger transaction identifiers rather than executing real payment allocation or database persistence logic.

## Files & Component Responsibilities

| File | Route / Method | Responsibility |
| :--- | :--- | :--- |
| `allocate.post.ts` | `POST /api/payments/allocate` | Reads the JSON request body (`amount`, `tenantId`) using `h3`'s `readBody` and returns a mock allocation confirmation payload containing `success: true`, a randomly generated `paymentId` (1–10000), `allocatedAmount` (defaulting to `0`), `tenantId`, an ISO-8601 `allocatedAt` timestamp, and a randomly generated `ledgerTransactionId` (1–50000). |

## Database Dependencies & Interactions

- **Direct Database Dependencies:** None.
- According to the codebase dependency index, `allocate.post.ts` does not directly query or reference any database tables, views, or PL/SQL packages. All response identifiers and state are generated in memory.

## Submodules / Subdirectories

None. This directory contains no subdirectories.

## Maintenance & Modernization Notes

- **Replace Stub with Live Domain Service:** `allocate.post.ts` is currently a placeholder. To support production workflows, wire this handler to the core backend payment service (`packages/server/src/domains/payments/payment.service.ts`) and accounting ledger service (`packages/server/src/domains/accounting/accounting.service.ts`), which manage persistence across `RNT_PAYMENTS`, `RNT_PAYMENT_ALLOCATIONS`, `RNT_ACCOUNTS_RECEIVABLE`, `RNT_TENANT`, `RNT_TENANCY_AGREEMENT`, `RNT_PROPERTY_UNITS`, and `RNT_LEDGER_ENTRIES`.
- **Input Validation & Type Safety:** Add schema validation (e.g., validating that `tenantId` is present and `amount` is a valid positive monetary value) and explicit TypeScript request/response interfaces instead of relying on untyped `body?.amount || 0`.
- **Error Handling & HTTP Status Codes:** Return appropriate HTTP error responses (e.g., `400 Bad Request`, `404 Not Found`, `409 Conflict`, `500 Internal Server Error`) using `h3`'s `createError` once connected to real business logic.
- **Security & Auditing:** Enforce user authentication, business-unit authorization, and idempotency checks before committing real payment allocations and ledger transactions.
