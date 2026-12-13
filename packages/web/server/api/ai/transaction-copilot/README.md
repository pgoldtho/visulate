# Transaction Copilot API (`packages/web/server/api/ai/transaction-copilot`)

## Functional Overview

This directory contains the Nuxt/Nitro (h3) server API route for the **Transaction Copilot** feature in the web frontend (`packages/web`). It acts as a Backend-for-Frontend (BFF) proxy endpoint that accepts natural-language transaction prompts from the client, validates the input, forwards the request to the backend server's AI transaction parsing endpoint (`/api/v1/ai/chat-transaction`), and normalizes the structured response card returned to the UI.

## Files & Component Responsibilities

| File | Route / Method | Responsibilities |
| :--- | :--- | :--- |
| `parse.post.ts` | `POST /api/ai/transaction-copilot/parse` | Validates the incoming `prompt` string (returning HTTP `400` if empty), resolves `apiBackendUrl` from Nuxt runtime configuration (defaulting to `http://localhost:4004`), forwards `{ prompt, referenceDate, businessId }` to `${backendUrl}/api/v1/ai/chat-transaction`, handles upstream HTTP errors, and maps `json.card` fields (`propertyId`, `propertyName`, `unitName`, `tenantId`, `tenantName`, `paymentDate`, `amount`, `paymentTypeId`, `confidence`) with typed defaults for frontend consumption. |

### Request & Response Contract (`parse.post.ts`)

- **Request Body:**
  - `prompt` (`string`, required): Natural-language description of a rental/payment transaction.
  - `referenceDate` (`string`, optional): ISO date (`YYYY-MM-DD`) used to resolve relative dates; defaults to the current UTC date.
  - `businessId` (`number | string`, optional): Business unit scope forwarded to the backend service.
- **Normalized Response (when `json.card` is returned):**
  - `propertyId` (`number`), `propertyName` (`string`), `unitName` (`string`)
  - `tenantId` (`number`), `tenantName` (`string`)
  - `paymentDate` (`string`), `amount` (`number`), `paymentTypeId` (`number`)
  - `confidence` (`number`)

## Database Dependencies & Interactions

- **Direct Database Dependencies:** None. Files in this directory do not query or connect to the database directly.
- **Indirect Backend Dependencies:** Requests are proxied to the Express/Node backend API (`/api/v1/ai/chat-transaction`), which delegates transaction parsing and resolution to `packages/server/src/ai/transaction_copilot.service.ts` (indexed against `PUBLIC.RNT_PAYMENTS`). Any schema changes affecting payment types, properties, units, or tenants are mediated through that backend API contract.

## Submodules / Subdirectories

None. This directory is a leaf route directory with no subdirectories.

## Maintenance & Modernization Notes

- **Configuration & Environments:** `parse.post.ts` falls back to `http://localhost:4004` when `useRuntimeConfig().apiBackendUrl` is unset. Ensure `apiBackendUrl` is explicitly configured in staging and production deployments.
- **Authentication & Context Forwarding:** The current proxy call only sets `Content-Type: application/json` and does not forward incoming authentication headers or cookies to the backend. If backend endpoints enforce session/JWT authentication or tenant isolation, forward the relevant auth headers from `event`.
- **Input Validation & Shared Types:** Request validation is currently minimal (`!prompt.trim()`). Consider adopting shared Zod schemas or TypeScript DTOs between `packages/web` and `packages/server` so changes to the `card` response payload or `paymentTypeId` defaults remain type-safe across packages.
- **Fallback Defaults:** Coercing missing IDs to `0` (`propertyId`, `tenantId`) or default labels (`'Property'`, `'Unit 1'`, `'Tenant'`) can mask unresolved entities; verify that downstream UI confirmation flows validate non-zero IDs before committing transactions.
