---
id: wp-03-backend-domain-services
title: "Work Package 03: Core Property, Tenancy, Contact & Navigation Backend Services"
status: review
phase: implementation
slug: property-management
target_repo: visulate
branch: feat/wp-03-backend-domain-services
design_doc: docs/projects/property-management/02-designs/02-application-services-tdd.md
dependencies:
  - wp-01-schema
scope:
  - backend
  - domain-services
  - api
  - typescript
  - navigation
  - business-units
---

# Work Package 03: Core Property, Tenancy, Contact & Navigation Backend Services

## 1. Objective & Deliverables Overview
Implement the modern TypeScript/Node.js backend service layer for Properties, Units, Tenancy, Contacts, Business Unit Hierarchy, and Role-Based Dynamic Navigation. This deconstructs and replaces legacy procedural PHP classes (`rnt_properties.class.php`, `rnt_tenants.class.php`, `rnt_agreement.class.php`, `rnt_business_units.class.php`, `rnt_menus.class.php`, `Menu.class.php`, `Menu3.class.php`) and Oracle packages (`RNT_PROPERTIES_PKG`, `RNT_TENANCY_AGREEMENT_PKG`, `RNT_BUSINESS_UNITS_PKG`, `RNT_MENUS_PKG`, `RNT_MENU_TABS_PKG`) with type-safe domain services, input validation, optimistic concurrency control, and RESTful API endpoints.

Following the WP-01 schema and WP-02 data migration rework, this work package incorporates:
1. **Dynamic Role-Based Navigation Service (`NavigationService`)**: Backed by the 5 migrated menu tables (`rnt_menu_tabs`, `rnt_menu_roles`, `rnt_menus`, `rnt_menu_pages`, `rnt_menu_links`), providing hierarchical L1 tabs, nested L2 subtabs, L3 side menus, content pages, external hyperlinks, and role-based persona navigation trees.
2. **Business Unit Multi-Tenant Hierarchy**: Restoring portfolio inheritance through `rnt_business_units.parent_business_id`, recursive tree resolution (`v_business_units_hierarchy`), circular hierarchy prevention, parent-scoped name uniqueness (`RNT_BUSINESS_UNITS_PKG.check_unique`), safe deletion guards (`delete_row`), and portfolio-grouped property selection (`Menu3.class.php` parity).
3. **Normalized Contact Integration**: Respecting Migration 006 cleanup which dropped flat contact/address columns from `rnt_business_units` in favor of normalized `rnt_people`, `rnt_people_bu`, and `rnt_bu_suppliers`.

