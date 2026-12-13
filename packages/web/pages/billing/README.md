# Billing Pages (`packages/web/pages/billing`)

## Functional Overview

The `packages/web/pages/billing` directory contains the Nuxt/Vue frontend page routes for managing tenant billing and accounts receivable (AR) in the Visulate Property Management web application.

This module serves the `/billing` route, providing property managers with an overview of outstanding receivables, accounts receivable aging summaries (broken down into `current`, `30-day`, `60-day`, and `90+ day` aging buckets), and invoice/receivable tracking across properties, units, and tenants.

## Files & Component Responsibilities

| File | Size | Description & Responsibilities |
| :--- | :--- | :--- |
| `index.vue` | ~10.5 KB | Main billing and accounts receivable dashboard page (`/billing`). Uses Nuxt's `useAsyncData` for data fetching and integrates with the Pinia `usePropertiesStore` (`@/stores/properties`). Defines TypeScript interfaces for `AgingBucketSummary` (`current`, `days30`, `days60`, `days90Plus`, `totalOutstanding`) and `ReceivableItem` (`arId`, `invoiceDate`, `dueDate`, `propertyName`, `unitNumber`, `tenantName`, etc.). Renders aging KPI cards, searchable/filterable receivable tables, and billing action controls using shared UI components (`Card`, `Table`, `Badge`, `Button`, `Input`) and `lucide-vue-next` icons. |

## Database Dependencies & Interactions

### Direct Database Dependencies
- **None.** As a presentation-layer Nuxt page within `packages/web`, `index.vue` does not connect directly to the database or execute SQL queries.

### Indirect Backend Data Domain
This page consumes API data served by the backend billing domain (`packages/server/src/domains/billing/billing.service.ts`), which interacts with the following indexed database objects:
- **`PUBLIC.RNT_ACCOUNTS_RECEIVABLE`** *(TABLE)* — Core receivable and invoice records (`arId`, invoice dates, due dates, and balances).
- **`PUBLIC.RNT_PROPERTIES`** & **`PUBLIC.RNT_PROPERTY_UNITS`** *(TABLES)* — Property and unit metadata associated with billed receivables.
- **`PUBLIC.RNT_TENANCY_AGREEMENT`**, **`PUBLIC.RNT_TENANT`**, & **`PUBLIC.RNT_PEOPLE`** *(TABLES)* — Lease and tenant details for each receivable item.
- **`PUBLIC.RNT_PAYMENT_TYPES`** *(TABLE)* — Charge and payment classification metadata.
- **`PUBLIC.V_AR_AGING`** *(VIEW)* — Accounts receivable aging view defined in `packages/database/migrations/002_views.sql` supporting aging bucket aggregations.

## Submodules / Subdirectories

This directory contains no subdirectories.

## Maintenance & Modernization Notes

- **API Contract Alignment**: The `AgingBucketSummary` and `ReceivableItem` TypeScript interfaces defined in `index.vue` should stay synchronized with the response DTOs returned by `packages/server/src/domains/billing/billing.service.ts`. Consider extracting shared billing types into a dedicated frontend types module or shared workspace package if additional billing pages or sub-components are introduced.
- **State & Context Synchronization**: Because `index.vue` imports `usePropertiesStore`, ensure changes to global property/business-unit selection properly trigger reactive data reloads via `useAsyncData`.
- **Component Modularization**: At ~10.5 KB, `index.vue` encapsulates both aging summary presentation and tabular receivables management. If billing workflows expand (e.g., batch rent generation, invoice detail drawers, or payment allocation modals), split aging summary cards and the receivables data table into reusable components under `packages/web/components/billing/`.
