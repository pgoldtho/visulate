# Billing API Routes (`packages/web/server/api/billing`)

## Functional Overview

This directory contains the Nuxt/Nitro (`h3`) Backend-for-Frontend (BFF) API route handlers for billing operations in the web application (`packages/web`). These server endpoints expose Accounts Receivable (AR) rent roll retrieval, rent roll generation, and Accounts Payable (AP) bill submission to the frontend UI.

Currently, this module operates as a mix of live backend proxy integration and stubbed endpoints:
- **Rent Roll / AR Aging (`GET /api/billing/rent-roll`)** proxies requests to the core backend server (`packages/server`) and normalizes aging bucket totals and receivable line items for the frontend.
- **Rent Roll Generation (`POST /api/billing/generate-rent-roll`)** and **AP Bill Posting (`POST /api/billing/ap-bills`)** currently return simulated/mock JSON payloads.

## Files & Component Responsibilities

| File | HTTP Route | Purpose & Responsibilities |
| :--- | :--- | :--- |
| `rent-roll.get.ts` | `GET /api/billing/rent-roll` | Validates the required `businessId` query parameter (returns HTTP `400` if omitted), resolves `apiBackendUrl` from runtime config (defaulting to `http://localhost:4004`), fetches AR aging data from `${backendUrl}/api/v1/billing/ar/aging?businessId=<id>`, and maps the aging buckets (`current`, `days30`, `days60`, `days90Plus`, `totalOutstanding`) and receivable items (`arId`, `invoiceDate`, `dueDate`, `propertyName`, etc.). |
| `generate-rent-roll.post.ts` | `POST /api/billing/generate-rent-roll` | Accepts a JSON body with an optional `period` (defaulting to `'2026-11'`). Currently returns a mocked response with hardcoded charge counts (`chargesGenerated: 42`), total amount (`62450.00`), and a `generatedAt` ISO timestamp. |
| `ap-bills.post.ts` | `POST /api/billing/ap-bills` | Accepts a JSON body with optional `invoiceNumber` and `totalAmount`. Currently returns a mocked confirmation response with a randomly generated `billId`, defaulted `invoiceNumber` (`'INV-999'`) and `totalAmount` (`0`), and a `postedAt` ISO timestamp. |

## Database Dependencies & Interactions

### Direct Database Dependencies
None. As a Nitro BFF route layer in `packages/web`, none of the files in this directory directly query database tables, views, or PL/SQL packages.

### Indirect / Downstream Database Dependencies
Database interactions are delegated to the upstream API server (`packages/server`):
- **`rent-roll.get.ts`** calls `/api/v1/billing/ar/aging`, which is backed by the billing domain (`packages/server/src/domains/billing/billing.service.ts`). According to the codebase dependency index, that service interacts with:
  - `PUBLIC.RNT_ACCOUNTS_RECEIVABLE`
  - `PUBLIC.RNT_PROPERTIES`
  - `PUBLIC.RNT_PROPERTY_UNITS`
  - `PUBLIC.RNT_TENANCY_AGREEMENT`
  - `PUBLIC.RNT_TENANT`
  - `PUBLIC.RNT_PEOPLE`
  - `PUBLIC.RNT_PAYMENT_TYPES`
- **`ap-bills.post.ts`** and **`generate-rent-roll.post.ts`** do not yet call the backend service; once integrated, they are intended to interact indirectly with the payables (`PUBLIC.RNT_ACCOUNTS_PAYABLE`, `PUBLIC.RNT_SUPPLIERS_ALL`, `PUBLIC.RNT_PROPERTIES`) and billing (`PUBLIC.RNT_ACCOUNTS_RECEIVABLE`, `PUBLIC.RNT_TENANCY_AGREEMENT`) domain services.

## Submodules / Subdirectories

None. This directory contains only flat Nitro API route handler files.

## Maintenance & Modernization Notes

- **Replace Mock Endpoints with Live Backend Integration**: Both `ap-bills.post.ts` and `generate-rent-roll.post.ts` currently return hardcoded/random stub responses rather than calling `packages/server`. Wire these handlers to their corresponding backend API routes using `useRuntimeConfig().apiBackendUrl` (matching the pattern in `rent-roll.get.ts`).
- **Input Validation & Type Safety**: Add schema validation (e.g., Zod) for request bodies and query parameters, and replace `any` typings in `rent-roll.get.ts` with shared TypeScript interfaces for AR aging buckets, receivable items, and billing payloads.
- **Error Handling & Upstream Resilience**: Ensure non-OK responses or network failures from `${backendUrl}/api/v1/billing/ar/aging` in `rent-roll.get.ts` are surfaced or logged appropriately rather than silently returning empty defaults when the backend is unavailable.
- **URL Parameter Encoding**: In `rent-roll.get.ts`, use `encodeURIComponent(businessId)` or `URLSearchParams` when constructing the upstream request URL to avoid malformed query strings.
- **Auth & Context Forwarding**: Verify that authentication headers/cookies and portfolio authorization context are forwarded from incoming `h3` events to the backend API server when introducing real write operations for AP bills and rent roll generation.