### Key Target Files Created / Maintained:
1. `packages/server/package.json`: NPM package declaration, scripts (`build`, `start`, `test`), and dependencies (`express`, `pg`, `cors`).
2. `packages/server/tsconfig.json`: TypeScript compiler options for Node/ES2022.
3. `packages/server/src/config.ts`: Dual-layer environment parser with `#`-in-password support.
4. `packages/server/src/errors.ts`: Standardized error hierarchy (`ValidationError`, `NotFoundError`, `ConflictError`, `DomainError`).
5. `packages/server/src/db.ts`: Connection pool and transactional interface.
6. `packages/server/src/domains/properties/property.types.ts`: Property, Unit, and PostGIS spatial interfaces.
7. `packages/server/src/domains/properties/property.service.ts`: Property and Unit lifecycle, occupancy calculations, and PostGIS spatial queries.
8. `packages/server/src/domains/tenancy/tenancy.types.ts`: Lease agreement and action interfaces.
9. `packages/server/src/domains/tenancy/tenancy.service.ts`: Tenant onboarding, lease creation, renewal workflows, and agreement action logging.
10. `packages/server/src/domains/contacts/contact.types.ts`: Person, TenantProfile, BusinessUnit, BusinessUnitHierarchyNode, and BusinessUnitPropertySummary interfaces.
11. `packages/server/src/domains/contacts/contact.service.ts`: People directory, tenant management, portfolio hierarchy resolution, business unit CRUD, deletion guards, and Menu3 property selector.
12. `packages/server/src/domains/navigation/navigation.types.ts`: UserRole, MenuTab, MenuSection, MenuPage, MenuLink, RoleNavigationTree, and mutation input contracts.
13. `packages/server/src/domains/navigation/navigation.service.ts`: Role-filtered tab assembly, L3 contextual menu resolution, page content retrieval, and administrative CRUD for tabs, menus, pages, and links.
14. `packages/server/src/api/routes/property.router.ts`: Express REST endpoints for properties and units.
15. `packages/server/src/api/routes/tenancy.router.ts`: REST endpoints for tenants, leases, and action history.
16. `packages/server/src/api/routes/contact.router.ts`: REST endpoints for contact directory and business units.
17. `packages/server/src/api/routes/navigation.router.ts`: REST endpoints for roles, tabs, trees, menus, pages, and links.
18. `packages/server/src/app.ts`: Express application bootstrap with CORS, JSON middleware, business unit top-level routing, and centralized error handling.
19. `packages/server/src/index.ts`: Server daemon entrypoint.
20. `packages/server/tests/test_helper.ts`: Hermetic mock database pool with spatial geometry, transactions, recursive hierarchy CTE emulation, deletion guards, and navigation stores.
21. `packages/server/tests/property.service.test.ts`: Property validation, single-unit auto-generation, PostGIS GeoJSON, and optimistic concurrency tests.
22. `packages/server/tests/tenancy.service.test.ts`: Lease creation, unit occupancy transition (`VACANT` $\leftrightarrow$ `OCCUPIED`), and termination action logging tests.
23. `packages/server/tests/contact.service.test.ts`: People directory, tenant onboarding, business unit hierarchy, circular reference prevention, and deletion guard tests.
24. `packages/server/tests/navigation.service.test.ts`: Dedicated unit test suite for user roles, persona navigation trees, L3 side menus, page content, and menu administrative mutations.
25. `packages/server/tests/api.test.ts`: Supertest end-to-end HTTP integration tests across properties, contacts, business units, and navigation.
26. `packages/server/tests/run_tests.ts`: Unified automated test runner supporting `--grep` filtering.

---

## 2. Legacy PHP Context & Modern Service Architecture

### 2.1 Legacy Source Files Deconstructed
- **Properties & Tenancy**:
  - `code/php/classes/database/rnt_properties.class.php` (818 LOC): Property CRUD, unit listings, occupancy calculations.
  - `code/php/classes/database/rnt_tenants.class.php` (450 LOC): Tenant onboarding, personal profiles.
  - `code/php/classes/database/rnt_agreement.class.php` (520 LOC): Lease agreements, term dates, rent amounts.
- **Business Units & Portfolio Hierarchy**:
  - `code/database/plsql/rnt_business_units_pkg.sql` (285 LOC): `INSERT_ROW`, `UPDATE_ROW`, `DELETE_ROW`, `CHECK_UNIQUE`, `CHECK_ALLOW_FOR_ACCESS`, `IS_PROPERTIES_EXISTS`, `IS_SUBUNITS_EXISTS`, `IS_ASSIGN_USER_EXISTS`.
  - `code/php/classes/database/rnt_business_units.class.php` (347 LOC): `getTreeForUser`, `getTreeForAdmin`, `getListForLOV`, `getBusinessUnit`, `getBusinessUnitsLevel2`.
  - `code/php/classes/Menu3.class.php` (86 LOC): 2-level selector grouping properties by business unit.
- **Dynamic Menus & Role-Based Navigation**:
  - `code/database/plsql/rnt_menus_pkg.sql` & `rnt_menu_tabs_pkg.sql` (650 LOC): Tab and menu hierarchy storage.
  - `code/php/classes/database/rnt_menus.class.php` (720 LOC): Hierarchical tab query, role access checks (`rnt_menu_roles`), contextual side menus (`rnt_menus`), page content (`rnt_menu_pages`), external links (`rnt_menu_links`).
  - `code/php/classes/Menu.class.php` (120 LOC): Procedural tab state assembly and active tab tracking.
  - `code/php/pages/admin_menus.php` (140 LOC): Administrative menu editor.

### 2.2 Key Architectural Patterns Implemented

