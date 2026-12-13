# Web Frontend Pages (`packages/web/pages`)

## Functional Overview

The `packages/web/pages` directory serves as the root of Nuxt 3's file-based routing system for the Visulate Property Management web application. It defines the top-level application views—including the portfolio executive dashboard (`/`), the AI Intelligence Hub (`/ai-assistant`), and a dynamic catch-all workspace route (`/[...slug]`)—and organizes feature-specific routes into domain subdirectories (`accounting`, `billing`, and `properties`).

Pages in this directory are built with Vue 3 `<script setup lang="ts">`, styled with Tailwind CSS and shared UI primitives (`@/components/ui/*`), and connected to backend REST services via Pinia stores (`usePropertiesStore`, `useNavigationStore`, `useCopilotStore`) and Nuxt's `useAsyncData` composable.

## Files & Component Responsibilities

| File | Route | Responsibilities |
| :--- | :--- | :--- |
| `index.vue` | `/` | Implements the main portfolio dashboard. Loads business units via `usePropertiesStore` and aggregates summary KPIs (`DashboardSummary`: total properties, total/occupied units, occupancy rate, outstanding AR, delinquent accounts count, monthly gross rent, and recent transactions) alongside quick-access controls and `useCopilotStore` integration. |
| `ai-assistant.vue` | `/ai-assistant` | Implements the **AI Intelligence Hub**, a tabbed workspace (`copilot`, `ocr`, `yardi`) providing natural language transaction logging via `useCopilotStore`, multimodal vendor bill OCR extraction via `BillIntakeDropzone` (`@/components/ai/BillIntakeDropzone.vue`), and Yardi historical data backfill workflows. |
| `[...slug].vue` | `/*` (catch-all) | Acts as a dynamic fallback workspace page for navigation routes that do not yet have dedicated Nuxt page implementations. Resolves page titles and categories by matching `route.path` against `useNavigationStore` (`activeSubtabs` and `tabs`), falling back to formatted route slug segments, and displays contextual workspace navigation backed by `usePropertiesStore`. |

## Database Dependencies & Interactions

No files directly inside `packages/web/pages` have direct database dependencies (`[]` in the indexed dependency graph). In accordance with the application's decoupled architecture, all database interactions occur through backend APIs in `packages/server`, consumed indirectly by these pages via Pinia stores and Nuxt data fetching:

- **Dashboard (`index.vue`)**: Indirectly surfaces data from property, unit, business unit, receivables, and ledger domain services (backed by tables/views such as `RNT_PROPERTIES`, `RNT_PROPERTY_UNITS`, `RNT_BUSINESS_UNITS`, `RNT_ACCOUNTS_RECEIVABLE`, and `RNT_LEDGER_ENTRIES`).
- **AI Intelligence Hub (`ai-assistant.vue`)**: Connects to AI transaction and bill-intake backend services (such as `packages/server/src/ai/transaction_copilot.service.ts`, which interacts with `RNT_PAYMENTS` and related accounting/payable domains).
- **Catch-All Workspace (`[...slug].vue`)**: Resolves dynamic menu metadata populated by `useNavigationStore`, which is served from the backend navigation domain (`RNT_MENUS`, `RNT_MENU_TABS`, `RNT_MENU_PAGES`, `RNT_MENU_LINKS`, `RNT_MENU_ROLES`).

## Submodules / Subdirectories

- **`accounting/`**: Hosts the Nuxt/Vue frontend pages for the accounting module, currently providing the Trial Balance report (`trial-balance.vue`) scoped by business unit and accounting period via the `/api/ledger/trial-balance` API.
- **`billing/`**: Implements the `/billing` Nuxt frontend page for viewing accounts receivable aging summaries and managing tenant invoices across properties and units via the backend billing service.
- **`properties/`**: Implements the Nuxt 3 frontend pages for the Properties module, providing the searchable grid/map portfolio listing (`/properties`) and dynamic single-property detail view (`/properties/:id`) backed by `usePropertiesStore`.

## Maintenance & Modernization Notes

- **Retiring Catch-All Routes**: As legacy Oracle/PHP menu entries (mapped via `RNT_MENU_TABS` / `RNT_MENU_PAGES`) are modernized into native Nuxt pages, add dedicated route files or subdirectories here; Nuxt's router will automatically prioritize specific routes over `[...slug].vue`.
- **Route & Navigation Sync**: Ensure any route path changes in this directory remain synchronized with the seeded menu hrefs in `packages/database/src/seed.ts` and `packages/server/src/domains/navigation/navigation.service.ts` so `useNavigationStore` tab matching continues to work reliably.
- **SSR & State Hydration**: Because `index.vue` performs async initialization (`propertiesStore.fetchBusinessUnits()` and `useAsyncData`), preserve Nuxt SSR-compatible fetching patterns when refactoring dashboard widgets or adding business-unit filtering.
- **Shared Type Contracts**: Consider extracting inline response interfaces (such as `DashboardSummary` in `index.vue`) into a shared types package or API client module to keep frontend page types aligned with backend DTOs.
