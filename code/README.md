# Visulate Application Codebase (`code`)

## Functional Overview
The `code` directory serves as the root container for the legacy/core Visulate application codebase. It organizes the foundational components of the Visulate real estate and property management platform—including Oracle database administration and PL/SQL business logic, SQL code-generation utilities, API scaffolding, and the PHP web application layer. Together, these subdirectories encapsulate the data access layers, accounting and property management business logic, and presentation components of the original Oracle/PHP system.

## Files & Component Responsibilities
The `code` directory does not contain any direct source files. Its sole structural role is to organize the codebase into functional subdirectories:

| Path | Type | Responsibility |
| :--- | :--- | :--- |
| `api/` | Directory | Designated container for application API endpoints (currently empty). |
| `database/` | Directory | Oracle database build/admin scripts, PL/SQL packages (`plsql/`), and SQL reports (`reports/`). |
| `generate/` | Directory | Oracle data-dictionary-driven SQL scripts for generating database-related code. |
| `php/` | Directory | Core PHP web application, UI/templating, and database access classes (`classes/database/`). |

## Database Dependencies & Interactions
While the `code` directory itself contains no direct source files, its `database` and `php` subdirectories interact extensively with the property management database schema (`PUBLIC.RNT_*` tables). Access follows a two-tier pattern: PL/SQL packages in `code/database/plsql/` encapsulate transactional database operations and reporting queries (`code/database/reports/`), while PHP data-access classes in `code/php/classes/database/` invoke those packages and query tables directly.

Based on the indexed codebase dependencies, modules under `code/` depend on the following database tables grouped by functional domain:

*   **Property & Asset Management**:
    *   `RNT_PROPERTIES`, `RNT_PROPERTY_UNITS`, `RNT_PROPERTY_VALUE`, `RNT_PROPERTY_PHOTOS`, `RNT_PROPERTY_EXPENSES`, `RNT_EXPENSE_ITEMS`, `RNT_LOANS`
    *   *Accessed via*: `rnt_properties_pkg.sql`, `rnt_property_units_pkg.sql`, `rnt_property_expenses_pkg.sql`, `rnt_property_estimates_pkg.sql`, `rnt_property_value_pkg.sql`, `rnt_property_photos_pkg.sql`, `rnt_loans_pkg.sql`, `rnt_summary_pkg.sql`, and corresponding PHP classes (`rnt_properties.class.php`, `rnt_property_value.class.php`, `rnt_property_photos.class.php`, `rnt_expenses.class.php`, `rnt_expense_items.class.php`, `rnt_loans.class.php`, `rnt_estimate.class.php`, `rnt_search.class.php`, `Menu3.class.php`).
*   **Tenancy, Contacts & CRM/Leads**:
    *   `RNT_TENANCY_AGREEMENT`, `RNT_TENANT`, `RNT_AGREEMENT_ACTIONS`, `RNT_PEOPLE`, `RNT_PEOPLE_BU`, `RNT_LEADS`, `RNT_LEAD_ACTIONS`, `RNT_SECTION8_OFFICES`, `RNT_SECTION8_OFFICES_BU`, `RNT_DOC_TEMPLATES`
    *   *Accessed via*: `rnt_tenancy_agreement_pkg.sql`, `rnt_tenant_pkg.sql`, `rnt_agreement_actions_pkg.sql`, `rnt_people_pkg.sql`, `rnt_leads_pkg.sql`, `rnt_lead_actions_pkg.sql`, `rnt_section8_offices_pkg.sql`, `rnt_doc_templates_pkg.sql`, and PHP classes (`rnt_agreement.class.php`, `rnt_tenants.class.php`, `rnt_peoples.class.php`, `rnt_lead_actions.class.php`, `rnt_section8.class.php`).
