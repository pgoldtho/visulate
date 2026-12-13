# Web Server API v1 (`packages/web/server/api/v1`)

## Functional Overview

This directory defines the `v1` versioned API namespace for the Nuxt/Nitro Backend-for-Frontend (BFF) server layer in `packages/web`. Through Nitro's file-based server routing, all route handlers nested under this directory are exposed under the `/api/v1/*` path prefix.

Rather than implementing domain logic directly, the BFF layer acts as a lightweight proxy and resilience boundary between the web frontend and the backend application server (`packages/server`). Currently, the `v1` namespace organizes role-based navigation endpoints under the `navigation/` submodule.

## Files & Component Responsibilities

This directory contains no direct source files. It serves strictly as a versioned routing container for child endpoint directories.

| Path | Type | Responsibility |
| :--- | :--- | :--- |
| `navigation/` | Subdirectory | Hosts the `/api/v1/navigation/*` Nitro GET endpoint handlers. |

## Database Dependencies & Interactions

**Direct Database Dependencies:** None.

Files under `packages/web/server/api/v1` do not connect to or query the database directly. All persistence and query execution are delegated to `packages/server` over HTTP.

**Indirect Upstream Dependencies:**
- Requests proxied through the `navigation/` endpoints are fulfilled by the backend navigation domain (`packages/server/src/domains/navigation/navigation.service.ts`), which queries navigation and role-access metadata tables including `RNT_MENUS`, `RNT_MENU_TABS`, `RNT_MENU_PAGES`, `RNT_MENU_LINKS`, `RNT_MENU_ROLES`, and `RNT_USER_ROLES`.

## Submodules / Subdirectories

- **[`navigation/`](./navigation/README.md)**: Provides Nuxt/Nitro BFF GET endpoints (`/api/v1/navigation/roles`, `/api/v1/navigation/tabs`, and `/api/v1/navigation/tree`) that proxy role-based navigation metadata requests to the backend server with graceful fallback responses.

## Maintenance & Modernization Notes

- **API Versioning**: Keep breaking contract changes isolated by introducing new version namespaces (e.g., `v2/`) if frontend/backend payloads diverge significantly, while keeping backwards-compatible additions within `v1/`.
- **BFF Boundary Discipline**: Avoid introducing direct SQL queries or business rules into Nitro API routes. Continue routing domain operations through `packages/server` so validation, authorization, and data access remain centralized.
- **Consistent Proxy Patterns**: When adding new domain subdirectories under `v1/` (such as properties, tenancy, billing, or accounting), standardize backend base URL configuration, request header/auth forwarding, timeout handling, and fallback error responses across handlers.
