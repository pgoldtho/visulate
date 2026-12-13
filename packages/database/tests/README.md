# Database Tests (`packages/database/tests`)

## Functional Overview

The `packages/database/tests` directory contains automated validation tests for the Property Management database package (`packages/database`). Rather than executing live queries against a database instance, the test suite statically inspects the SQL migration scripts (`packages/database/migrations`) and seed assets (`packages/database/seeds`) to verify that required schema files exist and conform to expected structural conventions defined for the schema and accounting work packages (`wp-01-schema` and `wp-04`).

## Files & Component Responsibilities

| File | Size | Responsibility |
| --- | --- | --- |
| `schema_validation.test.ts` | 13,386 bytes | Standalone TypeScript test runner (`runSchemaValidationTests`) using Node's `fs` and `path` modules and a lightweight built-in `assert` helper (`passCount` / `failCount`). Verifies the presence and SQL contents of migrations `001_initial_schema.sql` through `007_navigation_cleanup.sql` as well as seed directory artifacts, validating schema structure and cleanup changes including those affecting business units and navigation menus. |

## Database Dependencies & Interactions

This test suite does not open a direct database connection; instead, it performs static content validation against migration SQL definitions that manage the following indexed database objects:

| Database Object | Owner | Type | Role & Related Migrations |
| --- | --- | --- | --- |
| `RNT_BUSINESS_UNITS` | `PUBLIC` | `TABLE` | Core organizational/business unit entity defined in `001_initial_schema.sql`, referenced in `002_views.sql`, and refined in `006_business_units_schema_cleanup.sql`. Validated statically by `schema_validation.test.ts`. |
| `RNT_MENU_TABS` | `PUBLIC` | `TABLE` | Application navigation tab metadata table defined in `001_initial_schema.sql`, populated via `packages/database/src/seed.ts`, and refined in `007_navigation_cleanup.sql`. Validated statically by `schema_validation.test.ts`. |

Additionally, `schema_validation.test.ts` loads and verifies the presence of the full ordered migration sequence in `packages/database/migrations/`:
- `001_initial_schema.sql`
- `002_views.sql`
- `003_ar_ap_amount_check.sql`
- `004_accounting_optimizations.sql`
- `005_navigation_menus.sql`
- `006_business_units_schema_cleanup.sql`
- `007_navigation_cleanup.sql`

## Submodules / Subdirectories

None. This directory currently contains only top-level test files.

## Maintenance & Modernization Notes

- **Keeping Migration Checks in Sync**: `schema_validation.test.ts` explicitly references individual migration filenames (`001` through `007`). Whenever new migrations are added or existing cleanup scripts (such as `006_business_units_schema_cleanup.sql` or `007_navigation_cleanup.sql`) are renamed or consolidated, update the file path assertions and SQL checks accordingly.
- **Static vs. Live Database Testing**: Because validation currently relies on file-system reads and text inspection of SQL scripts, syntax errors, constraint conflicts, or runtime execution order issues may not be caught here. Pair these checks with live migration execution tests against a clean target database (e.g., running `packages/database/src/migrate.ts` and `packages/database/src/seed.ts` in CI).
- **Test Runner Standardization**: The suite currently implements a custom console-based `assert` function. Consider integrating it with a standard test runner (such as Vitest or Jest) or ensuring non-zero process exit codes on `failCount > 0` so failures reliably block CI pipelines.
- **Cross-Package Schema Alignment**: Changes to `RNT_BUSINESS_UNITS` or `RNT_MENU_TABS` validated here also impact downstream server services (`packages/server/src/domains/contacts/contact.service.ts`, `packages/server/src/domains/navigation/navigation.service.ts`), `packages/server/tests/test_helper.ts`, and legacy PL/SQL/PHP references; coordinate schema updates across those consumers.
