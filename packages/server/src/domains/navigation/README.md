# Navigation Domain (`packages/server/src/domains/navigation`)

## Functional Overview

The `navigation` domain module manages role-based application navigation, menu hierarchy assembly, and legacy route translation for the Visulate Property Management server (`packages/server`).

It replaces legacy PHP menu management (`code/php/classes/database/rnt_menus.class.php`) with a TypeScript service layer that:
- Retrieves canonical system user roles and role-filtered navigation trees.
- Assembles hierarchical Level 1 (L1) top-level tabs, Level 2 (L2) nested subtabs, menu sections, menu links, and CMS-style menu pages.
- Supports creating and managing navigation metadata (tabs, menus, links, and pages) backed by the `RNT_MENU_*` schema tables.
- Translates legacy Visulate PHP script entrypoints stored in database navigation records into modern Nuxt 3 frontend routes (`packages/web`).

---

## Files & Component Responsibilities

| File | Size | Responsibilities |
| :--- | :--- | :--- |
| `navigation.service.ts` | ~11.4 KB | Implements `NavigationService` using an injected `IDatabasePool`. Executes parameterized SQL queries against the navigation and role tables to list roles (`listRoles`), retrieve and nest L1/L2 tabs (`getNavigationTabs`), assemble role-based navigation trees, manage tabs/menus/links/pages, and resolve modern URLs via `resolveModernRoute`. Raises domain `NotFoundError` and `ValidationError` exceptions on invalid operations. |
| `navigation.types.ts` | ~1.9 KB | Defines TypeScript domain interfaces and DTOs for the navigation module, including `UserRole`, `MenuTab`, `MenuLink`, `MenuPageSummary`, `MenuPage`, `MenuSection`, `RoleNavigationTree`, and mutation payload types (`CreateTabInput`, `CreateMenuInput`, `CreateLinkInput`, `CreatePageInput`). |
| `route-mapper.ts` | ~4.1 KB | Defines `LEGACY_PHP_ROUTE_MAP` and exports `resolveModernRoute`, providing a canonical translation layer from legacy Visulate PHP entrypoint URLs (e.g., `property_home_summary.php`, `property_details.php`, `tenant_tenants.php`, `payment_receiveable.php`) to modern Nuxt 3 routes (e.g., `/business/summary`, `/properties`, `/tenants`, `/billing`, `/accounting/trial-balance`). |

---

## Database Dependencies & Interactions

All database interactions in this directory are encapsulated within `navigation.service.ts` via `IDatabasePool`. Neither `navigation.types.ts` nor `route-mapper.ts` directly accesses the database.

| Database Object | Owner | Type | Role in Navigation Domain | Other Key Codebase References |
| :--- | :--- | :--- | :--- | :--- |
| `RNT_USER_ROLES` | `PUBLIC` | `TABLE` | Stores canonical system roles (`role_id`, `role_name`, `description`) queried by `listRoles()` and used for role-based navigation filtering. | `code/php/classes/database/rnt_users.class.php`, `packages/database/migrations/001_initial_schema.sql`, `packages/database/src/seed.ts`, `packages/server/tests/test_helper.ts` |
| `RNT_MENU_TABS` | `PUBLIC` | `TABLE` | Stores Level 1 (top-level) and Level 2 (child via `parent_tab`) navigation tabs, titles, display order, and target hrefs. | `packages/database/migrations/001_initial_schema.sql`, `packages/database/migrations/007_navigation_cleanup.sql`, `packages/database/src/seed.ts`, `packages/database/tests/schema_validation.test.ts`, `packages/server/tests/test_helper.ts` |
| `RNT_MENU_ROLES` | `PUBLIC` | `TABLE` | Maps navigation tabs/menus to allowed user roles to restrict navigation trees by role. | `code/php/classes/database/rnt_menus.class.php`, `packages/database/migrations/001_initial_schema.sql`, `packages/database/src/seed.ts` |
| `RNT_MENUS` | `PUBLIC` | `TABLE` | Defines menu sections grouped beneath navigation tabs (`MenuSection`). | `packages/database/migrations/001_initial_schema.sql`, `packages/database/src/seed.ts`, `packages/server/tests/test_helper.ts`, `packages/web/layouts/default.vue` |
| `RNT_MENU_LINKS` | `PUBLIC` | `TABLE` | Stores navigable links (`link_title`, `link_url`, `display_seq`) within menu sections; legacy PHP URLs are normalized through `route-mapper.ts`. | `code/php/classes/database/rnt_menus.class.php`, `packages/database/migrations/001_initial_schema.sql`, `packages/database/src/seed.ts`, `packages/server/tests/test_helper.ts` |
| `RNT_MENU_PAGES` | `PUBLIC` | `TABLE` | Stores menu-associated page metadata and CMS content (`page_name`, `sub_page`, `page_title`, `header_content`, `body_content`). | `code/database/plsql/mls_mfr_pkg_v2.sql`, `code/database/plsql/mls_price_ranges_pkg.sql`, `code/php/classes/database/rnt_menus.class.php`, `code/php/classes/database/rnt_search.class.php`, `packages/database/migrations/001_initial_schema.sql`, `packages/database/src/seed.ts` |

---

## Submodules / Subdirectories

This directory has no subdirectories.

---

## Maintenance & Modernization Notes

- **Legacy PHP Route Compatibility**: Because seeded or migrated rows in `RNT_MENU_TABS` and `RNT_MENU_LINKS` may still reference legacy `.php` scripts, `route-mapper.ts` acts as a critical anti-corruption layer. When introducing new Nuxt 3 routes in `packages/web` or retiring legacy PHP screens, update `LEGACY_PHP_ROUTE_MAP` and corresponding seed/migration scripts (`packages/database/migrations/007_navigation_cleanup.sql`, `packages/database/src/seed.ts`) together.
- **Schema Evolution Alignment**: Changes to `RNT_MENU_TABS` or related navigation tables must stay synchronized with `packages/database/tests/schema_validation.test.ts`, `packages/server/tests/test_helper.ts`, and frontend layout consumers such as `packages/web/layouts/default.vue`.
- **Dual-Stack Shared Tables**: `RNT_MENU_PAGES`, `RNT_MENU_LINKS`, `RNT_MENU_ROLES`, and `RNT_USER_ROLES` are also referenced by legacy PHP classes and PL/SQL MLS packages (`mls_mfr_pkg_v2.sql`, `mls_price_ranges_pkg.sql`). Avoid breaking column renames or destructive schema changes while legacy components remain active.
- **Type & Query Consistency**: `navigation.service.ts` maps snake_case SQL result columns to camelCase TypeScript interfaces defined in `navigation.types.ts`. Ensure numeric IDs and sequence fields continue to be explicitly coerced (e.g., `Number(r.role_id)`) when working with database drivers that return `BIGINT`/`NUMERIC` values as strings.
