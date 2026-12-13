# Web Pinia Stores (`packages/web/stores`)

## Functional Overview

The `packages/web/stores` directory contains the client-side [Pinia](https://pinia.vuejs.org/) state management modules for the Visulate Nuxt/Vue web frontend (`packages/web`). These stores centralize reactive application state, TypeScript domain interfaces, getters, and asynchronous API interactions across pages and layout components—specifically covering:

- **AI Transaction Copilot workflow state** (modal visibility, prompt input, parsed transaction previews, submission status, and recent history).
- **Role-based navigation hierarchy** (active user roles, multi-level L1/L2 menu tabs, menu sections, and legacy-to-modern route mapping).
- **Portfolio & business unit context** (business unit selection, property summaries, loading/error states, and client-side search/filter state).

All stores act purely as frontend presentation/state layers and communicate with backend services via HTTP API calls (e.g., Nuxt's `$fetch`) rather than querying the database directly.

---

## Files & Component Responsibilities

| File | Store / Exports | Responsibilities |
| :--- | :--- | :--- |
| `copilot.ts` | `useCopilotStore`, `ParsedTransaction` | Manages state and actions for the AI Transaction Copilot modal (`isOpen`, `promptText`, `isParsing`, `isPosting`, `parsedResult`, `recentHistory`, `feedbackMessage`). Provides modal lifecycle actions (`openModal`, `closeModal`) and invokes the backend parsing endpoint (`/api/ai/transaction-copilot/parse`) via `$fetch` to convert natural-language payment prompts into structured `ParsedTransaction` objects. |
| `navigation.ts` | `useNavigationStore`, `UserRole`, `MenuTab`, `MenuPageSummary`, `MenuSection` | Manages role-based application navigation state, including `activeRole` (defaulting to `'MANAGER'`), `availableRoles`, hierarchical `tabs` (with nested `subtabs`), and active top/second-level tab tracking (`activeL1TabName`, `activeL2TabName`). Integrates with `@/utils/route-mapper` (`resolveModernRoute`) to bridge legacy database-driven menu definitions to modern web routes. |
| `properties.ts` | `usePropertiesStore`, `PropertySummary`, `BusinessUnit` | Manages portfolio-level selection and listing state, including `businessUnits`, `properties`, `selectedBusinessUnitId`, `selectedPropertyId`, `searchQuery`, loading flags (`isLoading`, `isLoadingBusinessUnits`), and `error`. Exposes derived getters (such as `selectedBusinessUnit`) so pages and layouts share consistent business unit and property context. |

---

## Database Dependencies & Interactions

### Direct Database Dependencies
**None.** Per the codebase dependency index, none of the files in `packages/web/stores` access the database directly:

- `packages/web/stores/copilot.ts`: No direct database dependencies.
- `packages/web/stores/navigation.ts`: No direct database dependencies.
- `packages/web/stores/properties.ts`: No direct database dependencies.

### Indirect Database Interactions (via Backend API Services)
Although these stores are decoupled from SQL, the data models and endpoints they consume map to backend services in `packages/server` and underlying PostgreSQL/Oracle-migrated tables and views:

| Store | Upstream Backend Service(s) | Related Database Objects (Indirect) |
| :--- | :--- | :--- |
| `copilot.ts` | `packages/server/src/ai/transaction_copilot.service.ts` (and payment posting services) | `RNT_PAYMENTS`, `RNT_PAYMENT_TYPES`, `RNT_PROPERTIES`, `RNT_PROPERTY_UNITS`, `RNT_TENANT` |
| `navigation.ts` | `packages/server/src/domains/navigation/navigation.service.ts` | `RNT_MENUS`, `RNT_MENU_TABS`, `RNT_MENU_PAGES`, `RNT_MENU_LINKS`, `RNT_MENU_ROLES`, `RNT_USER_ROLES` |
| `properties.ts` | `packages/server/src/domains/properties/property.service.ts` | `RNT_PROPERTIES`, `RNT_PROPERTY_UNITS`, `RNT_BUSINESS_UNITS`, `V_PROPERTIES_SUMMARY`, `V_BUSINESS_UNITS_HIERARCHY` |

---

## Submodules / Subdirectories

This directory contains no subdirectories.

---

## Maintenance & Modernization Notes

- **Contract Synchronization**: TypeScript interfaces defined in these stores (`ParsedTransaction`, `UserRole`, `MenuTab`, `MenuSection`, `PropertySummary`, `BusinessUnit`) mirror backend API response payloads. When modifying database views/tables (such as `RNT_MENU_TABS`, `RNT_BUSINESS_UNITS`, or `V_PROPERTIES_SUMMARY`) or server DTOs, verify these interfaces remain aligned or consider extracting shared DTO types into a workspace-shared package.
- **Legacy Menu & Route Mapping**: `navigation.ts` relies on `resolveModernRoute` (`@/utils/route-mapper`) to map legacy `RNT_MENU_*` metadata to modern frontend routes. As legacy PHP/Oracle menu definitions are retired or cleaned up (e.g., via migrations like `007_navigation_cleanup.sql`), keep the navigation store's default tab names (`PROPERTY`, `PROPERTIES`) and route-mapping logic in sync with seeded menu data.
- **Role & Authentication Hardening**: `navigation.ts` initializes `activeRole` to `'MANAGER'` in client state. Ensure role switching remains strictly validated server-side against `RNT_USER_ROLES` and `RNT_MENU_ROLES` rather than relying solely on frontend store state for authorization.
- **API Error Handling & SSR Safety**: Because Pinia stores in Nuxt may execute across client/server boundaries, ensure `$fetch` calls handle network/validation errors consistently via store error/feedback state and avoid persisting sensitive or user-specific state across SSR requests.
