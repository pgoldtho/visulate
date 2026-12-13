# Contacts Domain (`packages/server/src/domains/contacts`)

## Functional Overview

The **Contacts** domain module provides the server-side application service and TypeScript data contracts for managing people, tenant profiles, and organizational business units within the Visulate Property Management platform.

It replaces legacy Oracle PL/SQL and PHP contact management logic (`rnt_people_pkg.sql`, `rnt_tenant_pkg.sql`, `rnt_business_units_pkg.sql`, and `rnt_peoples.class.php`) with a strongly typed, PostgreSQL-backed TypeScript service layer. Key capabilities include:

- **People Directory Management:** Creating, validating, normalizing, and updating individual contact records (names, contact details, addresses, SSN/Tax ID, and notes).
- **Business Unit & Hierarchy Management:** Creating and querying business units, navigating organizational hierarchies via `V_BUSINESS_UNITS_HIERARCHY`, and associating contacts with business units.
- **Tenant Profile Management:** Managing tenant-specific profile records linked to directory contacts and properties.

---

## Files & Component Responsibilities

| File | Size | Responsibilities |
| :--- | :--- | :--- |
| `contact.service.ts` | ~16.0 KB | Implements `ContactService`, accepting an `IDatabasePool` dependency. Executes transactional and parameterized SQL queries (`$1..$N`, `RETURNING`), enforces domain validation (`ValidationError`, `NotFoundError`), normalizes input fields (e.g., trimming strings, uppercasing 2-character state codes), and manages people, tenant profiles, and business unit hierarchies. |
| `contact.types.ts` | ~2.7 KB | Pure TypeScript domain models and DTO definitions with no direct database dependencies. Defines interfaces including `Person`, `CreatePersonInput`, `UpdatePersonInput`, `TenantProfile`, `CreateTenantInput`, `BusinessUnit`, `CreateBusinessUnitInput`, and `BusinessUnitHierarchyNode`. |

---

## Database Dependencies & Interactions

All database interactions in this directory are encapsulated within `contact.service.ts` using the shared `IDatabasePool` abstraction (`../../db`).

| Database Object | Schema / Type | Access & Role in Module | Related Codebase Consumers |
| :--- | :--- | :--- | :--- |
| **`RNT_PEOPLE`** | `PUBLIC` (TABLE) | Core people directory table. Used to insert (`INSERT ... RETURNING`), query, and update personal, address, and tax/identification attributes (`people_id`, `first_name`, `last_name`, `email`, `phone1`, `phone2`, `ssn`, `tax_id`, `address1`, `address2`, `city`, `state`, `zipcode`, `notes`). | `billing.service.ts`, `001_initial_schema.sql`, `002_views.sql`, legacy `rnt_people_pkg.sql` |
| **`RNT_PEOPLE_BU`** | `PUBLIC` (TABLE) | Association (junction) table linking person records in `RNT_PEOPLE` to organizational units in `RNT_BUSINESS_UNITS`. Written transactionally when associating a contact with a business unit. | `001_initial_schema.sql`, `test_etl_pipeline.py`, legacy `rnt_people_pkg.sql` |
| **`RNT_TENANT`** | `PUBLIC` (TABLE) | Stores tenant profile records associated with directory contacts. Used when creating and retrieving `TenantProfile` entities. | `billing.service.ts`, `payment.service.ts`, `tenancy.service.ts`, `001_initial_schema.sql`, `002_views.sql` |
| **`RNT_BUSINESS_UNITS`** | `PUBLIC` (TABLE) | Stores business unit master records used to partition properties, contacts, and financial entities across organizational units. | `001_initial_schema.sql`, `006_business_units_schema_cleanup.sql`, `seed.ts`, legacy `rnt_business_units_pkg.sql` |
| **`RNT_PROPERTIES`** | `PUBLIC` (TABLE) | Referenced for property-level context, validation, or scoping relative to business units and tenant/contact records. | `billing.service.ts`, `payable.service.ts`, `property.service.ts`, `tenancy.service.ts` |
| **`V_BUSINESS_UNITS_HIERARCHY`** | `PUBLIC` (VIEW) | Read-only view exposing the parent-child business unit tree structure, mapped to `BusinessUnitHierarchyNode` objects. | `002_views.sql`, `006_business_units_schema_cleanup.sql`, `test_helper.ts` |

---

## Submodules / Subdirectories

None. This is a leaf domain directory containing only the service implementation and its corresponding type definitions.

---

## Maintenance & Modernization Notes

- **Schema & View Alignment:** `RNT_BUSINESS_UNITS` and `V_BUSINESS_UNITS_HIERARCHY` were modified in `packages/database/migrations/006_business_units_schema_cleanup.sql`. Any future schema changes to business unit hierarchy columns must be verified against the SQL projections in `contact.service.ts` and the `BusinessUnit` / `BusinessUnitHierarchyNode` interfaces in `contact.types.ts`.
- **Cross-Domain Impact:** `RNT_PEOPLE`, `RNT_TENANT`, and `RNT_PROPERTIES` are heavily shared with the `billing`, `payments`, `tenancy`, `payables`, and `properties` services. Avoid breaking table assumptions or cascading deletes without checking dependent domains.
- **PII / Sensitive Data Handling:** `RNT_PEOPLE` stores sensitive attributes (`ssn`, `tax_id`). When extending query projections, API serialization, or logging in `contact.service.ts`, ensure sensitive fields are masked or excluded where not explicitly required.
- **Transaction & Type Safety:** Multi-table writes (such as inserting into `RNT_PEOPLE` and `RNT_PEOPLE_BU`) rely on `this.pool.transaction(...)`. Preserve transactional boundaries when refactoring, and note that IDs may cross the boundary as `bigint | string | number` due to PostgreSQL driver serialization of 64-bit integers.
- **Testing:** Integration and schema assumptions for these tables and views are exercised via `packages/server/tests/test_helper.ts` and `packages/database/tests/schema_validation.test.ts`.
