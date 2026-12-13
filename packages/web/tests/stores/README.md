# Web Store Unit Tests (`packages/web/tests/stores`)

## Functional Overview
This directory contains Vitest unit test suites for the frontend Pinia state management stores located in `packages/web/stores`. These tests validate client-side reactive state initialization, computed getters, business-unit scoping, search/filtering behavior, and mocked API interactions in complete isolation from the backend server and database.

Each test suite resets the active Pinia instance (`setActivePinia(createPinia())`) in `beforeEach` hooks to guarantee deterministic, isolated test execution.

## Files & Component Responsibilities

| File | Target Store | Responsibilities |
| :--- | :--- | :--- |
| `navigation.spec.ts` | `@/stores/navigation` (`useNavigationStore`) | Verifies navigation state initialization (default `'MANAGER'` role, empty tabs/subtabs/contextual menus), nested tab hierarchy filtering (`rootTabs` and `activeSubtabs` based on `parentTab` and `displaySeq`), and mocked `$fetch` API integration. |
| `properties.spec.ts` | `@/stores/properties` (`usePropertiesStore`) | Verifies properties and business-unit store initialization, setting and switching the active business unit (`setBusinessUnit`, `selectedBusinessUnit`), and filtering property records by `businessUnitId` and search query. |

## Database Dependencies & Interactions

### Direct Database Dependencies
None. Both `navigation.spec.ts` and `properties.spec.ts` are pure frontend unit tests with **no direct database queries or connections**. Network calls (such as Nuxt's `$fetch`) are mocked via Vitest (`vi.fn()`).

### Indirect Domain Context
While these tests operate on in-memory mock fixtures, the data structures they validate reflect the API payloads served by the backend services and backed by the following database objects:
- **Navigation Store (`navigation.spec.ts`)**: Indirectly models navigation metadata served by `packages/server/src/domains/navigation/navigation.service.ts` from `RNT_MENU_TABS`, `RNT_MENUS`, `RNT_MENU_LINKS`, `RNT_MENU_PAGES`, `RNT_MENU_ROLES`, and `RNT_USER_ROLES`.
- **Properties Store (`properties.spec.ts`)**: Indirectly models portfolio and business-unit summaries served from `RNT_PROPERTIES`, `RNT_PROPERTY_UNITS`, `RNT_BUSINESS_UNITS`, and views such as `V_PROPERTIES_SUMMARY` and `V_BUSINESS_UNITS_HIERARCHY`.

## Submodules / Subdirectories
This directory contains no subdirectories.

## Maintenance & Modernization Notes
- **API Contract Alignment**: Because `$fetch` is stubbed and store state is populated with inline mock objects (`tabName`, `parentTab`, `propertyId`, `businessUnitId`, `occupancyRate`, etc.), any schema or DTO changes in the backend navigation or property services should be mirrored in these test fixtures to prevent contract drift.
- **Global `$fetch` Mocking**: `navigation.spec.ts` assigns a Vitest spy directly to `(globalThis as any).$fetch` in `beforeEach`. When adding new store tests that invoke `$fetch`, ensure mocks are restored (`vi.restoreAllMocks()`) to avoid cross-test leakage.
- **Expanding Coverage**: As additional Pinia stores are introduced under `packages/web/stores` (e.g., billing, payables, accounting, or tenancy), corresponding `*.spec.ts` files should be added here following the same isolated Pinia setup pattern.
