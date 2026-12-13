# Web Utilities (`packages/web/utils`)

## Functional Overview

The `packages/web/utils` directory houses shared client-side utility modules for the modern Nuxt 3 web application (`packages/web`). Currently, it provides canonical route-translation mappings that bridge legacy Visulate PHP script entrypoints and obsolete URLs to their corresponding modern Nuxt 3 application routes across business portfolio, property management, tenancy, and financial domains.

## Files & Component Responsibilities

| File | Responsibilities |
| :--- | :--- |
| `route-mapper.ts` | Exports `LEGACY_PHP_ROUTE_MAP`, a canonical dictionary mapping legacy PHP entrypoint filenames (e.g., `property_home_summary.php`, `property_details.php`, `tenant_agreements.php`, `payment_receiveable.php`, `payment_ledger.php`) and legacy sub-action script variants to modern Nuxt 3 route paths (such as `/business/*`, `/properties/*`, `/tenants/*`, `/billing`, `/financials/*`, and `/accounting/*`). |

## Database Dependencies & Interactions

This directory has **no direct database dependencies** and does not execute SQL queries or access database objects directly.

- **Indirect Relationship**: Menu metadata stored in the database navigation tables (`PUBLIC.RNT_MENUS`, `PUBLIC.RNT_MENU_TABS`, `PUBLIC.RNT_MENU_PAGES`, and `PUBLIC.RNT_MENU_LINKS`)—served via `packages/server/src/domains/navigation/navigation.service.ts` and consumed in the web shell (e.g., `packages/web/layouts/default.vue`)—historically referenced legacy PHP script entrypoints. `route-mapper.ts` acts as a pure frontend translation layer so legacy menu links, migrated navigation records, and user bookmarks resolve cleanly to Nuxt 3 pages without coupling frontend routing logic to database schemas.

## Submodules / Subdirectories

This directory contains no subdirectories.

## Maintenance & Modernization Notes

- **Keeping Route Mappings Synchronized**: Whenever Nuxt 3 pages in `packages/web/pages` are added, renamed, or reorganized—or when navigation seed/migration data in `packages/database/src/seed.ts` and `packages/database/migrations/007_navigation_cleanup.sql` is updated—verify that `LEGACY_PHP_ROUTE_MAP` remains aligned with active routes.
- **Preserving Legacy Spelling Quirks**: Some legacy PHP keys intentionally retain historical spellings (for example, `property_expence.php` and `payment_receiveable.php`). Do not "fix" legacy keys unless the corresponding legacy references and database menu entries have been completely retired.
- **Deprecation Path**: Once all database-driven navigation links (`RNT_MENU_PAGES`, `RNT_MENU_LINKS`) and external bookmarks have fully transitioned to native Nuxt 3 paths, legacy PHP mappings can be gradually deprecated or narrowed to redirect-only fallbacks.
- **Nuxt Auto-Imports**: Files placed in `packages/web/utils` are automatically discoverable by Nuxt 3's `utils/` auto-import convention; keep exports clean, typed, and free of side effects so they remain safe for both client-side and SSR/static evaluation.