#### 1. Multi-Tenant Portfolio Hierarchy (`v_business_units_hierarchy`)
- The target database model restores `parent_business_id` with a self-referencing foreign key constraint:
  ```sql
  ALTER TABLE rnt_business_units
      ADD COLUMN parent_business_id BIGINT REFERENCES rnt_business_units(business_id) ON DELETE SET NULL;
  ```
- `ContactService.getBusinessUnitsHierarchy()` queries `v_business_units_hierarchy` to assemble the full recursive tree with cycle protection (`NOT (child.business_id = ANY(parent.hierarchy_path))`).
- `ContactService.getAccessibleBusinessUnitIds(assignedBusinessId)` cascades privileges from a parent holding entity down to child operating LLCs via recursive CTE.
- `ContactService.createBusinessUnit()` and `updateBusinessUnit()` enforce:
  - Parent-scope uniqueness: `business_name` must be unique among siblings sharing the same `parent_business_id` (matching `RNT_BUSINESS_UNITS_PKG.check_unique`).
  - Circular hierarchy prevention: a business unit cannot be set as its own parent, nor can any descendant in its subtree be assigned as its parent.
- `ContactService.deleteBusinessUnit()` enforces strict safety guards (matching `RNT_BUSINESS_UNITS_PKG.delete_row`):
  - Rejects deletion with `409 Conflict` if properties (`rnt_properties`) exist.
  - Rejects deletion with `409 Conflict` if child business units (`rnt_business_units`) exist.
  - Rejects deletion with `409 Conflict` if assigned users (`rnt_user_assignments`) exist.
  - Rejects deletion with `409 Conflict` if ledger transactions (`rnt_ledger_entries`) exist.

#### 2. Menu3 Property Selector Parity
- Replicates legacy `Menu3.class.php` via `ContactService.getPropertiesForBusinessUnit(businessId, includeSubunits = true)`.
- Returns portfolio-grouped properties (`BusinessUnitPropertySummary[]`) enabling the client-side UI to render a 2-level dropdown/picker:
  ```json
  [
    {
      "businessId": "1",
      "businessName": "Brevard Property Management LLC",
      "parentBusinessId": null,
      "properties": [
        { "id": "1001", "name": "Grand Palms", "address": "777 Palm Way" }
      ]
    }
  ]
  ```

#### 3. Role-Based Dynamic Navigation Engine (`NavigationService`)
- Replaces procedural PHP HTML menu generation with modern REST APIs:
  - `GET /api/v1/navigation/roles`: Canonical user roles (`ADMIN`, `MANAGER`, `OWNER`, `MANAGER_OWNER`, `BUSINESS_OWNER`, `BOOKKEEPING`, `BUYER`).
  - `GET /api/v1/navigation/tabs?role=...`: Returns permitted Level 1 tabs and automatically nests child Level 2 subtabs based on `rnt_menu_roles`.
  - `GET /api/v1/navigation/tree?role=...`: Hydrates complete persona-specific client route state upon role switch.
  - `GET /api/v1/navigation/menus/:tabName`: Returns Level 3 contextual side navigation sections, pages, and external hyperlinks.
  - `GET /api/v1/navigation/pages/:tabName/:menuName/:pageName`: Fetches page content and metadata.
  - Administrative endpoints (`POST/DELETE /tabs`, `POST/DELETE /menus`, `POST/DELETE /pages`, `POST/DELETE /links`) for menu structure management.

#### 4. Optimistic Concurrency Control
- All mutable resources (`Property`, `BusinessUnit`) verify `updated_at` timestamps using the HTTP `If-Match` header or explicit body payloads, throwing `409 Conflict` on race conditions to prevent silent overwrites.

#### 5. PostGIS Geocoding & Spatial Search
- Property locations are stored as `geometry(Point, 4326)` via `ST_SetSRID(ST_MakePoint(lng, lat), 4326)`.
- `listProperties` supports spatial bounding-box filtering (`ST_MakeEnvelope`) and returns GeoJSON point representations.

#### 6. Unit State Machine
- Creating an active lease agreement (`POST /api/v1/tenancy/agreements`) transitions the associated unit from `VACANT` to `OCCUPIED`.
- Terminating a lease (`POST /api/v1/tenancy/agreements/:id/terminate`) records move-out details and transitions the unit back to `VACANT`.

