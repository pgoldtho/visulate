# Properties Domain (`packages/server/src/domains/properties`)

## Functional Overview

The **Properties** domain module manages core real estate assets and their associated rental units within the modernized Visulate Property Management server (`packages/server`). It encapsulates domain types, input validation, and database persistence logic for creating, querying, filtering, and updating properties and property units.

Properties are scoped to business units (`businessId`), track physical, financial, and geospatial attributes (such as address, unit count, acquisition/sale figures, depreciation terms, lifecycle status, and GeoJSON `Point` coordinates), and surface occupancy and rent roll metrics (e.g., `unitCount`, `occupiedUnits`, `monthlyGrossRent`, `occupancyRate`).

## Files & Component Responsibilities

| File | Role / Responsibilities |
| :--- | :--- |
| `property.service.ts` | Implements `PropertyService`, which accepts an `IDatabasePool` instance and provides business logic, input validation (e.g., required business unit and address fields, US 5-digit or ZIP+4 postal code validation, minimum unit count `>= 1`, and geographic coordinate bounds), error handling (`ValidationError`, `NotFoundError`, `ConflictError`), and persistence operations against property and unit tables. |
| `property.types.ts` | Defines TypeScript domain models and DTOs for the properties domain, including `GeoPoint`, `Property`, `PropertyUnit`, `PropertyFilter`, `CreatePropertyInput`, `UpdatePropertyInput`, `CreateUnitInput`, and `UpdateUnitInput`. |

## Database Dependencies & Interactions

This module interacts directly with two core relational tables via `IDatabasePool` in `property.service.ts`:

| Database Object | Schema / Owner | Type | Usage & Cross-Domain Context |
| :--- | :--- | :--- | :--- |
| `RNT_PROPERTIES` | `PUBLIC` | `TABLE` | Primary table for storing property records, financial metadata, lifecycle statuses (`CANDIDATE`, `ACTIVE`, `SOLD`, `REJECTED`), and geospatial coordinates. Also referenced by `billing`, `contacts`, `payables`, and `tenancy` services, as well as the `V_PROPERTIES_SUMMARY` database view and legacy PL/SQL/PHP modules (`rnt_properties_pkg.sql`, `rnt_properties.class.php`). |
| `RNT_PROPERTY_UNITS` | `PUBLIC` | `TABLE` | Stores individual rentable units associated with a parent property. Also referenced by `billing`, `payments`, and `tenancy` services, `002_views.sql`, and legacy PL/SQL/PHP modules (`rnt_property_units_pkg.sql`, `rnt_properties_pkg.sql`, `rnt_properties.class.php`). |

*Note: `property.types.ts` contains only TypeScript type definitions and has no direct database dependencies.*

## Submodules / Subdirectories

None. This is a leaf domain directory containing only the service and type definition files.

## Maintenance & Modernization Notes

- **Cross-Domain Schema Coupling:** Both `RNT_PROPERTIES` and `RNT_PROPERTY_UNITS` are central tables shared across multiple server domains (`billing`, `contacts`, `payables`, `payments`, `tenancy`), database views (`packages/database/migrations/002_views.sql`), and legacy Oracle PL/SQL and PHP codebases. Any schema changes or column renames must be coordinated across migrations and all consuming domains.
- **Legacy Parity:** Business rules previously implemented in `code/database/plsql/rnt_properties_pkg.sql`, `code/database/plsql/rnt_property_units_pkg.sql`, and `code/php/classes/database/rnt_properties.class.php` are being consolidated into `PropertyService`. When updating validation or lifecycle transitions (such as `noteYn` `'Y' | 'N'` flags or property `status` states), ensure compatibility with existing data migrated via `packages/database/migrations/001_initial_schema.sql`.
- **Geospatial & Numeric Handling:** Coordinates are represented as GeoJSON `GeoPoint` (`[longitude, latitude]`) in `property.types.ts`, and identifiers such as `businessId` accept `bigint | string | number` on input to handle database integer serialization safely. Preserve coordinate validation bounds and ID coercion when refactoring queries or adding new endpoints.
- **Computed Summary Metrics:** Optional aggregate properties on `Property` (`unitCount`, `occupiedUnits`, `monthlyGrossRent`, `occupancyRate`) should be kept consistent with summary views such as `V_PROPERTIES_SUMMARY` and tenancy occupancy definitions in `packages/server/src/domains/tenancy`.
