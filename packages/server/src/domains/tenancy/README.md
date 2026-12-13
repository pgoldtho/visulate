# Tenancy Domain (`packages/server/src/domains/tenancy`)

## Functional Overview

The `tenancy` domain module implements the server-side business logic and data contracts for managing property lease lifecycles within the Visulate Property Management backend (`packages/server`). It coordinates lease agreement creation, unit occupancy state transitions (such as marking a unit as `OCCUPIED` upon lease activation), tenant-to-agreement associations, active lease summary queries, and agreement-level actions/events.

Operating directly against the relational database through the shared `IDatabasePool` abstraction (`../../db`), this module enforces business-unit scoping, input validation, and transactional integrity using standardized domain errors (`ValidationError`, `NotFoundError`, `ConflictError`, `DomainError` from `../../errors`). It represents the TypeScript/Node.js modernization of legacy Oracle PL/SQL tenancy packages (`rnt_tenancy_agreement_pkg.sql`, `rnt_agreement_actions_pkg.sql`) and PHP data-access classes (`rnt_agreement.class.php`, `rnt_tenants.class.php`).

## Files & Component Responsibilities

| File | Role | Responsibilities |
| :--- | :--- | :--- |
| `tenancy.service.ts` | Domain Service | Exports `TenancyService`, which encapsulates transactional SQL operations for tenancy agreements and agreement actions. Validates lease inputs (e.g., `businessId`, `unitId`, `tenantId`, date range ordering, non-negative rent), verifies unit ownership under a business unit via properties, manages lease lifecycle records and unit occupancy transitions (e.g., `createAgreement`), queries active lease summaries, and records agreement actions. |
| `tenancy.types.ts` | Type Definitions | Defines TypeScript domain interfaces and DTOs for tenancy operations, including `TenancyAgreement` (with rent periods `'WEEK' \| 'MONTH' \| 'YEAR'`, discount/fee types, ad-publish flags, and status `'DRAFT' \| 'ACTIVE' \| 'EXPIRED' \| 'TERMINATED'`), `CreateTenancyAgreementInput`, `TenancyAgreementSummary`, `AgreementAction`, and `CreateAgreementActionInput`. |

## Database Dependencies & Interactions

All database interactions in this directory are concentrated in `tenancy.service.ts`. `tenancy.types.ts` has no direct database dependencies.

### Indexed Database Objects

| Object Name | Schema / Owner | Type | Role in Tenancy Domain |
| :--- | :--- | :--- | :--- |
| `RNT_TENANCY_AGREEMENT` | `PUBLIC` | `TABLE` | Primary entity table storing lease agreement terms, dates (`startDate`, `endDate`, `dateAvailable`), rent/deposit amounts, discounts, and lifecycle status (`DRAFT`, `ACTIVE`, `EXPIRED`, `TERMINATED`). |
| `RNT_AGREEMENT_ACTIONS` | `PUBLIC` | `TABLE` | Tracks lifecycle events and actions associated with a tenancy agreement (mapped to `AgreementAction` / `CreateAgreementActionInput`). |
| `RNT_PROPERTY_UNITS` | `PUBLIC` | `TABLE` | Referenced to validate unit existence and update unit occupancy status (e.g., transitioning to `OCCUPIED` when an active agreement is created). |
| `RNT_PROPERTIES` | `PUBLIC` | `TABLE` | Joined with `RNT_PROPERTY_UNITS` to enforce business-unit ownership boundaries (`businessId`) and resolve property metadata for lease summaries. |
| `RNT_TENANT` | `PUBLIC` | `TABLE` | Referenced to validate and associate tenants with tenancy agreements. |
| `V_ACTIVE_TENANCY_AGREEMENTS` | `PUBLIC` | `VIEW` | Read-optimized database view (defined in `packages/database/migrations/002_views.sql`) used to retrieve active lease agreement summaries (e.g., `TenancyAgreementSummary` combining agreement, property, unit, and tenant details). |

### Cross-Domain Coupling

Because tenancy sits at the center of property operations, its underlying tables are shared across several peer server domains:
- **Properties (`packages/server/src/domains/properties/property.service.ts`)**: Shares `RNT_PROPERTIES` and `RNT_PROPERTY_UNITS`.
- **Billing (`packages/server/src/domains/billing/billing.service.ts`)**: Shares `RNT_PROPERTIES`, `RNT_PROPERTY_UNITS`, `RNT_TENANCY_AGREEMENT`, and `RNT_TENANT`.
- **Payments (`packages/server/src/domains/payments/payment.service.ts`)**: Shares `RNT_PROPERTY_UNITS`, `RNT_TENANCY_AGREEMENT`, and `RNT_TENANT`.
- **Contacts (`packages/server/src/domains/contacts/contact.service.ts`)**: Shares `RNT_PROPERTIES` and `RNT_TENANT`.
- **Payables (`packages/server/src/domains/payables/payable.service.ts`)**: Shares `RNT_PROPERTIES`.

## Submodules / Subdirectories

This directory contains no subdirectories.

## Maintenance & Modernization Notes

- **Transactional Consistency**: Operations such as `createAgreement` wrap multi-table validations and writes (e.g., checking unit/property ownership, inserting into `RNT_TENANCY_AGREEMENT`, and updating `RNT_PROPERTY_UNITS` status) inside `this.pool.transaction(...)`. Any refactoring or extension of lease state transitions (such as termination, expiration, or renewal) should preserve transactional boundaries to prevent orphaned active leases or stale unit vacancy statuses.
- **View Synchronization**: `tenancy.service.ts` reads from `V_ACTIVE_TENANCY_AGREEMENTS` (`packages/database/migrations/002_views.sql`). Changes to column aliases, joins, or active-status filtering in `002_views.sql` or `001_initial_schema.sql` must be kept in sync with `TenancyAgreementSummary` in `tenancy.types.ts` and the corresponding row mappers in `tenancy.service.ts`.
- **Identifier & Numeric Handling**: Input DTOs accept `bigint | string | number` for foreign keys (`businessId`, `unitId`, `tenantId`) while domain output models normalize IDs to `string`. Maintain consistent coercion and parameterized queries when modifying SQL statements to avoid precision loss or SQL injection risks.
- **Legacy Parity Reference**: When auditing edge-case rules (such as overlapping lease conflicts, notice actions, or legacy `'Y'`/`'N'` flags like `adPublishYn`), cross-check legacy PL/SQL logic in `code/database/plsql/rnt_tenancy_agreement_pkg.sql` and `code/database/plsql/rnt_agreement_actions_pkg.sql`, as well as test fixtures in `packages/server/tests/test_helper.ts`.
