# Property Management Modernization Work Packages

## Functional Overview

This directory contains the detailed implementation work package specifications (`wp-01` through `wp-07`) for modernizing the Visulate Property Management bounded context. Together, these seven specifications decompose the end-to-end migration from the legacy Oracle 19c (`RNTMGR2`) + PL/SQL + PHP/Smarty stack to a modern PostgreSQL 16+ (with PostGIS), TypeScript/Node.js (Express), Python ETL, AI-assisted intake, and Nuxt 3 / Vue 3 / shadcn-vue architecture.

Each work package defines YAML metadata (`id`, `status`, `phase`, `branch`, `design_doc`, `dependencies`, `scope`), target repository deliverables, technical contracts, and legacy deconstruction rules.

### Work Package Dependency Flow

```
wp-01-schema
 ├── wp-02-data-migration ───────────────────────────┐
 └── wp-03-backend-domain-services                   │
      ├── wp-04-accounting-ledger-engine ────────────┼── wp-07-verification-reconciliation
      │    └── wp-05-ai-intake-copilot               │
      └── wp-06-web-frontend                         │
```

*(Note: `wp-05-ai-intake-copilot` depends on both `wp-03-backend-domain-services` and `wp-04-accounting-ledger-engine`; `wp-06-web-frontend` intentionally depends primarily on `wp-03-backend-domain-services` so the application shell, RBAC, and core views can ship independently of accounting and AI modules.)*

---

## Files & Component Responsibilities

| File | Work Package | Status / Phase | Dependencies | Design Doc | Responsibilities & Target Deliverables |
| :--- | :--- | :--- | :--- | :--- | :--- |
| [`wp-01-schema.md`](wp-01-schema.md) | **WP-01:** Target PostgreSQL Schema & Migration Scripts | `review` / `implementation` | None | `01-core-schema-tdd.md` | Defines the deterministic PostgreSQL 16+ DDL and PostGIS extensions in `packages/database/`. Consolidates 57 legacy `RNT_*` Oracle tables into 37 active operational and navigation tables, replaces legacy Oracle `(+)` outer joins with ANSI SQL views (`002_views.sql`), enforces `CHECK (amount >= 0)` constraints (`003_ar_ap_amount_check.sql`), and externalizes default chart of accounts, payment type rules, payment types, and user roles into JSON seed fixtures. |
| [`wp-02-data-migration.md`](wp-02-data-migration.md) | **WP-02:** Oracle to PostgreSQL Data Extraction & Loading Pipeline | `review` / `implementation` | `wp-01-schema` | `data-migration-plan.md` | Specifies the native Python streaming ETL pipeline in `tools/migration/` using `python-oracledb` (pure thin mode) and `psycopg3` in-memory `COPY` streaming. Extracts historical Oracle `RNTMGR2` data through the `2025-12-31` cutoff using parameterized bind variables, converts Oracle `SDO_GEOMETRY` to WKT for PostGIS `geometry(Point, 4326)`, and resets PostgreSQL identity sequences (`reset-sequences.sql`). |
| [`wp-03-backend-domain-services.md`](wp-03-backend-domain-services.md) | **WP-03:** Core Property, Tenancy & Contact Backend Services | `review` / `implementation` | `wp-01-schema` | `02-application-services-tdd.md` | Replaces legacy procedural PHP classes (`rnt_properties.class.php`, `rnt_tenants.class.php`, `rnt_agreement.class.php`) with TypeScript/Express domain services and REST endpoints in `packages/server/` covering Properties, Units, Tenants, Leases, Agreement Actions, and Contacts, along with optimistic concurrency control, PostGIS spatial queries, and a hermetic mock DB test suite. |
| [`wp-04-accounting-ledger-engine.md`](wp-04-accounting-ledger-engine.md) | **WP-04:** General Ledger, Billing & Double-Entry Accounting Service | `review` / `implementation` | `wp-01-schema`, `wp-03-backend-domain-services` | `02-application-services-tdd.md` | Deconstructs legacy Oracle PL/SQL packages (`RNT_LEDGER_PKG`, `RNT_ACCOUNTS_RECEIVABLE_PKG`, `RNT_PAYMENTS_PKG`) into TypeScript accounting, billing, FIFO payment allocation (`FOR UPDATE` row locking), and accounts payable services in `packages/server/`, supported by covering performance indexes (`004_accounting_optimizations.sql`) and automated financial integrity tests. |
| [`wp-05-ai-intake-copilot.md`](wp-05-ai-intake-copilot.md) | **WP-05:** Document OCR, Smart Payment Allocation & Natural Language Copilot | `pending` / `design` | `wp-03-backend-domain-services`, `wp-04-accounting-ledger-engine` | `02-application-services-tdd.md` | Specifies AI workflow services in `packages/server/src/ai/`: multimodal OCR invoice extraction (`document_intake.service.ts`), fuzzy bank/Zelle payment matching (`payment_matcher.service.ts`), conversational transaction copilot (`transaction_copilot.service.ts`), and 2026–2027 Yardi CSV/PDF backfill ingestion (`yardi_ingestion.service.ts`). |
| [`wp-06-web-frontend.md`](wp-06-web-frontend.md) | **WP-06:** Responsive Nuxt 3 / Vue 3 / shadcn-vue UI & Management Dashboard | `in_progress` / `implementation` | `wp-03-backend-domain-services` | `02-application-services-tdd.md` | Replaces 179 legacy Smarty templates (`code/php/templates/`) and Oracle-driven menus (`RNT_MENUS*`) with a Nuxt 3 / Tailwind CSS / shadcn-vue application in `packages/web/`. Implements a 3-tier dynamic navigation system, runtime RBAC role persona switching (`ADMIN`, `MANAGER`, `OWNER`, `BOOKKEEPING`, `BUYER`), and global Business Unit hierarchy filtering via Pinia stores and Nitro API proxies. |
| [`wp-07-verification-reconciliation.md`](wp-07-verification-reconciliation.md) | **WP-07:** End-to-End Financial Integrity & Data Reconciliation Suite | `pending` / `design` | `wp-02-data-migration`, `wp-04-accounting-ledger-engine` | `data-migration-plan.md` | Specifies the automated cross-database reconciliation suite in `tools/reconciliation/` executing simultaneous SQL assertions across Oracle (`RNTMGR2`) and PostgreSQL through the `2025-12-31` cutoff to certify row count parity, General Ledger trial balance accuracy, tenant AR balances/aging, and Markdown audit reporting. |

