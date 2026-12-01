---
id: wp-03-backend-domain-services
title: "Work Package 03: Core Property, Tenancy & Contact Backend Services"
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
---

# Work Package 03: Core Property, Tenancy & Contact Backend Services

## 1. Objective & Deliverables Overview
Implement the modern TypeScript/Node.js backend service layer for Properties, Units, Tenants, Leases, and Contacts. This replaces legacy procedural PHP classes (`rnt_properties.class.php`, `rnt_tenants.class.php`, `rnt_agreement.class.php`) with type-safe domain services, input validation, optimistic concurrency control, and RESTful API endpoints.

### Key Target Files Created:
1. `packages/server/package.json`: NPM package declaration, scripts (`build`, `start`, `test`), and dependencies (`express`, `pg`, `cors`).
2. `packages/server/tsconfig.json`: TypeScript compiler options for Node/ES2022.
3. `packages/server/src/config.ts`: Dual-layer environment parser with `#`-in-password support.
4. `packages/server/src/errors.ts`: Standardized error hierarchy (`ValidationError`, `NotFoundError`, `ConflictError`, `DomainError`).
5. `packages/server/src/db.ts`: Connection pool and transactional interface.
6. `packages/server/src/domains/properties/property.types.ts`: Property and Unit domain interfaces.
7. `packages/server/src/domains/properties/property.service.ts`: Property and Unit lifecycle, occupancy calculations, and PostGIS spatial queries.
8. `packages/server/src/domains/tenancy/tenancy.types.ts`: Lease agreement and action interfaces.
9. `packages/server/src/domains/tenancy/tenancy.service.ts`: Tenant onboarding, lease creation, renewal workflows, and agreement action logging.
10. `packages/server/src/domains/contacts/contact.types.ts`: Contact and tenant profile interfaces.
11. `packages/server/src/domains/contacts/contact.service.ts`: People directory and business unit associations.
12. `packages/server/src/api/routes/property.router.ts`: Express REST endpoints for properties and units.
13. `packages/server/src/api/routes/tenancy.router.ts`: REST endpoints for tenants, leases, and action history.
14. `packages/server/src/api/routes/contact.router.ts`: REST endpoints for contact directory.
15. `packages/server/src/app.ts`: Express application bootstrap with CORS, JSON middleware, and centralized error handling.
16. `packages/server/src/index.ts`: Server daemon entrypoint.
17. `packages/server/tests/test_helper.ts`: Hermetic mock database pool with spatial geometry and transaction support.
18. `packages/server/tests/property.service.test.ts`: Property validation, single-unit auto-generation, PostGIS GeoJSON, and optimistic concurrency tests.
19. `packages/server/tests/tenancy.service.test.ts`: Lease creation, unit occupancy transition (`VACANT` $\leftrightarrow$ `OCCUPIED`), and termination action logging tests.
20. `packages/server/tests/contact.service.test.ts`: People directory and tenant onboarding tests.
21. `packages/server/tests/api.test.ts`: Supertest end-to-end HTTP integration tests.
22. `packages/server/tests/run_tests.ts`: Unified automated test runner supporting `--grep` filtering.

---

## 2. Legacy PHP Context & Modern Service Architecture
- **Legacy Files**:
  - `code/php/classes/database/rnt_properties.class.php` (818 LOC)
  - `code/php/classes/database/rnt_tenants.class.php` (450 LOC)
  - `code/php/classes/database/rnt_agreement.class.php` (520 LOC)
- **Key Modern Patterns**:
  - **Optimistic Concurrency**: Check `updated_at` timestamps on write operations to prevent lost updates, throwing `409 Conflict` if modified concurrently.
  - **Multi-Tenancy & User Context**: Enforce hierarchical `business_id` scoping across all database queries. Users assigned to parent business units automatically inherit access to child units via recursive CTE resolution (`v_business_units_hierarchy`). Shared suppliers and templates configured at parent units are accessible to child units.
  - **PostGIS Geocoding**: Store property coordinates as `ST_SetSRID(ST_MakePoint(lng, lat), 4326)` and provide spatial bounding-box search and GeoJSON representations.
  - **Unit State Machine**: Automatically transition unit status between `VACANT` and `OCCUPIED` upon lease creation and termination.

---

## 3. Interface Contracts & Domain Models

### 3.1 Domain Interfaces
```typescript
export interface CreatePropertyInput {
  businessId: bigint | string | number;
  name?: string;
  address1: string;
  address2?: string;
  city: string;
  state?: string;
  zipcode: string;
  units: number;
  datePurchased?: string;
  purchasePrice?: number;
  landValue?: number;
  depreciationTerm?: number;
  yearBuilt?: number;
  buildingSize?: number;
  lotSize?: number;
  description?: string;
  propId?: bigint | string | number;
  latitude?: number;
  longitude?: number;
}

export interface CreateTenancyAgreementInput {
  businessId: bigint | string | number;
  unitId: bigint | string | number;
  tenantId: bigint | string | number;
  startDate: string;
  endDate: string;
  monthlyRent: number;
  deposit: number;
  notes?: string;
  lastMonth?: number;
  agreementDate?: string;
}

export interface TenancyAgreementSummary {
  agreementId: string;
  unitId: string;
  propertyName: string;
  unitName: string;
  tenantName: string;
  startDate: string;
  endDate: string;
  monthlyRent: number;
  status: 'ACTIVE' | 'TERMINATED' | 'EXPIRED';
}
```

### 3.2 REST API Specifications
- `GET /api/v1/properties`: Query properties by business ID with pagination and optional coordinate bounding box.
- `POST /api/v1/properties`: Create a new property; generates default unit records if `units == 1`.
- `GET /api/v1/properties/:id/units`: List all units for a given property with occupancy status.
- `POST /api/v1/tenancy/agreements`: Create an active lease agreement and transition unit status to `OCCUPIED`.
- `POST /api/v1/tenancy/agreements/:id/terminate`: Terminate a lease, record move-out date, and transition unit to `VACANT`.

---

## 4. Acceptance Criteria & Automated Verification Commands
1. [x] Property and Unit creation workflows enforce validation rules (`units >= 1`, valid ZIP code).
2. [x] Creating an active agreement transitions the unit status from `VACANT` to `OCCUPIED`.
3. [x] PostGIS coordinates query correctly and return GeoJSON representations.
4. [x] Optimistic locking throws a `409 Conflict` if `updated_at` has changed.
5. [x] Automated test suite execution:
   ```bash
   npm --prefix packages/server install
   npm --prefix packages/server test -- --grep "Property|Tenancy"
   ```
