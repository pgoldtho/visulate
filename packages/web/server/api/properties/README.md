# Properties Server API (`packages/web/server/api/properties`)

## Functional Overview

This directory contains Nuxt/Nitro server API route handlers (built with `h3`) that act as a Backend-for-Frontend (BFF) proxy and data-transformation layer for property management endpoints in the web application (`packages/web`).

Rather than querying the database directly, these routes forward HTTP requests to the upstream backend REST API (configured via Nuxt runtime config `apiBackendUrl`, defaulting to `http://localhost:4004`), aggregate related resources where needed (such as combining property details with property units), and normalize payloads (including GeoJSON coordinates, occupancy metrics, and field naming) for consumption by frontend Vue components.

---

## Files & Component Responsibilities

| File | HTTP Route | Responsibilities |
| :--- | :--- | :--- |
| `index.get.ts` | `GET /api/properties` | Lists properties by proxying query parameters (`businessId`, `status`, `limit`, `offset`) to `${backendUrl}/api/v1/properties`. Normalizes the backend response (supporting either a raw array or `{ properties: [...] }`) into frontend summary objects containing formatted addresses, GeoJSON-derived `latitude`/`longitude`, `unitCount`, `occupiedUnits`, `monthlyGrossRent`, and calculated `occupancyRate`. |
| `[id].get.ts` | `GET /api/properties/:id` | Retrieves detailed information for a single property by validating the `:id` route parameter and fetching `${backendUrl}/api/v1/properties/:id`. Performs a secondary fetch to `${backendUrl}/api/v1/properties/:id/units` (gracefully falling back to an empty array on failure), extracts GeoJSON coordinates, and maps unit records (`unitId`, `unitNumber`, `bedrooms`, `bathrooms`, `sqft`, `targetRent`, `status`) into the frontend schema. |

---

## Database Dependencies & Interactions

### Direct Dependencies
- **None.** No files in this directory execute SQL queries or directly reference database objects.

### Indirect Upstream Dependencies
These endpoints depend on the upstream REST API served by `packages/server` (specifically `packages/server/src/domains/properties/property.service.ts`), which interacts with the following indexed database tables:
- **`PUBLIC.RNT_PROPERTIES`** (TABLE) — Primary source for property metadata, addresses, and spatial geometry (`geom`).
- **`PUBLIC.RNT_PROPERTY_UNITS`** (TABLE) — Source for individual rental units associated with a property (`beds`, `baths`, `sqFt`, `targetRent`, `status`).

---

## Submodules / Subdirectories

This directory contains no subdirectories.

---

## Maintenance & Modernization Notes

- **Query Parameter Validation (`index.get.ts`):** `businessId` is unconditionally appended via `params.append('businessId', String(query.businessId))`. If `businessId` is omitted from the request query, it will serialize as the literal string `"undefined"`. Guarding this check (similar to `status`, `limit`, and `offset`) or returning a `400 Bad Request` error when required will prevent unexpected upstream failures.
- **Waterfall vs. Parallel Fetching (`[id].get.ts`):** Currently, the property detail request and the `/units` request are executed sequentially (`await fetch(...)` followed by another `await fetch(...)`). Executing them concurrently with `Promise.allSettled` (or returning embedded units from a single backend endpoint) can reduce latency.
- **Placeholder Fields & Type Safety (`[id].get.ts`):** Unit mapping explicitly sets `tenantName: undefined` and `leaseEnd: undefined`, and both handlers rely on `any` for backend JSON payloads. Introducing shared TypeScript DTO interfaces between `packages/server` and `packages/web` and wiring active tenancy data (when needed) will improve type safety and maintainability.
- **Error Handling Consistency:** `[id].get.ts` translates upstream `404` and non-OK statuses into structured `h3` errors via `createError`, whereas `index.get.ts` throws a generic `Error` on non-OK responses. Standardizing error propagation across both handlers (and forwarding auth headers/cookies if authentication is enforced upstream) is recommended.
