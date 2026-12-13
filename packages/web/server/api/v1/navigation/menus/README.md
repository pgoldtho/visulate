# Navigation Menus API (`packages/web/server/api/v1/navigation/menus`)

## Functional Overview

This directory contains the Nuxt/Nitro server API route responsible for retrieving contextual navigation menus for a given navigation tab. Acting as a Backend-for-Frontend (BFF) proxy within `packages/web`, it forwards `GET /api/v1/navigation/menus/:tabName` requests to the core backend server (`apiBackendUrl`, defaulting to `http://localhost:4004`) and provides a graceful fallback menu structure if the upstream service is unreachable or returns an error.

## Files & Component Responsibilities

| File | Responsibility |
| --- | --- |
| `[tabName].get.ts` | Defines the H3/Nitro `GET` event handler for `/api/v1/navigation/menus/:tabName` along with the `MenuPageSummary` and `MenuSection` TypeScript interfaces. Extracts the `tabName` route parameter, fetches contextual menu sections from the backend API, and falls back to a default contextual menu payload on error to preserve UI resilience. |

## Database Dependencies & Interactions

- **Direct Database Dependencies:** None. Files in this directory do not connect to or query the database directly.
- **Upstream Backend Dependencies:** Requests are proxied to the backend navigation API, where `packages/server/src/domains/navigation/navigation.service.ts` queries the following navigation and role tables:
  - `PUBLIC.RNT_MENUS`
  - `PUBLIC.RNT_MENU_TABS`
  - `PUBLIC.RNT_MENU_PAGES`
  - `PUBLIC.RNT_MENU_LINKS`
  - `PUBLIC.RNT_MENU_ROLES`
  - `PUBLIC.RNT_USER_ROLES`

## Submodules / Subdirectories

None. This directory contains only the dynamic route handler for contextual navigation menus.

## Maintenance & Modernization Notes

- **Shared Type Contracts:** `MenuPageSummary` and `MenuSection` are currently declared directly inside `[tabName].get.ts`. If shared across multiple frontend components or backend services, consider extracting them to a shared types package or module to prevent schema drift with `navigation.service.ts`.
- **Auth & Request Forwarding:** As role-based menu filtering (`RNT_MENU_ROLES`, `RNT_USER_ROLES`) evolves, ensure authentication headers, cookies, or session tokens from the incoming H3 event are forwarded to the upstream `fetch` call rather than making an unauthenticated request.
- **Fallback Synchronization:** The hardcoded fallback menu returned in the `catch` block must be kept in sync with actual frontend routes and the `MenuSection` schema so degraded-mode navigation does not lead to broken links.
- **Error Observability:** Currently, upstream failures are caught and logged via `console.error` while returning an HTTP 200 response with fallback data. When modernizing observability, consider structured logging or response headers indicating degraded/fallback mode for easier troubleshooting.
