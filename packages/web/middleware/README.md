# Web Route Middleware (`packages/web/middleware`)

## Functional Overview

This directory contains Nuxt route middleware for the `packages/web` frontend application. In Nuxt, files placed in `middleware/` intercept route navigation before rendering target pages; files using the `.global.ts` suffix automatically run on every route transition.

Currently, this directory provides backwards-compatibility routing to seamlessly transition users and bookmarks from the legacy PHP application to the modernized Nuxt web frontend.

## Files & Component Responsibilities

| File | Scope | Responsibility |
| --- | --- | --- |
| `legacy-redirect.global.ts` | Global Nuxt route middleware | Intercepts incoming route navigations whose `to.path` includes `.php`. Delegates URL translation to `resolveModernRoute(to.fullPath)` (from `@/utils/route-mapper`). When a valid, distinct target route is resolved (`modernRoute !== '#'` and `modernRoute !== path`), performs a permanent HTTP `301` redirect via `navigateTo`. |

## Database Dependencies & Interactions

- **Direct Database Dependencies:** None. Files in `packages/web/middleware` execute purely within the Nuxt routing layer and do not query or modify database objects directly.
- **Indirect Context:** Legacy `.php` links encountered by this middleware may originate from external bookmarks or legacy navigation records managed elsewhere in the system (e.g., `RNT_MENUS`, `RNT_MENU_PAGES`, `RNT_MENU_LINKS`, and `RNT_MENU_TABS` served by `packages/server/src/domains/navigation/navigation.service.ts`).

## Submodules / Subdirectories

None. This directory has no subdirectories.

## Maintenance & Modernization Notes

- **Route Mapping Dependency:** `legacy-redirect.global.ts` relies on `resolveModernRoute` in `@/utils/route-mapper`. When migrating additional legacy PHP pages or restructuring Nuxt routes, keep the route mapper synchronized so legacy URLs resolve cleanly without returning `'#'`.
- **301 Redirect Caching:** The middleware issues HTTP `301` (Moved Permanently) redirects. Because browsers and CDNs aggressively cache `301` responses, verify route mappings thoroughly before deploying changes to production.
- **Redirect Loop & Query String Safety:** `resolveModernRoute` receives `to.fullPath` (including query parameters), while the loop-prevention check compares `modernRoute !== path` (`to.path`). Ensure `resolveModernRoute` never returns a `.php` path with query parameters that could trigger repeated redirection.
- **Future Decommissioning:** Once legacy `.php` URLs are fully retired from bookmarks and database navigation tables, this global client/SSR middleware can be removed or replaced with static Nitro `routeRules` or reverse-proxy redirect rules to eliminate per-navigation checks.
