# Web Server (`packages/web/server`)

## Functional Overview

`packages/web/server` is the server-side root directory for the Nuxt/Nitro web application (`packages/web`). It acts as the Backend-for-Frontend (BFF) layer, providing server-side HTTP endpoints under `/api/*` that bridge the Nuxt frontend and upstream backend domain services in `packages/server`.

By isolating server-side routing, request proxying, response aggregation, and stub endpoints within this directory, the web frontend avoids coupling directly to internal backend implementations or database schemas.

## Files & Component Responsibilities

This directory currently contains **no direct files**. It serves as the top-level structural container for Nuxt/Nitro server modules, which are organized within subdirectories (currently `api/`).

| File / Entry | Type | Responsibility |
| :--- | :--- | :--- |
| `api/` | Directory | Contains all Nuxt/Nitro `/api/*` BFF route handlers (see [Submodules / Subdirectories](#submodules--subdirectories)). |

## Database Dependencies & Interactions

**None.** Neither `packages/web/server` nor its `api/` subdirectory has any direct database dependencies.

All direct interactions with the `property_mgmt` database (e.g., `RNT_*` tables and `V_*` views) are owned by `packages/server` and `packages/database`. This directory interacts with domain data exclusively through HTTP API calls, proxies, or stubbed responses in its child route handlers.

## Submodules / Subdirectories

- **[`api/`](./api/README.md)**: Root directory for the Nuxt/Nitro Backend-for-Frontend (BFF) `/api/*` route hierarchy, organizing domain-specific and versioned proxy, aggregation, and stub endpoints with no direct database dependencies.

## Maintenance & Modernization Notes

- **Preserve BFF Boundaries**: Keep `packages/web/server` strictly free of direct database queries or ORM connections. Business logic and persistence should remain centralized in `packages/server`.
- **Replace Stub Endpoints Incrementally**: As domain APIs in `packages/server` are completed during modernization, transition stubbed BFF routes under `api/` to live proxied or aggregated service calls while preserving stable contracts for the Nuxt frontend.
- **Nuxt/Nitro Conventions**: If shared BFF logic grows (such as request authentication forwarding, error normalization, or shared fetch clients), introduce standard Nitro directories alongside `api/`—such as `utils/`, `middleware/`, or `plugins/`—to avoid duplicating boilerplate across route handlers.
