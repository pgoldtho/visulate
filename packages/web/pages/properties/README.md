# Properties Pages (`packages/web/pages/properties`)

## Functional Overview

This directory contains the Nuxt 3 file-based route pages for the **Properties** module of the web application (`packages/web`). It provides the user interface for browsing, searching, and inspecting managed real estate properties across business units.

Pages in this directory use Vue 3 (`<script setup lang="ts">`), Nuxt data-fetching composables (`useAsyncData`, `useRoute`), shared Pinia state (`usePropertiesStore`), and Shadcn-style UI primitives (`@/components/ui/*`) with `lucide-vue-next` iconography.

- **`/properties` (`index.vue`)**: Serves as the portfolio overview and directory view, supporting search filtering, business unit context loading, and toggling between grid and map presentations (`'grid' | 'map'`).
- **`/properties/:id` (`[id].vue`)**: Serves as the single-property detail workspace, displaying structured property metadata, unit/tabular breakdowns, financial/occupancy indicators, and map/location context for a specific property ID.

## Files & Component Responsibilities

| File | Route | Responsibilities |
| :--- | :--- | :--- |
| `index.vue` | `/properties` | Portfolio listing page for properties. Defines the `PropertySummary` interface (`propertyId`, `propertyName`, `address`, `unitCount`, `occupiedUnits`, `monthlyGrossRent`, `occupancyRate`, coordinates, `businessUnitId`, `status`), initializes business unit state via `propertiesStore.fetchBusinessUnits()`, manages `searchQuery` and `viewMode` (`grid` / `map`), and renders summary cards/views with refresh and error/empty-state controls. |
| `[id].vue` | `/properties/:id` | Dynamic property detail page. Resolves the route `id` parameter (`propertyId`), defines the `PropertyDetail` interface (`propertyId`, `businessUnitId`, `propertyName`, `address`, `city`, `state`, `zipcode`, etc.), fetches property details asynchronously via `useAsyncData` and `usePropertiesStore`, and presents detailed cards and tabular data (`Table`, `Card`, `Badge`, `Button`) covering units, occupancy, financial metrics, scheduling/leases, maintenance, and location mapping. |

## Database Dependencies & Interactions

**Direct Database Dependencies:** None.

As frontend Nuxt pages, neither `index.vue` nor `[id].vue` connects to or queries the database directly. All data access is decoupled through `usePropertiesStore` (`@/stores/properties`) and backend API calls executed via Nuxt's `useAsyncData`.

**Indirect Backend Data Lineage:**
Based on the repository's codebase dependency index, property data surfaced by these views is backed on the server (`packages/server/src/domains/properties/property.service.ts` and related domain services) by the following core database objects:
- `PUBLIC.RNT_PROPERTIES` (TABLE) — Core property master records and addresses.
- `PUBLIC.RNT_PROPERTY_UNITS` (TABLE) — Individual rental units associated with each property.
- `PUBLIC.RNT_BUSINESS_UNITS` (TABLE) / `PUBLIC.V_BUSINESS_UNITS_HIERARCHY` (VIEW) — Business unit scoping loaded via `propertiesStore.fetchBusinessUnits()`.
- `PUBLIC.V_PROPERTIES_SUMMARY` (VIEW) — Aggregated property-level summary metrics (unit counts, occupancy, and rent roll context).
- `PUBLIC.RNT_TENANCY_AGREEMENT` / `PUBLIC.V_ACTIVE_TENANCY_AGREEMENTS` — Occupancy and active lease information associated with property units.

## Submodules / Subdirectories

None. This directory is a leaf route folder containing only page components.

## Maintenance & Modernization Notes

- **Shared Type Definitions**: `PropertySummary` (`index.vue`) and `PropertyDetail` (`[id].vue`) are currently exported directly from page SFCs. When refactoring or sharing contracts with stores and API clients, consider centralizing these TypeScript interfaces in a dedicated types module (or shared `@visulate` contract package) to prevent schema drift between frontend views and `packages/server`.
- **Store & SSR Hydration**: Both pages rely on `useAsyncData` and `usePropertiesStore`. Ensure async data keys remain deterministic (especially parameterized by `propertyId` in `[id].vue`) and watch route param changes cleanly so client-side navigation between properties avoids stale state or hydration mismatches.
- **API & Schema Alignment**: Because `PropertySummary` and `PropertyDetail` reflect fields derived from `RNT_PROPERTIES`, `RNT_PROPERTY_UNITS`, and `V_PROPERTIES_SUMMARY`, any column renames or aggregations changed in `packages/database/migrations/` or `packages/server/src/domains/properties/` must be coordinated with the DTO mappings consumed by these pages.
- **Component Decomposition**: `[id].vue` (~13 KB) and `index.vue` (~9.5 KB) combine layout, filtering/view-state logic, and presentation. As map views, unit tables, and property financials grow, extracting reusable child components into `packages/web/components/properties/` will improve testability and maintainability.
