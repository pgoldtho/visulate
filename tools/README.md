# Tools

## Functional Overview

The `tools/` directory serves as the top-level container for standalone operational scripts, utilities, and data engineering tooling supporting the Visulate property management platform. Currently, it houses the data migration suite used to extract, transform, and load legacy Oracle `RNTMGR2` property management records into the modernized PostgreSQL database schema.

## Files & Component Responsibilities

There are no standalone source files located directly at the root of `tools/`; all operational utilities are organized into dedicated subdirectories.

| File | Responsibility |
| :--- | :--- |
| `README.md` | Overview and navigation guide for the repository tooling directory. |

## Database Dependencies & Interactions

No source files at the root of `tools/` directly access the database. However, tooling within the `tools/migration/` subdirectory interacts with the target PostgreSQL schema (`property_mgmt`) as part of ETL migration and verification workflows. According to the codebase dependency index, explicitly mapped database objects under `tools/` include:

| Database Object | Type | Mapped Tooling File | Role / Context |
| :--- | :--- | :--- | :--- |
| `PUBLIC.RNT_ACCOUNTS_PAYABLE` | TABLE | `tools/migration/etl_pipeline.py` | Migrating legacy accounts payable records into PostgreSQL. |
| `PUBLIC.RNT_ACCOUNTS_RECEIVABLE` | TABLE | `tools/migration/etl_pipeline.py` | Migrating legacy accounts receivable records into PostgreSQL. |
| `PUBLIC.RNT_PAYMENTS` | TABLE | `tools/migration/etl_pipeline.py` | Migrating legacy payment transactions into PostgreSQL. |
| `PUBLIC.RNT_PAYMENT_ALLOCATIONS` | TABLE | `tools/migration/etl_pipeline.py` | Migrating legacy payment allocation mappings into PostgreSQL. |
| `PUBLIC.RNT_PEOPLE_BU` | TABLE | `tools/migration/test_etl_pipeline.py` | Referenced in unit tests validating ETL pipeline behavior for people-to-business-unit associations. |

*(For full schema migration details, sequence reset scripts, and ETL configuration specifics, see [`tools/migration/README.md`](./migration/README.md).)*

## Submodules / Subdirectories

- **[`migration/`](./migration/)**: Provides the Python streaming ETL pipeline, dual-layer configuration loader, multi-environment execution wrapper, sequence reset SQL script, and unit test suite for migrating legacy Oracle `RNTMGR2` property management data into PostgreSQL.

## Maintenance & Modernization Notes

- **Schema Alignment**: Whenever PostgreSQL migrations under `packages/database/migrations/` alter table columns, constraints, or primary key sequences (such as `RNT_ACCOUNTS_PAYABLE`, `RNT_ACCOUNTS_RECEIVABLE`, `RNT_PAYMENTS`, `RNT_PAYMENT_ALLOCATIONS`, or `RNT_PEOPLE_BU`), the ETL scripts and sequence reset routines in `tools/migration/` should be reviewed and updated to stay in sync.
- **Directory Organization**: New operational utilities (e.g., data reconciliation scripts, backup helpers, or administrative CLIs) should be placed in their own dedicated subdirectories under `tools/` with accompanying tests and documentation rather than adding loose scripts to the root directory.
- **Cutover & Decommissioning**: Once the migration from the legacy Oracle `RNTMGR2` database to PostgreSQL is fully completed and verified in production, the contents of `tools/migration/` can be archived or retained solely for auditability and historical reference.