---

## 3. Interface Contracts & Domain Models

### 3.1 Domain Interfaces

```typescript
// Business Units & Hierarchy
export interface BusinessUnit {
  businessId: string;
  parentBusinessId?: string | null;
  businessName: string;
  activeYn: 'Y' | 'N';
  propertyCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateBusinessUnitInput {
  businessName: string;
  parentBusinessId?: bigint | string | number | null;
  activeYn?: 'Y' | 'N';
}

export interface UpdateBusinessUnitInput {
  businessName?: string;
  parentBusinessId?: bigint | string | number | null;
  activeYn?: 'Y' | 'N';
}

export interface BusinessUnitHierarchyNode {
  businessId: string;
  parentBusinessId: string | null;
  businessName: string;
  levelBusiness: number;
  hierarchyPath: string[];
  rootPortfolioId: string;
  rootPortfolioName: string;
  activeYn: 'Y' | 'N';
  children?: BusinessUnitHierarchyNode[];
}

export interface BusinessUnitPropertySummary {
  businessId: string;
  businessName: string;
  parentBusinessId: string | null;
  properties: Array<{
    id: string;
    address: string;
    name?: string;
  }>;
}

// Navigation & Menus
export interface UserRole {
  roleId: number;
  roleName: string;
  description?: string | null;
}

export interface MenuTab {
  tabName: string;
  tabTitle: string;
  parentTab: string | null;
  displaySeq: number;
  tabHref: string | null;
  roles?: string[];
  subtabs?: MenuTab[];
  createdAt?: string;
  updatedAt?: string;
}

export interface MenuSection {
  tabName: string;
  menuName: string;
  parentTab: string | null;
  menuTitle: string;
  displaySeq: number;
  pages: MenuPageSummary[];
  links: MenuLink[];
  createdAt?: string;
  updatedAt?: string;
}

export interface RoleNavigationTree {
  role: string;
  roleDescription?: string | null;
  tabs: MenuTab[];
}
```

### 3.2 REST API Specifications

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| **Properties** | | |
| `GET` | `/api/v1/properties` | Lists properties scoped to `businessId` (or all) with PostGIS bounding box and pagination. |
| `POST` | `/api/v1/properties` | Creates a property; auto-generates unit record when `units == 1`. |
| `GET` | `/api/v1/properties/:id` | Retrieves property details with occupancy rates and GeoJSON coordinates. |
| `PUT` | `/api/v1/properties/:id` | Updates property with optimistic concurrency check (`If-Match`). |
| `GET` | `/api/v1/properties/:id/units` | Lists units for a property with status (`VACANT`, `OCCUPIED`). |
| **Tenancy** | | |
| `POST` | `/api/v1/tenancy/agreements` | Onboards lease agreement and transitions unit to `OCCUPIED`. |
| `POST` | `/api/v1/tenancy/agreements/:id/terminate` | Terminated lease agreement and transitions unit to `VACANT`. |
| `GET` | `/api/v1/tenancy/agreements` | Lists tenancy agreements scoped by business unit and status. |
| **Contacts & People** | | |
| `GET` | `/api/v1/contacts/people` | Directory listing with optional name and business unit filters. |
| `POST` | `/api/v1/contacts/people` | Creates a person directory entry. |
| `POST` | `/api/v1/contacts/tenants` | Onboards tenant profile linked to person directory record. |
| **Business Units** | | |
| `GET` | `/api/v1/business-units` | Lists operational business units / portfolios. |
| `POST` | `/api/v1/business-units` | Creates root portfolio or child business unit (validates parent-scope uniqueness). |
| `GET` | `/api/v1/business-units/:id` | Retrieves business unit details by ID. |
| `PUT` | `/api/v1/business-units/:id` | Updates business unit (optimistic concurrency, circular hierarchy check). |
| `DELETE` | `/api/v1/business-units/:id` | Safely deletes business unit (rejects if child units, properties, or transactions exist). |
| `GET` | `/api/v1/business-units/tree` | Returns recursive portfolio hierarchy tree (`v_business_units_hierarchy`). |
| `GET` | `/api/v1/business-units/:id/properties`| Returns properties grouped by business unit across hierarchy (`Menu3` parity). |
| **Navigation & RBAC** | | |
| `GET` | `/api/v1/navigation/roles` | Lists available user roles (`ADMIN`, `MANAGER`, `OWNER`, etc.). |
| `GET` | `/api/v1/navigation/tabs` | Lists L1 top tabs with nested L2 subtabs (optionally filtered by `?role=...`). |
| `GET` | `/api/v1/navigation/tree` | Returns complete role navigation tree for client state hydration. |
| `GET` | `/api/v1/navigation/menus/:tabName`| Lists L3 contextual side menus, pages, and links for a tab. |
| `GET` | `/api/v1/navigation/pages/:t/:m/:p`| Retrieves page content and XML metadata. |
| `POST` | `/api/v1/navigation/tabs` | Creates or updates a navigation tab and role mappings. |
| `DELETE`| `/api/v1/navigation/tabs/:tabName` | Deletes a tab and cascades to associated menu structures. |
| `POST` | `/api/v1/navigation/menus` | Creates or updates a Level 3 menu section. |
| `DELETE`| `/api/v1/navigation/menus/:t/:m` | Deletes a Level 3 menu section. |
| `POST` | `/api/v1/navigation/pages` | Creates or updates a content page within a menu. |
| `DELETE`| `/api/v1/navigation/pages/:t/:m/:p`| Deletes a content page from a menu. |
| `POST` | `/api/v1/navigation/links` | Creates or updates a hypertext link in a menu. |
| `DELETE`| `/api/v1/navigation/links/:t/:m/:l`| Deletes a navigation link from a menu. |

