# Property Management Modernization Artifacts (`03-artifacts`)

## Functional Overview

The `docs/projects/property-management/03-artifacts` directory stores deterministic discovery and migration assessment baselines for the Property Management modernization initiative (`oracle->postgres`). These generated artifacts capture quantitative inventories of both the legacy `visulate` application codebase and the source Oracle `pdb22.RNTMGR2` database schema. They serve as objective reference data for effort estimation, complexity classification, service extraction decisions, and phased modernization planning.

---

## Files & Component Responsibilities

| File | Format | Size | Responsibility & Contents |
| :--- | :--- | ---: | :--- |
| `codebase-inventory.md` | Markdown | ~3.6 KB | Deterministic inventory of the `visulate` repository (`644` source files, `146,674` lines) detailing language breakdown (PHP, Smarty/Templates, SQL, HTML, CSS, JavaScript, JSON), README coverage, framework signals (legacy procedural PHP and Smarty templates), PHP OCI8 database driver coupling, and embedded Oracle SQL idiom occurrences (`SYSDATE`, `TO_DATE`/`TO_CHAR`, `ROWNUM`, anonymous PL/SQL blocks, `NVL`/`NVL2`, `FROM DUAL`, sequences, `DECODE`). |
| `db-assessment-rntmgr2.json` | JSON | ~26.7 KB | Machine-readable deterministic database migration assessment for `pdb22.RNTMGR2` (`oracle->postgres`). Contains summary metrics, complexity classification (`C-5`), cost unit breakdowns (base, construct, datatype, DB link), estimated pure-DB conversion effort, and object-type inventory counts for programmatic analysis or reporting. |
| `db-assessment-rntmgr2.md` | Markdown | ~10.7 KB | Human-readable companion report to `db-assessment-rntmgr2.json`. Summarizes the `pdb22.RNTMGR2` schema inventory (`708` objects, `24,864` PL/SQL/view lines, `497,076` rows, `2.52 GB` table segments), object cost table, and detailed Oracle-to-PostgreSQL construct compatibility findings with severity ratings, service extraction flags, affected sample objects, and remediation guidance. |

---

## Database Dependencies & Interactions

This directory contains static documentation and assessment output files only; it has **no indexed runtime database dependencies** and does not execute SQL or interact directly with any database.

However, the artifacts directly analyze and document the source Oracle schema **`pdb22.RNTMGR2`** for migration to PostgreSQL:

- **Schema Inventory Assessed**: `708` database objects (`272` indexes, `149` tables, `74` packages, `74` package bodies, `64` views, `51` sequences, `16` types, `7` materialized views, and `1` procedure), `2,430` columns, `24,864` lines of PL/SQL/views, `9` invalid objects, and `19` tables containing LOB/XML/LONG columns.
- **Measured Data Footprint**: `497,076` rows across `2.52 GB` of table segments.
- **Key Analyzed Oracle Constructs & Sample Objects**:
  - **High-severity / Service Extraction candidates**: `UTL_HTTP` (`MLS_BREVARD_PKG`, `MLS_MFR_PKG`, `MLS_SEF_PKG`, `PR_RETS_PKG`), `DBMS_LOB` (`MLS_PRICE_RANGES_PKG`, `PR_RETS_PKG`, `RNT_AGREEMENT_ACTIONS_V`, `RNT_CITIES_V`, `RNT_DOC_TEMPLATES_V`), `UTL_SMTP_MAIL` (`RNT_USER_MAIL_PKG`, `SEND_MAIL`), and `DB_LINK_REF` (`MLS_*_PKG`, `PR_RETS_PKG`, `RNT_ACCOUNTS_RECEIVABLE_PKG`).
  - **SQL & PL/SQL Dialect Idioms**: Legacy `(+)` outer joins (`RNT_ACCOUNTS_RECEIVABLE_PKG`, `RNT_LEDGER_PKG`, `RNT_PAYMENTS_PKG`, `RNT_PROPERTIES_PKG`, `RNT_SUMMARY_PKG`), `%TYPE`/`%ROWTYPE` anchors, `PIPELINED` table functions (`PR_GEO_UTILS_PKG`, `PR_RECORDS_PKG`, `RNT_GEN_PERIODS_PKG`), `NVL`/`NVL2`, and `SYSDATE`.
- **Application Driver Coupling Documented**: Tracks PHP `OCI8` usage (`oci_connect`/`oci_parse`) across legacy classes such as `code/php/classes/database/rnt_agreement.class.php`, `rnt_cities.class.php`, `rnt_menu_pages.class.php`, and Creole Oracle driver files.

---

## Submodules / Subdirectories

This directory contains no subdirectories.

---

## Maintenance & Modernization Notes

- **Treat as Generated Baselines**: Both `codebase-inventory.md` and `db-assessment-rntmgr2.{json,md}` are deterministic tool outputs. Avoid hand-editing numbers or findings; instead, re-run the inventory and assessment tools to capture updated snapshots after major schema or codebase changes, keeping the `.json` and `.md` assessment files synchronized.
- **Phased Modernization Strategy**: The `pdb22.RNTMGR2` schema is rated **Complexity Level C-5** (`2,393.1` total cost units; ~`239.3` estimated pure-DB engineering days excluding application rewrites and QA), indicating that a multi-phase modernization and subsystem decomposition approach is recommended rather than a big-bang cutover.
- **Service Extraction Priorities**: Prioritize moving database-embedded external I/O and side effects—specifically outbound HTTP (`UTL_HTTP`), email dispatch (`UTL_SMTP_MAIL`), LOB handling (`DBMS_LOB`), and cross-database references (`DB_LINK_REF`)—into dedicated application services rather than attempting 1:1 PL/pgSQL translations.
- **Query & Codebase Remediation**: Use the construct tables in `codebase-inventory.md` and `db-assessment-rntmgr2.md` to track retirement of legacy PHP OCI8 calls and Oracle-specific SQL syntax (`(+)`, `ROWNUM`, `DECODE`, `NVL`/`NVL2`, `FROM DUAL`, `SYSDATE`) as domains transition to PostgreSQL and modern application services.