---

## Database Dependencies & Interactions

The codebase dependency index maps three core database objects directly referenced within the work package specification documents:

| Database Object | Schema / Type | Referencing Work Packages | Role & Modernization Interaction |
| :--- | :--- | :--- | :--- |
| **`RNT_ACCOUNTS`** | `PUBLIC` (`TABLE`) | `wp-01-schema.md`, `wp-04-accounting-ledger-engine.md` | Chart of accounts master table. `wp-01-schema.md` defines the target PostgreSQL schema DDL (`001_initial_schema.sql`), views (`002_views.sql`), and 39 default account seed definitions (`default_accounts.json`). `wp-04-accounting-ledger-engine.md` replaces legacy `RNT_ACCOUNTS_PKG` / `RNT_LEDGER_PKG` lookups with TypeScript `AccountingService` validation and trial balance aggregation. |
| **`RNT_LEDGER_ENTRIES`** | `PUBLIC` (`TABLE`) | `wp-01-schema.md`, `wp-04-accounting-ledger-engine.md` | Double-entry general ledger journal table. `wp-01-schema.md` enforces debit/credit distinctness constraints in PostgreSQL DDL and exposes dynamic balance/transaction views (`v_account_period_balances`, `v_ledger_transactions`). `wp-04-accounting-ledger-engine.md` replaces `RNT_LEDGER_PKG.GEN_LEDGER_ENTRY` with atomic double-entry journal posting in `AccountingService.recordJournalEntry()` and adds reconciliation indexes in `004_accounting_optimizations.sql`. |
| **`RNT_PROPERTIES`** | `PUBLIC` (`TABLE`) | `wp-06-web-frontend.md` | Core property asset table. Referenced in `wp-06-web-frontend.md` as the primary domain entity driving portfolio views, property summary dashboards, and reactive Pinia property/occupancy stores (`stores/properties.ts`) backed by `packages/server/src/domains/properties/property.service.ts`. |

> **Scope Note:** While the indexed database catalog specifically tracks explicit references to `RNT_ACCOUNTS`, `RNT_LEDGER_ENTRIES`, and `RNT_PROPERTIES` in these markdown specifications, the work packages collectively govern all 37 target PostgreSQL tables (including `rnt_business_units`, `rnt_property_units`, `rnt_tenant`, `rnt_tenancy_agreement`, `rnt_accounts_receivable`, `rnt_accounts_payable`, `rnt_payments`, `rnt_payment_allocations`, `rnt_pt_rules`, `rnt_account_periods`, and the 5 `rnt_menu_*` navigation tables) as well as 6 ANSI SQL reporting views (`v_active_tenancy_agreements`, `v_ar_aging`, `v_account_period_balances`, `v_ledger_transactions`, `v_properties_summary`, `v_business_units_hierarchy`).

---

## Submodules / Subdirectories

This directory contains no subdirectories; all work package specifications are stored as flat Markdown files at this level.

---

## Maintenance & Modernization Notes

- **Synchronize Frontmatter with Implementation Status:** Each file uses YAML frontmatter (`status`, `phase`, `branch`, `dependencies`). Keep these fields updated as work packages progress from `pending`/`design` (`wp-05`, `wp-07`) and `in_progress` (`wp-06`) through `review` (`wp-01`–`wp-04`) to completion.
- **Maintain Legacy Boundary Pruning:** `wp-01-schema.md` explicitly excludes legacy county public record (`PR_*`) and MLS (`MLS_*`) schemas from the target PostgreSQL database (except for one-time spatial coordinate extraction from Oracle `PR_PROPERTIES` during the `wp-02` ETL). Do not reintroduce cross-domain legacy table dependencies into new migrations or services.
- **Preserve Parameterized Cutover & Cutoff Controls:** Both `wp-02-data-migration.md` and `wp-07-verification-reconciliation.md` standardize on the historical cutoff date `2025-12-31` and forbid hardcoded Oracle/PostgreSQL credentials or environment identifiers so rehearsals against `pdb22` transfer cleanly to production (`pdb21`).
- **Enforce Accounting Parity & Concurrency Invariants:** Any changes to `wp-04-accounting-ledger-engine.md` or downstream `wp-05` / `wp-07` specs must preserve non-negative AR/AP constraints (`amount >= 0`), distinct debit/credit account checks, idempotent rent roll batching, and row-level locking (`FOR UPDATE`) during FIFO payment allocations.
- **Keep Frontend Decoupled from Accounting/AI Delivery:** `wp-06-web-frontend.md` intentionally isolates accounting and AI assistant workflows into dedicated child routes so the Nuxt 3 shell, RBAC role switching, and Business Unit portfolio context remain independently deployable against `wp-03`.
