# Dashboard Server API (`packages/web/server/api/dashboard`)

## Functional Overview

This directory contains Nuxt Nitro server API route handlers (`h3`) that serve as a Backend-for-Frontend (BFF) aggregation layer for the web application's dashboard. Rather than requiring the browser client to orchestrate multiple upstream API calls and perform client-side calculations, endpoints in this directory aggregate portfolio-level metrics from the core backend service (`packages/server`) and return normalized summary statistics scoped to a selected business unit (`businessUnitId`).

## Files & Component Responsibilities

| File | Route | Responsibility |
| :--- | :--- | :--- |
| `stats.get.ts` | `GET /api/dashboard/stats` | Validates the required `businessUnitId` query parameter (returning HTTP `400` if omitted) and aggregates portfolio KPIs from the backend service configured via `useRuntimeConfig().apiBackendUrl` (defaulting to `http://localhost:4004`). Fetches property inventory from `/api/v1/properties?businessId={businessUnitId}` to calculate `totalProperties`, `totalUnits`, `occupiedUnits`, `occupancyRate`, and `monthlyGrossRent`, and fetches accounts receivable aging from `/api/v1/billing/ar/aging?businessId={businessUnitId}` to compute `totalArOutstanding` and `delinquentAccountsCount`. Upstream failures are caught independently and logged as warnings, allowing partial metrics to degrade gracefully to `0`. |

## Database Dependencies & Interactions

This directory has **no direct database dependencies** (`stats.get.ts` does not execute SQL queries or import database clients).

All data access is delegated indirectly over HTTP to the backend API (`packages/server`):
- **Property & Unit Metrics** (`GET /api/v1/properties`): Backed by `packages/server/src/domains/properties/property.service.ts`, which queries `RNT_PROPERTIES` and `RNT_PROPERTY_UNITS`.
- **AR Aging & Delinquency Metrics** (`GET /api/v1/billing/ar/aging`): Backed by `packages/server/src/domains/billing/billing.service.ts`, which operates over `RNT_ACCOUNTS_RECEIVABLE`, `RNT_TENANCY_AGREEMENT`, `RNT_TENANT`, `RNT_PROPERTIES`, `RNT_PROPERTY_UNITS`, `RNT_PEOPLE`, and `RNT_PAYMENT_TYPES`.

## Submodules / Subdirectories

None. This directory contains only top-level Nitro route handlers.

## Maintenance & Modernization Notes

- **Parallelize Upstream Requests:** `stats.get.ts` currently awaits `/api/v1/properties` and `/api/v1/billing/ar/aging` sequentially. Executing both requests concurrently with `Promise.allSettled` will reduce dashboard latency while preserving independent fault tolerance.
- **Input Validation & Parameter Naming:** `businessUnitId` is checked for presence and coerced with `Number(query.businessUnitId)`, but `NaN` or non-positive values are not rejected. Adding strict numeric validation (e.g., via Zod or `Number.isInteger`) prevents invalid `businessId` parameters from reaching the backend.
- **Pagination & Aggregation Scalability:** Property totals (`totalUnits`, `occupiedUnits`, `monthlyGrossRent`) are currently reduced in memory from the `/api/v1/properties` list payload. If the backend introduces pagination or portfolios grow large, these totals will become incomplete or slow; moving KPI aggregation into a dedicated backend summary endpoint (or database summary view such as `V_PROPERTIES_SUMMARY` / `V_AR_AGING`) is recommended.
- **Error Observability & Auth Forwarding:** Currently, failed upstream calls silently fall back to `0` with only a `console.warn`. Consider surfacing partial-failure metadata to the UI and ensuring authentication headers/cookies from the incoming `event` are forwarded to the backend API once endpoint authentication is enforced.
