# Documentation (`docs`)

## Functional Overview

The `docs` directory serves as the root documentation repository for the Visulate codebase. Rather than storing application source code directly, it provides a structured top-level container for technical designs, architecture specifications, migration plans, work packages, and installation guides organized by project initiative.

Currently, its primary focus is supporting the modernization of the Visulate property management platform from legacy Oracle PL/SQL and PHP components to PostgreSQL and modern TypeScript/web services.

## Files & Component Responsibilities

This directory does not currently contain standalone files other than this `README.md`. All project documentation is organized within nested subdirectories.

| File | Responsibility |
| --- | --- |
| `README.md` | Top-level overview and navigation guide for the `docs` directory. |

## Database Dependencies & Interactions

- **Direct Dependencies:** None. No executable code or direct database access exists in the `docs` root directory.
- **Referenced Database Objects (Nested Documentation):** Technical design documents, migration plans, work packages, and installation guides under `docs/projects/property-management/` reference and specify the modernization of core `PUBLIC` schema tables in the `property_mgmt` database, including:
  - **Core Portfolio & Entities:** `RNT_BUSINESS_UNITS`, `RNT_PROPERTIES`, `RNT_PROPERTY_UNITS`, `RNT_PEOPLE`, `RNT_TENANT`, `RNT_TENANCY_AGREEMENT`
  - **Financials, Billing & Ledger:** `RNT_ACCOUNTS`, `RNT_ACCOUNT_PERIODS`, `RNT_LEDGER_ENTRIES`, `RNT_ACCOUNTS_RECEIVABLE`, `RNT_ACCOUNTS_PAYABLE`, `RNT_PAYMENTS`, `RNT_PAYMENT_ALLOCATIONS`, `RNT_PT_RULES`, `RNT_LOANS`
  - **Navigation & Access Control:** `RNT_MENU_TABS`, `RNT_USER_ROLES`

## Submodules / Subdirectories

| Subdirectory | Summary |
| --- | --- |
| [`projects`](./projects) | Top-level container for project-specific documentation initiatives in the Visulate repository, currently housing the `property-management` Oracle-to-PostgreSQL modernization documentation and governance hub. |

## Maintenance & Modernization Notes

- **Keep Docs Aligned with Schema Migrations:** Because documentation under `docs/projects/` directly references `PUBLIC.RNT_*` tables, any schema changes in `packages/database/migrations/` (such as business unit or navigation cleanups) should be reflected in the corresponding Technical Design Documents (TDDs), migration plans, and installation guides.
- **Project Scoping:** New cross-cutting initiatives or standalone projects should be added as new subdirectories under `docs/projects/` rather than placing uncategorized files in the `docs` root.
- **Traceability:** Preserve references to legacy Oracle tables and packages alongside their PostgreSQL equivalents in modernization artifacts so engineering and ETL teams maintain clear lineage during phased rollouts.