*   **General Ledger, Payables, Receivables & Payments**:
    *   `RNT_ACCOUNTS`, `RNT_ACCOUNT_PERIODS`, `RNT_LEDGER_ENTRIES`, `RNT_ACCOUNTS_PAYABLE`, `RNT_ACCOUNTS_RECEIVABLE`, `RNT_PAYMENTS`, `RNT_PAYMENT_ALLOCATIONS`, `RNT_PAYMENT_TYPES`, `RNT_PT_RULES`
    *   *Accessed via*: `rnt_ledger_pkg.sql`, `rnt_ledger_entries_pkg.sql`, `rnt_accounts_pkg.sql`, `rnt_account_periods_pkg.sql`, `rnt_accounts_payable_pkg.sql`, `rnt_accounts_receivable_pkg.sql`, `rnt_payments_pkg.sql`, `rnt_payment_allocations_pkg.sql`, `rnt_pt_rules_pkg.sql`, `code/database/reports/tax_summary.sql`, and PHP classes (`rnt_ledger.class.php`, `rnt_journal.class.php`, `rnt_acc_payable.class.php`, `rnt_acc_receivable.class.php`, `rnt_payments.class.php`, `rnt_payment_accounts.class.php`, `rnt_payment_rules.class.php`, `rnt_reports.class.php`, `rnt_summary.class.php`, `rnt_summary_analysis.class.php`).
*   **Business Units, Suppliers, Users & Navigation**:
    *   `RNT_BUSINESS_UNITS`, `RNT_BU_SUPPLIERS`, `RNT_SUPPLIERS_ALL`, `RNT_USERS`, `RNT_USER_ROLES`, `RNT_USER_ASSIGNMENTS`, `RNT_MENU_PAGES`, `RNT_MENU_ROLES`, `RNT_MENU_LINKS`
    *   *Accessed via*: `rnt_business_units_pkg.sql`, `rnt_bu_suppliers_pkg.sql`, `rnt_suppliers_all_pkg.sql`, `rnt_users_pkg.sql`, `rnt_user_assignments_pkg.sql`, `rnt_user_mail_pkg.sql`, `mls_mfr_pkg_v2.sql`, `mls_price_ranges_pkg.sql`, and PHP classes (`rnt_business_units.class.php`, `rnt_supplier.class.php`, `rnt_users.class.php`, `rnt_menus.class.php`).

## Submodules / Subdirectories
The following subdirectories comprise the components under `code`:

*   **`api`**: Designated for defining and implementing application API endpoints for external interactions; currently empty.
*   **`database`**: The central hub for Oracle database management, containing foundational scripts for database builds, administration, performance optimization (such as materialized views and tablespace reclamation), SQL reporting (`reports/`), and core PL/SQL business logic packages (`plsql/`).
*   **`generate`**: Contains SQL scripts that generate database-related code by querying Oracle data dictionary views to extract metadata about tables and their constraints.
*   **`php`**: Constitutes the core PHP web application logic for the Visulate system—handling user authentication, data feeds, MLS integration, property management workflows, and the public search interface using Smarty for templating and `HTML_QuickForm` for forms. It relies on legacy third-party libraries and custom database abstraction classes (`classes/database/`).

## Maintenance & Modernization Notes
*   **Migration to Modern Services & Schema**: The database dependency index shows that most `RNT_*` tables used across `code/database/plsql/` and `code/php/classes/database/` are also mapped to the newer `packages/database` migrations/views and `packages/server` domain services (e.g., accounting, billing, contacts, navigation, payables, payments, properties, tenancy). When refactoring or deprecating logic in `code/`, cross-reference the corresponding TypeScript domain services and SQL migrations to maintain parity and avoid breaking shared workflows.
*   **PHP Modernization & Security Review**: The `php` subdirectory relies on legacy PHP patterns, custom database abstraction classes, and older third-party libraries (such as Smarty and `HTML_QuickForm`). Prioritize security audits (SQL injection, authentication/session handling, XSS) for any code still deployed in production, and avoid adding new features to this legacy layer.
*   **PL/SQL Business Logic Extraction**: Significant domain logic—particularly around general ledger posting (`rnt_ledger_pkg.sql`), receivables/payables, and payment allocations—resides inside Oracle PL/SQL packages under `code/database/plsql/`. Extracting this logic requires careful verification of transaction boundaries, account period locks, and payment type rules (`RNT_PT_RULES`).
*   **API Directory Cleanup**: Because `code/api` is currently empty and modern backend APIs are being developed in `packages/server`, verify whether `code/api` is still needed or can be deprecated/removed as part of repository cleanup.
*   **Code Generation Scripts**: Ensure any scripts under `generate/` are verified against current Oracle schema definitions before reuse, and note that they are specific to Oracle data dictionary views rather than the newer migration-managed schema.
