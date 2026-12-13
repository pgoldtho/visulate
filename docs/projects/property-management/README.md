# Property Management Modernization Documentation

## Functional Overview

The `docs/projects/property-management` directory is the central program hub for the **Visulate Property Management** modernization initiative (`slug: property-management`, branch `migration/property-management`). It governs the end-to-end migration of the legacy Oracle-based property management subsystem (`RNTMGR2` schema on `pdb21` production reference / `pdb22` testbed, with legacy PL/SQL packages and PHP data access classes) to a modern target architecture built on **PostgreSQL 16+**, **Node.js 18+ / TypeScript**, **Nuxt 3 / Vue 3**, and a **Python 3.11+** streaming ETL migration pipeline.

This directory consolidates project governance metadata, approved requirements specifications, environment setup and operational installation procedures, technical design documents, work packages, and deterministic baseline assessment artifacts.

---

## Files & Component Responsibilities

| File | Type / Status | Responsibility |
| :--- | :--- | :--- |
| [`01-requirements-sow.md`](./01-requirements-sow.md) | Requirements Specification (`status: approved`, `phase: requirements`) | Defines the approved scope, business need, functional and non-functional requirements, customer requirements, use cases, UI and performance expectations, data model/schema change specifications, seed data, data upgrade paths, API contracts, and test plans for migrating `RNTMGR2` from Oracle to PostgreSQL. |
| [`04-install-guide.md`](./04-install-guide.md) | Operational Guide (`status: draft`, `phase: setup`) | Provides step-by-step provisioning, configuration, deployment, operation, and verification procedures for technical operators, DBAs, and DevOps engineers. Covers environment configuration (`.env.example`, `config/default.env`), target PostgreSQL migrations (`packages/database`), backend services (`packages/server`), Nuxt 3 web application (`packages/web`), and Python thin-mode Oracle-to-PostgreSQL ETL tooling (`tools/migration`). |
| [`program.json`](./program.json) | Program Manifest (`version: 1`, `phase: implementation`) | Machine-readable program state and governance tracker. Records source/target dialects (`oracle` to `postgres`), source database/schema (`pdb22` / `RNTMGR2`), repository branch (`migration/property-management`), discovery status, and approval gates linking to the requirements, technical designs, data migration plan, and implementation plan. |

---

## Database Dependencies & Interactions

Because this directory contains documentation and program metadata rather than executable application code, database references appear as operational verification checks, schema references, and migration configuration documentation. Specifically, `04-install-guide.md` directly references the following indexed database tables in the target PostgreSQL / `PUBLIC` schema (originating from Oracle `RNTMGR2`):

| Database Object | Type | Owner | Referenced In | Role & Cross-Codebase Context |
| :--- | :--- | :--- | :--- | :--- |
| `RNT_USER_ROLES` | `TABLE` | `PUBLIC` | `04-install-guide.md` | Stores role assignments for application access control. Seeded via `packages/database/src/seed.ts`, defined in `packages/database/migrations/001_initial_schema.sql`, and consumed by `packages/server/src/domains/navigation/navigation.service.ts` (replacing legacy `code/php/classes/database/rnt_users.class.php`). |
| `RNT_MENU_TABS` | `TABLE` | `PUBLIC` | `04-install-guide.md` | Configures navigation tab metadata for the web UI. Managed by `001_initial_schema.sql`, `007_navigation_cleanup.sql`, `seed.ts`, and `schema_validation.test.ts`, and queried by `navigation.service.ts`. |
| `RNT_ACCOUNTS_RECEIVABLE` | `TABLE` | `PUBLIC` | `04-install-guide.md` | Core receivables table tracking tenant billing obligations. Referenced extensively across legacy PL/SQL (`rnt_accounts_receivable_pkg.sql`, `rnt_ledger_pkg.sql`, `rnt_payments_pkg.sql`), modern services (`billing.service.ts`, `payment.service.ts`), views (`002_views.sql`), design docs (`01-core-schema-tdd.md`, `02-application-services-tdd.md`, `data-migration-plan.md`), and the ETL pipeline (`tools/migration/etl_pipeline.py`). |
| `RNT_LOANS` | `TABLE` | `PUBLIC` | `04-install-guide.md` | Tracks property mortgage and loan obligations. Migrated in `001_initial_schema.sql` from legacy Oracle PL/SQL (`rnt_loans_pkg.sql`, `rnt_ledger_pkg.sql`) and PHP models (`rnt_loans.class.php`, `rnt_properties.class.php`). |
| `RNT_ACCOUNT_PERIODS` | `TABLE` | `PUBLIC` | `04-install-guide.md` | Defines accounting/fiscal periods for general ledger postings and financial reporting. Defined in `001_initial_schema.sql` and consumed by `packages/server/src/domains/accounting/accounting.service.ts` (replacing `rnt_account_periods_pkg.sql` and `rnt_ledger_pkg.sql`). |

> **Note:** Neither `01-requirements-sow.md` nor `program.json` has direct indexed database object dependencies, though the designs in `02-designs/` map the full `RNT_*` schema and views.

---

## Submodules / Subdirectories

- **[`02-designs/`](./02-designs/README.md)** — Contains the core schema Technical Design Document (`01-core-schema-tdd.md`), application services and PL/SQL disposition TDD (`02-application-services-tdd.md`), Oracle-to-PostgreSQL data migration plan (`data-migration-plan.md`), and the approved work-package implementation roadmap (`implementation-plan.md` and `work-packages/wp-01` through `wp-07`) governing the modernization of the Visulate Property Management subsystem.
- **[`03-artifacts/`](./03-artifacts/README.md)** — Contains deterministic codebase inventory and Oracle-to-PostgreSQL database migration assessment artifacts (`pdb22.RNTMGR2`) that establish complexity, coupling, and effort baselines for the Property Management modernization project.

---

## Maintenance & Modernization Notes

- **Keep Governance Manifest Synchronized (`program.json`):** As work packages advance during the `implementation` phase (or as `04-install-guide.md` transitions from `draft` to `approved`), update `program.json` phase/gate metadata and ensure `targetDb` and `targetStack` fields reflect finalized deployment targets.
- **Align Installation Steps with Schema Migrations:** `04-install-guide.md` explicitly references deployment artifacts and verification tables (`RNT_USER_ROLES`, `RNT_MENU_TABS`, `RNT_ACCOUNTS_RECEIVABLE`, `RNT_LOANS`, `RNT_ACCOUNT_PERIODS`) as well as migration scripts (such as `004_accounting_optimizations.sql`). Whenever new migrations (e.g., `006_business_units_schema_cleanup.sql`, `007_navigation_cleanup.sql`) or seed scripts alter table structures, navigation tabs, or verification queries, update the verification commands and expected outputs in `04-install-guide.md`.
- **Maintain Traceability Across Documents:** Requirements in `01-requirements-sow.md` are formally approved; any scope changes or schema deviations discovered during backend service implementation (`packages/server`), frontend development (`packages/web`), or ETL dry-runs (`tools/migration`) should be reconciled across both the work packages in `02-designs/` and the installation/verification instructions here.
- **Secret Isolation:** Follow the configuration boundary documented in `04-install-guide.md` by keeping non-sensitive defaults in `config/default.env` and ensuring real credentials remain exclusively in gitignored `.env` files modeled after `.env.example`.
