# Oracle-to-PostgreSQL Migration Tools (`tools/migration`)

## Functional Overview

The `tools/migration` directory contains the automated Extraction, Transformation, and Loading (ETL) pipeline, configuration loader, execution wrapper, sequence synchronization utilities, and unit test suite for migrating legacy Oracle (`RNTMGR2` / `pdb22`) property management data into the modernized PostgreSQL (16+ / PostGIS) target database.

Key architectural characteristics of this module include:
- **Zero-Dependency Thin Extraction & Direct Streaming:** Uses pure thin-mode `python-oracledb` (requiring no Oracle Instant Client C libraries) paired with `psycopg3` in-memory `COPY` streaming to avoid intermediate disk staging.
- **5-Tier Topological Migration:** Extracts and loads 37 operational and navigation tables in dependency order, with automated pre-load truncation in reverse topological order for clean, idempotent re-runs.
- **Dual-Layer Configuration Hierarchy:** Deterministically resolves runtime settings across process environment variables (highest precedence), shared secrets in `.env` (medium precedence), and committed defaults in `config/default.env` (baseline), supporting both `testbed` (`pdb22`) rehearsals and `production` cutovers.
- **Data Integrity & Domain Modernization:** Applies parameterized date-cutoff filtering (`:date_cutoff`), deterministic PostGIS geometry conversion (`SDO_UTIL.TO_WKTGEOMETRY`), duplicate-key deduplication (Oracle `ROW_NUMBER` window functions plus client-side stream filtering), password modernization flags (`requires_password_reset = true`), loan balance non-negative clamping, zero-dollar AR/AP charge support, post-ETL payment reconciliation, and dynamic sequence synchronization.

---

## Files & Component Responsibilities

| File | Responsibility |
| :--- | :--- |
| `etl_pipeline.py` | Core Python streaming ETL engine (`ETLRunner`). Defines table extraction/loading specifications across 5 topological tiers, executes thin-mode Oracle queries, streams data via PostgreSQL `COPY`, manages `session_replication_role = 'replica'`, truncates target tables idempotently, ensures target check constraints, reconciles AR/AP payment allocations, and synchronizes PostgreSQL sequences post-load. |
| `config.py` | Defines the `MigrationConfig` dataclass and `get_config()` accessor for parameterizing Oracle source (`ORACLE_HOST`, `ORACLE_PORT`, `ORACLE_SERVICE_NAME`, `ORACLE_SID`, `ORACLE_USER`, schema) and PostgreSQL target connections across `testbed` and `production` environments. |
| `config_loader.py` | Deterministic repository-wide configuration loader. Locates the repository root (`find_project_root`), parses `.env` files (`parse_env_file`), enforces the 3-tier precedence hierarchy (`os.environ` > `.env` > `config/default.env`), and supports Google Drive, Google Cloud Storage (GCS), and local storage drivers (removing legacy AWS S3 dependencies). |
| `run-dryrun.sh` | Multi-environment Bash execution wrapper. Auto-activates the repository or local Python virtual environment (`.venv`), parses `--env=testbed` (default) or `--env=production` and `--dry-run` flags, and forwards remaining CLI arguments to the pipeline. |
| `reset-sequences.sql` | Standalone PostgreSQL PL/pgSQL utility script that scans `information_schema.tables` and `information_schema.columns` in the active schema for `SERIAL` and `IDENTITY` primary key columns and resets each sequence via `setval()` to `COALESCE(MAX(pk_column), 0) + 1`. |
| `test_etl_pipeline.py` | `unittest`-based validation suite (`TestMigrationPipeline`) verifying table definitions, bind parameters, topological ordering, PostgreSQL `COPY` value formatting (`format_pg_copy_val`), deduplication normalization (`normalize_dedup_val`), idempotent table truncation, target check constraints (`amount >= 0` on AR/AP), sequence synchronization, and Oracle source column fidelity. |
| `requirements.txt` | Python package manifest specifying `oracledb>=2.0.0`, `psycopg[binary]>=3.1.0`, and `python-dotenv>=1.0.0`. |

---

## Database Dependencies & Interactions

While `etl_pipeline.py` orchestrates extraction and ingestion across all 37 operational and navigation tables in the property management schema, the codebase dependency index specifically maps direct table-level transformation, reconciliation, constraint validation, and test assertions to the following database objects:

