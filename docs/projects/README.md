# Projects Documentation (`docs/projects`)

## Functional Overview

The `docs/projects` directory serves as the top-level organizational container for project-specific documentation, governance records, technical design documents, and operational guides within the Visulate repository. Each subdirectory under `docs/projects` isolates the lifecycle artifacts for a distinct modernization initiative or engineering program, separating project-level specifications and plans from general repository documentation and application source code.

## Files & Component Responsibilities

This directory contains no standalone documentation files other than this `README.md`. All active project artifacts are organized within dedicated project subdirectories.

| File / Entry | Type | Responsibility |
| :--- | :--- | :--- |
| `README.md` | Documentation | Provides an overview and navigation index for project documentation initiatives housed under `docs/projects`. |
| `property-management/` | Subdirectory | Central documentation and governance hub for the Visulate Property Management Oracle-to-PostgreSQL modernization project. |

## Database Dependencies & Interactions

The `docs/projects` directory itself contains no executable code and has no direct indexed database dependencies.

However, documentation artifacts within the `property-management/` child project (such as technical design documents, the data migration plan, work packages, and the installation guide) directly reference core `PUBLIC.RNT_*` tables from the `property_mgmt` database schema to specify schema migrations, ETL pipelines, and application service behavior, including:

- **Core Property & Organization Tables:** `RNT_BUSINESS_UNITS`, `RNT_PROPERTIES`, `RNT_PROPERTY_UNITS`, `RNT_PEOPLE`
- **Tenancy & Billing Tables:** `RNT_TENANT`, `RNT_TENANCY_AGREEMENT`, `RNT_ACCOUNTS_RECEIVABLE`, `RNT_ACCOUNTS_PAYABLE`
- **Payments & Accounting Tables:** `RNT_PAYMENTS`, `RNT_PAYMENT_ALLOCATIONS`, `RNT_ACCOUNTS`, `RNT_ACCOUNT_PERIODS`, `RNT_LEDGER_ENTRIES`, `RNT_PT_RULES`, `RNT_LOANS`
- **Navigation & Access Control Tables:** `RNT_USER_ROLES`, `RNT_MENU_TABS`

Refer to `docs/projects/property-management/README.md` for detailed documentation and mappings for those artifacts.

## Submodules / Subdirectories

- **`property-management/`**: This directory serves as the central documentation and governance hub for the Visulate Property Management Oracle-to-PostgreSQL modernization project, housing the approved requirements specification, operational installation guide, program state manifest, technical designs, and baseline assessment artifacts.

## Maintenance & Modernization Notes

- **Adding New Projects:** New modernization or product initiatives should be placed in their own kebab-case subdirectories under `docs/projects/<project-name>/` with a dedicated `README.md` and consistent document numbering/structure.
- **Schema Documentation Drift:** Because design documents and installation guides in child directories reference specific database tables (e.g., `RNT_*` tables in PostgreSQL migrations), updates to `packages/database/migrations/` or `tools/migration/etl_pipeline.py` should be accompanied by a review of the corresponding project documentation to keep schema and migration guides synchronized.
- **Governance Alignment:** Keep high-level program manifests and installation guides aligned with active database migrations and service implementations as legacy Oracle PL/SQL (`code/database/plsql/`) and PHP (`code/php/`) components are retired.