---

## 4. Acceptance Criteria & Automated Verification Commands

1. [x] **Property & Unit Lifecycle**: Property creation enforces validation rules (`units >= 1`, valid ZIP code); single-unit properties auto-create unit records.
2. [x] **Tenancy State Transitions**: Creating an active lease transitions unit status from `VACANT` to `OCCUPIED`; lease termination transitions unit back to `VACANT`.
3. [x] **PostGIS Parity**: Coordinates persist and query correctly, returning standard GeoJSON point objects and supporting bounding-box filtering.
4. [x] **Optimistic Concurrency**: Stale `updated_at` / `If-Match` timestamps trigger HTTP `409 Conflict` across property and business unit updates.
5. [x] **Business Unit Hierarchy Parity**:
   - `parent_business_id` self-referencing foreign key persists and queries root vs. child operating units.
   - Recursive tree endpoint (`/api/v1/business-units/tree`) correctly resolves multi-level portfolio hierarchies.
   - Cascading privilege resolution returns all accessible descendant unit IDs.
   - Enforces name uniqueness within parent portfolio (rejecting duplicates with `400 Validation Error`).
   - Prevents circular hierarchy assignments (setting parent to self or descendant).
   - Enforces deletion safety guards (rejecting deletion with `409 Conflict` if child units, properties, or ledger entries exist).
6. [x] **Menu3 Property Grouping Parity**:
   - `/api/v1/business-units/:id/properties` returns properties grouped by business unit across portfolio subtrees, matching legacy `Menu3.class.php`.
7. [x] **Role-Based Dynamic Navigation Parity**:
   - `/api/v1/navigation/roles` returns canonical roles.
   - `/api/v1/navigation/tabs?role=OWNER` returns persona-specific tabs, hiding Manager-only tabs (`properties`).
   - `/api/v1/navigation/tree` hydrates nested L1/L2 tab hierarchies.
   - `/api/v1/navigation/menus/:tabName` returns contextual L3 side menus, pages, and links.
   - Administrative CRUD endpoints manage tabs, menus, pages, and links.
8. [x] **Automated Test Suite Execution**:
   ```bash
   npm --prefix packages/server install
   npm --prefix packages/server test
   ```
   Or targeted suite execution:
   ```bash
   npm --prefix packages/server test -- --grep "Property|Tenancy|Contact|Navigation"
   ```
