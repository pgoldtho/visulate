# Business Units Web API (`packages/web/server/api/business-units`)

## Functional Overview

This directory contains the Nuxt/Nitro server API route(s) for retrieving business unit data in the web frontend (`packages/web`). Acting as a Backend-for-Frontend (BFF) proxy layer, it communicates with the core Node.js backend API (`packages/server`), normalizes business unit records into a frontend-friendly DTO format (`BusinessUnitDto`), derives display abbreviations, and provides safe error fallback handling so UI consumers receive a predictable array response.

## Files & Component Responsibilities

| File | Route / Export | Responsibilities |
| :--- | :--- | :--- |
| `index.get.ts` | `GET /api/business-units`<br>`BusinessUnitDto` | Nitro event handler (`h3`) that reads `apiBackendUrl` from Nuxt runtime config (defaulting to `http://localhost:4004`), fetches business units from `${backendUrl}/api/v1/contacts/business-units`, and transforms each record into a `BusinessUnitDto` (`id`, `name`, derived 1–4 character uppercase `code` from `businessName` initials, `parentBusinessId`, `propertyCount`, and optional `city`/`state`). Logs errors and returns an empty array `[]` if the backend request fails or returns a non-array payload. |

## Database Dependencies & Interactions

- **Direct Database Dependencies:** None. This directory does not execute SQL queries or connect directly to the database.
- **Indirect Backend Dependencies:** Requests are proxied to `/api/v1/contacts/business-units` on the backend service (`packages/server/src/domains/contacts/contact.service.ts`), which interacts with the following indexed database objects:
  - `PUBLIC.RNT_BUSINESS_UNITS` (TABLE) — Core business unit definitions.
  - `PUBLIC.V_BUSINESS_UNITS_HIERARCHY` (VIEW) — Hierarchical business unit relationships (parent/child structure).
  - `PUBLIC.RNT_PROPERTIES` (TABLE) — Associated properties used to derive business unit property counts.

## Maintenance & Modernization Notes

- **Error Handling & Observability:** `index.get.ts` currently swallows upstream HTTP and network failures by logging to `console.error` and returning `[]`. If the UI needs to distinguish between "no business units configured" and "backend unavailable," consider propagating structured HTTP errors via `createError` from `h3` instead of silently returning an empty list.
- **Type Safety:** Backend response items are currently typed as `any` during mapping. Sharing a common TypeScript contract/schema (e.g., via a shared workspace types package or Zod validation) between `packages/server` and `packages/web` would prevent silent mapping mismatches if backend field names change.
- **Code Derivation Logic:** The `code` field is dynamically generated from the initials of `businessName` (up to 4 characters, defaulting to `'BU'`). If persistent or user-defined business unit codes are introduced in `RNT_BUSINESS_UNITS`, this transformation should be updated to prefer the persisted value.
- **Authentication / Context Forwarding:** The outgoing `fetch` call does not currently forward request headers (such as cookies or authorization tokens). When per-user business unit scoping or authentication enforcement is required on `/api/v1/contacts/business-units`, update the handler to pass through relevant headers from the incoming H3 event.
