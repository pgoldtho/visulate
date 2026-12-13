# Web Application Layouts (`packages/web/layouts`)

## Functional Overview

The `packages/web/layouts` directory contains the top-level Nuxt/Vue layout shell(s) for the Visulate Property Management web frontend. Layouts in this directory define the persistent application chrome shared across pages—including multi-level database-driven navigation, responsive mobile navigation, a collapsible contextual sidebar (supporting searchable, grouped property lists and contextual menu sections), route resolution between legacy menu metadata and modern frontend routes, and global UI overlays such as the AI Transaction Copilot modal.

## Files & Component Responsibilities

| File | Size | Responsibilities |
| :--- | :--- | :--- |
| `default.vue` | ~22 KB | Primary Nuxt application shell (`<script setup lang="ts">`). Integrates `useNavigationStore`, `usePropertiesStore`, and `useCopilotStore` to render top-level (L1) navigation tabs, a collapsible contextual (L3) sidebar, and mobile navigation drawers. Displays a searchable, grouped property list (`filteredGroupedProperties`) when the active route starts with `/properties` or when the active L1 tab is `property` or `tenant`, alongside contextual navigation menus (`navStore.contextualMenus`). Uses `resolveModernRoute` (`@/utils/route-mapper`) to map database-defined navigation targets to modern frontend routes and mounts the global `TransactionCopilotModal` (`@/components/ai/TransactionCopilotModal.vue`). |

## Database Dependencies & Interactions

As a frontend presentation layer, `packages/web/layouts` does not execute SQL directly against the database. Instead, it consumes navigation and domain data through Pinia stores (`useNavigationStore`, `usePropertiesStore`) backed by backend API services (such as `packages/server/src/domains/navigation/navigation.service.ts`).

### Indexed Database Objects

| Object Name | Owner | Type | Accessing File(s) | Interaction & Context |
| :--- | :--- | :--- | :--- | :--- |
| `RNT_MENUS` | `PUBLIC` | `TABLE` | `default.vue` | Referenced in the frontend layout context for database-driven menu structure and navigation metadata. At runtime, menu definitions are served via `packages/server/src/domains/navigation/navigation.service.ts` (which also coordinates with `RNT_MENU_TABS`, `RNT_MENU_PAGES`, `RNT_MENU_LINKS`, `RNT_MENU_ROLES`, and `RNT_USER_ROLES`) and hydrated into `useNavigationStore` (`MenuTab`, `MenuSection`, `MenuPageSummary`). |

### Related Cross-Repository Consumers of `RNT_MENUS`
- `packages/database/migrations/001_initial_schema.sql` (table definition)
- `packages/database/src/seed.ts` (initial navigation seed data)
- `packages/server/src/domains/navigation/navigation.service.ts` (server-side menu resolution)
- `packages/server/tests/test_helper.ts` (test fixtures/setup)

## Submodules / Subdirectories

This directory contains no subdirectories.

## Maintenance & Modernization Notes

- **Decoupling Legacy Menu Identifiers:** `default.vue` relies on `resolveModernRoute` (`@/utils/route-mapper`) and string-based L1 tab checks (e.g., `l1 === 'property' || l1 === 'tenant'`) tied to metadata originating in `RNT_MENUS` / `RNT_MENU_TABS`. If menu tab names or legacy route keys are modified in database migrations or `packages/database/src/seed.ts`, verify that both `route-mapper` and `isPropertyContext` in `default.vue` remain aligned.
- **Component Decomposition:** At ~22 KB, `default.vue` combines top navigation, mobile drawer state, searchable property sidebar filtering, contextual menu rendering, and the AI copilot modal trigger. Extracting the navigation bar, collapsible L3 contextual sidebar, and property search panel into dedicated components under `packages/web/components` will improve readability and testability.
- **Role-Based Navigation & Schema Changes:** Because navigation visibility is driven by `RNT_MENUS` and related navigation tables via `navigation.service.ts`, any schema or API contract changes affecting `MenuTab`, `MenuSection`, or `MenuPageSummary` types in `@/stores/navigation` should be validated directly against `default.vue`.
