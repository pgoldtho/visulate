# Navigation API Endpoints (`v1`)

## Functional Overview

The `packages/web/server/api/v1/navigation` directory implements the Nuxt/Nitro Backend-for-Frontend (BFF) API routes for dynamic application navigation under `/api/v1/navigation/*`. These server handlers act as a lightweight proxy layer between the Nuxt web frontend and the core backend API server (`config.apiBackendUrl`, defaulting to `http://localhost:4004`).

Each handler forwards role-scoped navigation requests (roles, top-level tabs/subtabs, and hierarchical navigation trees) to the backend service and provides resilient error handling with safe fallback payloads so that frontend layouts degrade gracefully if the backend service is unreachable.

## Files & Component Responsibilities

| File | Endpoint | Query Parameters | Responsibility & Fallback Behavior |
| :--- | :--- | :--- | :--- |
| `roles.get.ts` | `GET /api/v1/navigation/roles` | None | Proxies requests to `${backendUrl}/api/v1/navigation/roles` to retrieve available navigation/user roles. Logs errors and returns an empty array (`[]`) if the backend is unavailable or returns a non-OK HTTP status. |
| `tabs.get.ts` | `GET /api/v1/navigation/tabs` | `role` (optional) | Proxies requests to `${backendUrl}/api/v1/navigation/tabs` (forwarding URL-encoded `?role=...` when supplied) to retrieve top-level navigation tabs and their nested `subtabs`. On failure, logs the error and returns a hardcoded fallback tab structure (including `property` and `financials` sections) so core application navigation remains functional. |
| `tree.get.ts` | `GET /api/v1/navigation/tree` | `role` (optional) | Proxies requests to `${backendUrl}/api/v1/navigation/tree` (forwarding URL-encoded `?role=...` when supplied) to retrieve the full navigation tree. Logs errors and returns `null` if the upstream request fails. |

## Database Dependencies & Interactions

### Direct Database Dependencies
**None.** All files in this directory are stateless Nitro/H3 HTTP proxy handlers and do not execute database queries or import database clients directly.

### Indirect (Upstream Backend) Database Dependencies
Requests proxied by these endpoints are fulfilled by the backend navigation domain (`packages/server/src/domains/navigation/navigation.service.ts`), which interacts with the following PostgreSQL/Oracle-migrated tables:
- `PUBLIC.RNT_USER_ROLES` — Role definitions exposed via `/roles` and used to filter navigation visibility.
- `PUBLIC.RNT_MENU_ROLES` — Role-to-menu authorization mappings.
- `PUBLIC.RNT_MENU_TABS` — Top-level and nested tab metadata returned by `/tabs` and `/tree`.
- `PUBLIC.RNT_MENUS` — Contextual navigation menu groupings.
- `PUBLIC.RNT_MENU_LINKS` — Individual menu link items and routes.
- `PUBLIC.RNT_MENU_PAGES` — Page-to-menu association records.

## Submodules / Subdirectories

- **`menus/`**: Implements the Nuxt/Nitro BFF API endpoint (`GET /api/v1/navigation/menus/:tabName`) that proxies contextual navigation menu requests to the backend server with resilient fallback handling.

## Maintenance & Modernization Notes

- **Shared Proxy Utility:** All handlers duplicate runtime config resolution (`useRuntimeConfig().apiBackendUrl || 'http://localhost:4004'`), `fetch` error handling, and query forwarding. Consider extracting a shared Nitro server helper (e.g., using `$fetch` from `ofetch` with centralized timeout, auth header forwarding, and structured logging).
- **Authentication & Context Forwarding:** Currently, only the `role` query parameter is forwarded; cookies, `Authorization` headers, and correlation IDs are not passed through to the backend. If role derivation moves from query parameters to authenticated server sessions/JWTs, update these handlers to forward auth headers and derive role context server-side.
- **Fallback Drift (`tabs.get.ts`):** The static fallback tab definitions in `tabs.get.ts` can drift out of sync with `RNT_MENU_TABS` seed data (`packages/database/src/seed.ts`) and frontend routes. Keep fallback routes aligned with active Nuxt pages or surface a degraded-mode indicator to the client when fallback data is served.
- **Error Observability & Caching:** Swallowing backend failures via `try/catch` returns HTTP `200` with fallback data, which can mask upstream outages in monitoring. Consider adding structured error metrics/headers (e.g., `X-Navigation-Fallback: true`) and short-lived Nitro caching (`cachedEventHandler`) for read-heavy navigation metadata.
