# Configuration (`config`)

## Functional Overview

The `config` directory stores committed, non-sensitive default configuration settings for the Visulate Property Management application. It participates in the repository's **dual-layer environment configuration** strategy:

1. **`config/default.env`** (committed to Git): Provides baseline, non-sensitive defaults for local development, application networking, PostgreSQL connectivity, and legacy Oracle ETL connectivity.
2. **`.env`** (untracked, created from `.env.example`): Holds environment-specific overrides and private credentials (such as database passwords and API secrets).

Configuration resolution follows the precedence order:
**Process Environment Variables > `.env` > `config/default.env`**

## Files & Component Responsibilities

| File | Description |
| :--- | :--- |
| `default.env` | Committed environment file containing non-sensitive baseline configuration defaults, including:<br>- **Application & Server Settings**: Runtime mode (`NODE_ENV`), app identity (`APP_NAME`), network bindings (`HOST`, `PORT`, `API_PORT`), base URLs (`APP_URL`, `API_URL`), and `CORS_ORIGIN`.<br>- **Modern Target Database (PostgreSQL)**: Connection and pooling defaults (`DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_SCHEMA`, `DB_SSL`, `DB_POOL_MIN`, `DB_POOL_MAX`, `DB_TIMEOUT_MS`) targeting the `property_mgmt` database.<br>- **Legacy Source Database (Oracle Migration / ETL)**: Source connection parameters (`ORACLE_USER`, `ORACLE_HOST`, `ORACLE_PORT`, `ORACLE_SERVICE_NAME`) and Oracle Instant Client library path (`LD_LIBRARY_PATH`) for legacy `RNTMGR2` data migration.<br>- Additional non-sensitive application defaults defined in the remainder of the file. |

## Database Dependencies & Interactions

This directory does not directly query, define, or depend on specific database tables, views, packages, or procedures (no indexed database object dependencies).

However, `config/default.env` supplies the connection endpoints and schema context used by application services, migrations, and ETL scripts:
- **Target PostgreSQL Database**: Defaults to database `property_mgmt`, user `rntmgr_app`, and schema `public` (where the modernized `RNT_*` tables and `V_*` views reside).
- **Legacy Oracle Database**: Defaults to user `RNTMGR2` on port `1522` (`pdb21.goldthorp.org`) for migration and ETL workflows.

## Submodules / Subdirectories

None. This directory contains no subdirectories.

## Maintenance & Modernization Notes

- **Never commit secrets**: `config/default.env` is tracked in version control. Passwords, tokens, private keys, and production credentials must only be placed in `.env` or injected via runtime environment variables.
- **Avoid hardcoded environment-specific hosts**: `ORACLE_HOST` currently references a private network IP (`192.168.1.170`) and `LD_LIBRARY_PATH` references a specific local Oracle Instant Client path (`/usr/lib/oracle/19.30/client64/lib`). When containerizing or running ETL pipelines in CI/CD or cloud environments, override these via `.env` or process environment variables.
- **Legacy Oracle retirement**: Once the data migration from the legacy Oracle `RNTMGR2` database to PostgreSQL (`property_mgmt`) is complete and decommissioned, the legacy Oracle configuration section can be deprecated and removed from `default.env`.
- **Keep `.env.example` synchronized**: When adding or renaming variables in `config/default.env`, ensure corresponding documentation and secret placeholders in `.env.example` and server configuration loaders remain aligned.