| Database Object | Type | Owner | Mapped Files in Directory | Migration & Verification Interaction |
| :--- | :--- | :--- | :--- | :--- |
| `RNT_ACCOUNTS_RECEIVABLE` | TABLE | `PUBLIC` | `etl_pipeline.py` | Filtered by `:date_cutoff` for financial history scoping; enforces non-negative charge check constraints (`amount >= 0`) to allow legitimate zero-dollar obligations (e.g., 100% Section 8 subsidies, concessions, fee waivers) with initial `'PAID'` status; reconciled post-ETL against payment allocations. |
| `RNT_ACCOUNTS_PAYABLE` | TABLE | `PUBLIC` | `etl_pipeline.py` | Filtered by `:date_cutoff` and normalized with non-negative charge handling (`amount >= 0`, assigning `'PAID'` status for zero-dollar payables); reconciled post-ETL against outgoing payment allocations. |
| `RNT_PAYMENTS` | TABLE | `PUBLIC` | `etl_pipeline.py` | Migrated as part of the financial transaction tier and referenced during post-ETL AR/AP status and payment reconciliation to ensure consistent balances across migrated receivables and payables. |
| `RNT_PAYMENT_ALLOCATIONS` | TABLE | `PUBLIC` | `etl_pipeline.py` | Migrated and queried during post-ETL reconciliation to align applied payment totals with `RNT_ACCOUNTS_RECEIVABLE` and `RNT_ACCOUNTS_PAYABLE` settlement statuses. |
| `RNT_PEOPLE_BU` | TABLE | `PUBLIC` | `test_etl_pipeline.py` | Referenced in unit tests validating table definitions, authentic Oracle `RNTMGR2` dictionary column mappings, deduplication logic, and topological ordering for contact-to-business-unit associations. |

### Cross-Codebase Impact
These five tables are shared across both the legacy system (`code/database/plsql/*_pkg.sql`, `code/php/classes/database/*.class.php`) and the target TypeScript/PostgreSQL stack (`packages/database/migrations/001_initial_schema.sql`, `packages/database/migrations/002_views.sql`, and domain services under `packages/server/src/domains/{billing,payments,payables,contacts}/`). Any schema evolution in `packages/database/migrations/` affecting these tables must be reflected in `etl_pipeline.py` and verified by `test_etl_pipeline.py`.

---

## Submodules / Subdirectories

This directory has no subdirectories; all migration scripts, configuration modules, SQL utilities, and tests reside directly within `tools/migration`.

---

## Maintenance & Modernization Notes

1. **Schema Drift & Oracle Column Fidelity:** `etl_pipeline.py` enforces strict mapping to authentic Oracle `RNTMGR2` data dictionary columns without synthetic identifiers. Whenever PostgreSQL schema migrations (such as `packages/database/migrations/001_initial_schema.sql` or subsequent cleanup migrations) add, rename, or tighten constraints on target columns, update `build_table_definitions()` and `ensure_target_constraints()` in `etl_pipeline.py` and run `python3 tools/migration/test_etl_pipeline.py`.
2. **Legacy Data Anomaly Guardrails:** Preserve the defensive transformations already built into `etl_pipeline.py` when refactoring extraction SQL:
   - **Negative Loan Balances:** Legacy PL/SQL amortization over-subtraction can produce negative principal balances; the pipeline clamps these to `0.00` to satisfy PostgreSQL's `current_balance >= 0` constraint.
   - **Zero-Dollar AR/AP Obligations:** Maintain `amount >= 0` (rather than `amount > 0`) on receivables and payables so fully subsidized Section 8 charges, waivers, and concessions migrate cleanly with `'PAID'` status.
   - **Duplicate Key Protection:** Retain dual-layer deduplication (Oracle `ROW_NUMBER()` partitioning plus client-side stream filtering) to prevent `COPY` failures against PostgreSQL `UNIQUE` constraints.
3. **Replication Role & Sequence Safety:** The pipeline uses `SET session_replication_role = 'replica'` during bulk `COPY` loads to bypass trigger/FK overhead, followed by automatic sequence counter synchronization. If manual data fixes or partial reloads are ever performed outside `etl_pipeline.py`, re-run `reset-sequences.sql` against the target PostgreSQL schema to prevent primary key sequence collisions on new application inserts.
4. **Execution & Verification Workflow:**
   - Install dependencies with `pip install -r tools/migration/requirements.txt`.
   - Execute unit tests via `python3 tools/migration/test_etl_pipeline.py`.
   - Perform rehearsed runs using `./tools/migration/run-dryrun.sh --env=testbed --dry-run` before executing a production cutover with `--env=production`.
5. **Configuration Hygiene:** Keep secrets exclusively in `.env` or runtime environment variables and non-sensitive defaults in `config/default.env`. Avoid reintroducing legacy AWS S3 settings into `config_loader.py`, which is standardized on Google Drive, GCS, and local storage drivers.
