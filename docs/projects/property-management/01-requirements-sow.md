---
status: approved
phase: requirements
slug: property-management
project_type: modernization
source_db: pdb21 (production reference) / pdb22 (testbed)
source_schemas:
  - RNTMGR2
source_dialect: oracle
target_db: postgres
target_dialect: postgres
---

# Property Management — Requirements Specification

## Overview

- [Overview](#overview)
  - [Problem Description](#problem-description)
  - [Solution](#solution)
  - [Business Need](#business-need)
  - [Bug Reference](#bug-reference)
- [Requirements](#requirements)
  - [Functional Requirements](#functional-requirements)
    - [1. Customer Requirement](#1-customer-requirement)
    - [2. Use Cases](#2-use-cases)
    - [3. Functionality and Feature Description](#3-functionality-and-feature-description)
    - [4. Preconditions and Assumptions](#4-preconditions-and-assumptions)
    - [5. Limitations](#5-limitations)
    - [6. Dependencies and Impact Analysis](#6-dependencies-and-impact-analysis)
    - [7. Known issues](#7-known-issues)
  - [User Interface Requirements](#user-interface-requirements)
  - [Performance Requirements](#performance-requirements)
- [Design](#design)
  - [Data Model](#data-model)
    - [Schema Changes](#schema-changes)
    - [Seed Data](#seed-data)
    - [Data Upgrade](#data-upgrade)
  - [Code](#code)
    - [APIs](#apis)
    - [Non-API Code Changes](#non-api-code-changes)
  - [User Interface](#user-interface-1)
- [Test Plans](#test-plans)

### Problem Description
The legacy Visulate property management application couples operational rental management, county public records, corporate entity tracking, and real estate MLS listings into a single monolithic Oracle 19c database schema (`RNTMGR2`) and a procedural PHP 5 / Smarty codebase (`visulate`). 

#### Legacy Architectural Debt & Monolithic Coupling
The schema co-locates four distinct functional sub-systems under a single namespace:
1. **Property Management (`RNT_*`)**: Operational workflows for residential and commercial units, tenant leasing, invoicing (AR), bill payments (AP), and general ledger double-entry journals.
2. **Florida Public Records (`PR_*`, `SUNBIZ_*`)**: County parcel records, tax assessments, deed sales, and corporate filings (~15 GB+ across 44.2M tax records and 9.2M parcels in production).
3. **MLS RETS Feed Ingestion (`MLS_*`)**: Multiple Listing Service property listings, RETS XML ingest packages, and photo blobs (~3.1 GB archive).
4. **Role-Based Navigation & Dynamic Menus (`RNT_MENU_*`)**: Database-driven navigation menu tabs, menu roles, and screen routing that govern exactly what application pages a user sees when logging into the system based on their active role.

#### Dual-Environment Staging Context: Production Reference (`pdb21`) vs. Testbed (`pdb22`)
An exhaustive reevaluation of the Oracle environments revealed a fundamental distinction between the production database and the local development testbed:
- **`pdb21` (Full Production Environment Reference)**:
  - Contains the **complete, full-scale production dataset** across all sub-systems (147 tables, 2,428 columns, 270 indexes, 52 sequences, and only 3 invalid objects).
  - Houses the complete public records dataset: **9,210,182 properties** in `PR_PROPERTIES`, **44,209,094 tax assessment rows** in `PR_TAXES`, **8,116,437 deed sales** in `PR_PROPERTY_SALES`, and **2,075,597 archived MLS listings** in `MLS_LISTINGS_ARCHIVE`.
  - The total database segment footprint in `pdb21` exceeds **17 GB+** across all tablespaces.
  - Contains one internal Oracle system logging table exclusive to production: `DBTOOLS$MCP_LOG` (29 rows; internal Master Control Program log, out of scope).
- **`pdb22` (Historical Staging / Rehearsal Testbed)**:
  - Populated from a **partial database export/dump file that strictly contained only `RNT_*` operational tables** and `RNT_MENU_*` tables.
  - All public records (`PR_*`), MLS feeds (`MLS_*`), corporate registries (`SUNBIZ_*`), and demographic microdata tables in `pdb22` were empty (**0 rows**).
  - Contains three legacy auxiliary tables exclusive to `pdb22`: `RNT_COUNTY_DESCRIPTIONS` (67 rows), `RNT_MLS_COUNTY_PAGES` (19 rows), and `RNT_TAX_SOURCES` (22 rows). These tables were experimental CMS and county scraping metadata created on legacy branches, are absent from production `pdb21`, and are confirmed **OUT OF SCOPE**.

#### Critical Foreign Key Correlation & Spatial Extraction Impact
The fact that `pdb22` was loaded from an `RNT_*`-only dump had a critical impact on initial ETL discovery:
- In `RNT_PROPERTIES`, the column `PROP_ID` is a foreign key to `PR_PROPERTIES.PROP_ID`.
- `RNT_PROPERTIES` itself does **not** possess a native spatial geometry column; rather, parcel centroids and boundaries are maintained in `PR_PROPERTIES` (`GEO_LOCATION` and `GEO_COORDINATES` as Oracle `SDO_GEOMETRY`).
- When extraction queries executed in `pdb22` performed a `LEFT JOIN PR_PROPERTIES pr ON p.PROP_ID = pr.PROP_ID` to extract spatial Well-Known Text via `SDO_UTIL.TO_WKTGEOMETRY(COALESCE(pr.GEO_LOCATION, pr.GEO_COORDINATES))`, the join yielded `NULL` for every single property because `PR_PROPERTIES` had 0 rows.
- In the full production environment (`pdb21`), `PR_PROPERTIES` contains **9.2M rows**. Joining `RNT_PROPERTIES` against `PR_PROPERTIES` in `pdb21` successfully resolves the actual parcel geometries, allowing the ETL pipeline to populate PostGIS `geometry(Point, 4326)` coordinates with complete fidelity.

#### Role-Based Menu Architecture & Missing Screen Discovery
Testing of initial application generation revealed an essential architectural finding:
- The legacy application's navigation is dynamically driven by the `RNT_MENU` data model (`RNT_MENU_TABS`, `RNT_MENU_ROLES`, `RNT_MENUS`, `RNT_MENU_PAGES`, and `RNT_MENU_LINKS`).
- In the legacy PHP architecture (`code/php/index.php`, `classes/Menu.class.php`, `classes/database/rnt_menus.class.php`), these tables define the hierarchical navigation structure:
  - **Level 1 (L1)**: Top-level navigation tabs (e.g., Property, Financials, Tenants, Reports, Admin, Public).
  - **Level 2 (L2)**: Secondary feature tabs/screens (each mapping to a specific PHP script in `code/php/pages/`).
  - **Level 3 (L3)**: Property/Business Unit contextual selectors (`Menu3.class.php`) and intra-screen functional sub-tabs.
- Access to these menu items is strictly governed by `RNT_MENU_ROLES`, which maps user roles (`OWNER`, `MANAGER`, `BOOKKEEPING`, `BUYER`, `ADMIN`, etc.) to specific menu tabs.
- When a user logs in and selects a role, the system constructs a customized interface tailored to that persona:
  - A user selecting the **`OWNER`** role sees property performance, executive cashflow alerts, NOI metrics, loan financing records, and annual property summaries.
  - A user selecting the **`MANAGER`** role sees day-to-day operations: rental unit setup, lease onboarding, tenant communications/actions, vendor maintenance bills, and accounts receivable collections.
  - A user selecting the **`BOOKKEEPING`** role sees chart of accounts, manual GL journal entry, general ledger registers, trial balance period closing, and comprehensive financial statement reports.
  - A user selecting the **`BUYER`** role sees pro-forma valuation estimates, cash flow projections, rehab repair estimates, and bulk status spreadsheet tools.
  - A user selecting the **`ADMIN`** role sees user provisioning, role-to-business-unit assignments, system messages, and navigation configuration.
- Because earlier discovery mistakenly classified the `RNT_MENU` model as an "unneeded CMS" and excluded it, the generated application was missing vital operational screens and role-tailored navigation pathways that existed in `code/php/pages`.
- To restore 100% operational fidelity, the modernized application must encapsulate the full inventory of screens from `code/php/pages` and implement role-customized navigation mirroring the legacy system's role behavior.

#### Measured Production Operational Baseline (`pdb21.RNTMGR2`)
Deterministic assessment of the operational domain in production `pdb21` establishes the exact, verified data baseline:
- **Core Operational Tables**: 37 active tables (32 domain tables + 5 navigation/menu tables).
- **Total Operational Records**: **~262,000 records** (segment size < 455 MB).
- **Key Table Volumes (Exact Production Counts)**:
  - `RNT_LEDGER_ENTRIES`: 97,660 rows (Double-entry journal records)
  - `RNT_PAYMENT_ALLOCATIONS`: 58,577 rows (Payment-to-charge reconciliation links)
  - `RNT_ACCOUNTS_PAYABLE`: 29,042 rows (Vendor bills and disbursements)
  - `RNT_PT_RULES`: 21,280 rows (General Ledger posting rules per business unit)
  - `RNT_PAYMENTS`: 17,420 rows (Tenant receipts and payments)
  - `RNT_ACCOUNTS_RECEIVABLE`: 10,108 rows (Incurred rent charges and fees)
  - `RNT_ACCOUNTS`: 8,059 rows (Chart of accounts across business units)
  - `RNT_ACCOUNT_BALANCES`: 7,950 rows (Deprecated physical cache; replaced by dynamic ANSI view)
  - `RNT_PROPERTY_EXPENSES`: 4,777 rows (Property expense events)
  - `RNT_BU_SUPPLIERS`: 1,776 rows (Supplier-to-business-unit assignments)
  - `RNT_PROPERTY_UNITS`: 1,528 rows (Rentable unit inventory)
  - `RNT_TENANT`: 964 rows (Active and historical tenant profiles)
  - `RNT_AGREEMENT_ACTIONS`: 961 rows (Lease contract actions and notices)
  - `RNT_TENANCY_AGREEMENT`: 883 rows (Lease contracts)
  - `RNT_SUPPLIERS_ALL`: 827 rows (Master contractor and supplier directory)
  - `RNT_PEOPLE_BU`: 809 rows (Person-to-business-unit assignments)
  - `RNT_PROPERTIES`: 768 rows (Active managed rental properties)
  - `RNT_PROPERTY_LINKS`: 648 rows (Property document and resource links)
  - `RNT_PEOPLE`: 610 rows (Contact and individual directory)
  - `RNT_PROPERTY_ESTIMATES`: 577 rows (Property valuation estimates)
  - `RNT_PROPERTY_PHOTOS`: 529 rows (Property photo metadata and files)
  - `RNT_PROPERTY_VALUE`: 392 rows (Historical valuation records)
  - `RNT_ACCOUNT_PERIODS`: 299 rows (Accounting periods across business units)
  - `RNT_USER_ASSIGNMENTS`: 290 rows (User role assignments)
  - `RNT_BUSINESS_UNITS`: 229 rows (Operational business units / owner portfolios)
  - `RNT_EXPENSE_ITEMS`: 162 rows (Itemized AP expense lines)
  - `RNT_USERS`: 106 rows (User login accounts)
  - Navigation & Role Tables: `RNT_MENU_TABS` (~65), `RNT_MENU_ROLES` (~180), `RNT_MENUS` (~45), `RNT_MENU_PAGES` (~35), `RNT_MENU_LINKS` (~40).
  - Auxiliary Lookups: `RNT_DEFAULT_PT_RULES` (140), `RNT_LOOKUP_VALUES` (93), `RNT_DEFAULT_ACCOUNTS` (53), `RNT_PAYMENT_TYPES` (57), `RNT_ERROR_DESCRIPTION` (40), `RNT_LEADS` (38), `RNT_LOANS` (36), `RNT_SUPPLIER_TYPES` (20), `RNT_LEAD_ACTIONS` (17), `RNT_DOC_TEMPLATES` (15), `RNT_SECTION8_OFFICES_BU` (14), `RNT_USER_ROLES` (10), `RNT_SECTION8_OFFICES` (5).
- **External Geography Tables (Decoupled Reference Data)**:
  - `RNT_CITIES` (33,154 rows), `RNT_ZIPCODES` (41,754 rows), and `RNT_CITY_ZIPCODES` (41,754 rows) are external US geography reference datasets. In the modern architecture, PostGIS provides direct geospatial lookup, geocoding, and spatial containment, eliminating the need to maintain static geographic copies in the transactional property management schema.

#### Legacy Codebase Profile (`visulate` Repository)
- **Total Source Files**: 644 files (146,674 lines of code).
- **Primary Languages**: PHP (237 files, 61,486 lines), SQL/PLSQL (144 files, 49,714 lines), Smarty Templates (179 files, 17,290 lines).
- **PHP Screen Inventory (`code/php/pages/`)**: 46 distinct entry point files organizing all user-facing features across administration, accounting, leasing, property operations, and reporting.
- **Architecture**: Procedural PHP 5 scripts tightly coupled to direct OCI8 database connections, Oracle sequence `.NEXTVAL` idioms, and server-side Smarty rendering.

#### Historical Operational Cutoff & Coexistence
Due to security and maintenance hurdles with the legacy PHP 5 infrastructure, the organization migrated daily operational property management to Yardi Voyager at the beginning of 2026. However, business stakeholders strongly prefer the streamlined Visulate property management workflows and custom double-entry ledger capabilities. Historical data in Oracle is frozen and complete through **December 31, 2025**. The modernized Visulate application will operate in parallel with Yardi for a period of several months, using AI-assisted ingestion to backfill 2026–2027 transactions before executing a final operational cutover back to Visulate.

**Deterministic Discovery Baselines:**
- [codebase-inventory.md](./03-artifacts/codebase-inventory.md)
- [db-assessment-rntmgr2.md](./03-artifacts/db-assessment-rntmgr2.md)

---

### Solution
Extract the operational **Property Management** bounded context from the monolithic Oracle schema and procedural PHP codebase into an independent, modern, cloud-native web application backed by **PostgreSQL 16+ (with PostGIS)**, a modular API service layer (TypeScript or Python), and a responsive **Nuxt 3 / Vue 3 / Tailwind CSS / shadcn-vue** frontend. 

The target system enforces clean domain boundaries across 37 active operational and navigation tables, encapsulates accounting logic in a modern double-entry ledger engine, replaces static balance caches with dynamic SQL views (`v_account_period_balances`), streams historical data via a zero-dependency native Python ETL pipeline, replicates the complete screen hierarchy defined in `code/php/pages`, and enforces role-based navigation so users logging in as Owner, Manager, Bookkeeper, Buyer, or Administrator experience an interface customized precisely to their operational responsibilities.

```
               +-----------------------------------------------------+
               |                   MODERN CLIENT                     |
               |       Nuxt 3 / Vue 3 / Tailwind / shadcn-vue        |
               |   - Role Persona Switcher (Owner/Manager/Bookkeeper)|
               |   - Dynamic 3-Level Menu Navigation from Database   |
               |   - Full Screen Parity with code/php/pages/         |
               +--------------------------+--------------------------+
                                          |
                                          | HTTPS / REST / JSON
                                          v
+------------------------------------------------------------------------------------+
|                    PROPERTY MANAGEMENT MODERN SERVICE TIER                         |
|                                                                                    |
|  +---------------------+   +---------------------+   +--------------------------+  |
|  |  Properties & Units |   | Tenancy & Agreements|   | Accounting & Ledgers     |  |
|  |  Service Module     |   | Service Module      |   | Service Module           |  |
|  +---------------------+   +---------------------+   +--------------------------+  |
|                                                                                    |
|  +---------------------+   +---------------------+   +--------------------------+  |
|  | Navigation & RBAC   |   | Reporting Engine    |   | AI Assistant Engine      |  |
|  | Service Module     |   | Service Module      |   | OCR / FIFO / Copilot     |  |
|  +---------------------+   +---------------------+   +--------------------------+  |
+------------------------------------------------------------------------------------+
                                          |
                                          | PostgreSQL 16+ Pool (with PostGIS)
                                          v
               +-----------------------------------------------------+
               |              TARGET POSTGRESQL DATABASE             |
               |       37 Operational Tables (Strict FKs & Checks)   |
               |       Dynamic Dynamic Balances View (v_account_*)   |
               |       Role-Based Navigation & Menu Configuration    |
               +-----------------------------------------------------+
```

#### Scope Boundaries: In-Scope vs. Out-of-Scope

| Functional Domain / Sub-System | In-Scope | Out-of-Scope | Modern Strategy / Technical Approach |
| :--- | :---: | :---: | :--- |
| **Operational Property Management (`RNT_*`)** | **YES** | | 32 operational tables migrated to PostgreSQL 16+ with strict types, identities, and triggers. Specifically preserves the self-referencing business units hierarchy (`rnt_business_units.parent_business_id`) to power the user context model, portfolio rollups, and role inheritance. |
| **Role-Based Navigation & Menus (`RNT_MENU_*`)** | **YES** | | 5 menu tables (`rnt_menu_tabs`, `rnt_menu_roles`, `rnt_menus`, `rnt_menu_pages`, `rnt_menu_links`) migrated and seeded to dynamically drive role-based Vue Router routes, permissions, and navigation items. |
| **General Ledger & Double-Entry Accounting** | **YES** | | Dynamic balance calculations (`v_account_period_balances`), balanced ledger entries, and FIFO payment allocations. |
| **Florida Public Records (`PR_*`, `SUNBIZ_*`)** | | **YES** | Excluded from property management bounded context (~15 GB in production). Loose references via `prop_id`. |
| **MLS Listings & RETS Feeds (`MLS_*`)** | | **YES** | Excluded from property management bounded context (~3.1 GB archive). |
| **Staging-Only Metadata (`RNT_COUNTY_DESCRIPTIONS`, etc.)** | | **YES** | Auxiliary scraping tables unique to `pdb22` staging are retired. |
| **External Geographic Copies (`RNT_CITIES`, `RNT_ZIPCODES`)** | | **YES** | Static copies retired in favor of native PostGIS spatial functions and external address lookups. |
| **Multimodal AI Intake & Copilot** | **YES** | | OCR bill intake, smart payment matching, and natural language quick logging. |
| **Yardi Parallel Period Ingest (2026–2027)** | **YES** | | Automated AI ingestion tool to backfill Yardi operational activity before final cutover. |

---

### Business Need
1. **Eliminate Legacy Infrastructure Vulnerabilities**: PHP 5 and unsupported OCI8 extensions present acute security liabilities and lack vendor support.
2. **Mitigate Single-Point-of-Failure Overhead**: Running public records aggregation, MLS feed crawlers, and financial ledgers in a single Oracle instance creates severe database contention and exorbitant cloud licensing costs.
3. **Regain Operational Velocity**: Replace 179 cumbersome Smarty templates with a modern Vue 3 / Nuxt 3 single-page dashboard designed for high developer productivity and rapid feature iterations.
4. **Preserve Specialized Role Workflows**: Maintain full operational parity for each distinct user role (Owner, Manager, Bookkeeper, Buyer, Admin) without forcing all users into a generic one-size-fits-all view.
5. **Drastic Administrative Automation**: Automate repetitive monthly leasing, payment allocation, and contractor invoice processing through purpose-built AI helpers.

---

### Bug Reference
- **VIS-MIG-001**: Monolithic schema coupling between `RNT_*` operational tables and `PR_*` public record tables.
- **VIS-MIG-002**: Invalid materialized views (`RNT_TENANCY_AGREEMENT_V`, `RNT_PROP_SUMMARY_MV`) and PL/SQL package dependencies on deprecated Oracle network packages.
- **VIS-MIG-003**: Insecure plaintext credential fallbacks and MD5 password hashing in legacy connection layers.
- **VIS-MIG-004**: Credit-only account dropout bug in legacy account balance aggregation joins (remediated via unified CTE in `v_account_period_balances`).
- **VIS-MIG-005**: Null spatial geometry extraction in staging testbed (`pdb22`) due to missing `PR_PROPERTIES` data (remediated by referencing production `pdb21` with 9.2M parcel records and standardizing extraction to `COALESCE(pr.GEO_LOCATION, pr.GEO_COORDINATES)`).
- **VIS-MIG-006**: SQL injection vulnerability via string interpolation of `date_cutoff` in migration ETL scripts (remediated via parameterized bind variables `:date_cutoff` and `%s`).
- **VIS-MIG-007**: Silent historical accounts receivable record loss due to non-nullable `agreement_id` constraint and restrictive ETL filters (remediated by making `agreement_id` nullable, adding `business_id` and `tenant_id`, and removing the filter).
- **VIS-MIG-008**: Missing operational screens and broken role-based navigation caused by initial exclusion of the `RNT_MENU_*` data model (remediated by bringing menu tables into scope, seeding navigation structures, and implementing role-customized Nuxt 3 views matching all 46 PHP screens in `code/php/pages`).
- **VIS-MIG-009**: Business Unit hierarchy flattened during denormalization (`parent_business_id` dropped). In initial schema migration designs, `parent_business_id` was erroneously omitted from `rnt_business_units`, flattening the corporate entity model into isolated single-tier records. The user context model strictly relies on this self-referencing hierarchy (`parent_business_id`) to resolve portfolio ownership, cascade user access privileges from parent business units (`BUSINESS_OWNER`, `MANAGER_OWNER`, executive roles) down to child operating units, share parent-level vendor suppliers and document templates, and drive the 2-level Business Unit / Property contextual navigation picker (`Menu3`). Remediated by restoring `parent_business_id` with a self-referencing foreign key constraint (`rnt_business_units.parent_business_id REFERENCES rnt_business_units(business_id) ON DELETE SET NULL`), creating a supporting index, and updating the ETL pipeline to preserve root (`NULL`) vs. child unit relationships.

---

## Requirements

### Functional Requirements

#### 1. Customer Requirement
The modernized system must provide 100% operational feature parity with the legacy Visulate Property Management application while offering an intuitive, high-performance web experience. Key stakeholder requirements include:
- Complete portfolio visibility across business units, properties, and rental units.
- **Business Unit Hierarchy & User Context Model Parity**: Preserve the self-referencing organizational hierarchy in `rnt_business_units` (`parent_business_id` referencing parent `business_id`). The multi-tenant security architecture and user context model directly depend on this hierarchy: users assigned roles at a parent/holding portfolio level (`BUSINESS_OWNER`, `MANAGER_OWNER`, executive `OWNER`) must automatically inherit operational access to all child business units under that parent (evaluated via recursive CTE), while assignments to a specific child unit remain strictly scoped. Shared entities configured at the parent level (such as approved vendors in `rnt_bu_suppliers` and standard lease templates in `rnt_doc_templates`) must be inherited and accessible across all child business units.
- **Full Screen & Role-Based Navigation Parity**: Replicate the complete inventory of operational screens defined in `code/php/pages` (46 scripts across 6 core functional groups). The user interface must dynamically adapt when a user switches roles:
  - An **Owner** sees asset performance, cash flow trends, mortgage financing, annual property summaries, and executive alerts.
  - A **Manager** sees day-to-day property maintenance, vacancy advertising, leasing contracts, tenant actions/notices, bill approvals, and rent collections.
  - A **Bookkeeper** sees chart of accounts setup, general ledger journal entries, running balances, trial balance closing, AR aging, and comprehensive financial statements.
  - A **Buyer** sees property acquisition valuations, cash flow estimates, rehab repair models, and spreadsheet import/export pipelines.
  - An **Administrator** manages user accounts, role-to-business-unit assignments, system messages, and navigation menus.
- End-to-end leasing workflows: applicant lead capture, lease contract lifecycle, tenant communications, and Section 8 voucher tracking.
- Strict double-entry general ledger accounting compliant with standard GAAP chart-of-accounts conventions.
- Automated receivable aging, invoice generation, payment allocation (FIFO), and payable expense disbursement.
- Zero data loss and verified mathematical reconciliation of all historical transactions through December 31, 2025 across all ~262,000 operational records.
- Seamless coexistence with Yardi Voyager during the parallel-run transition, supported by automated ingestion of 2026–2027 interim activity.

#### 2. Use Cases

##### Use Case 1: Role Selection & Persona-Driven Navigation
1. **Actor**: Authenticated User (with multiple role assignments, e.g., Owner and Manager)
2. **Workflow**:
   1. User logs into the application using modernized credentials.
   2. System inspects user's assigned roles in `rnt_user_assignments` and their business unit hierarchy (`parent_business_id`). If the user is assigned at the parent portfolio level (`parent_business_id IS NULL`), the user context encompasses the master portfolio and all child operating entities (via recursive CTE traversal); if assigned at an operating unit level, the context is strictly scoped to that child business unit.
   3. If the user possesses multiple roles, system presents the Role Selection dialog (or persona selector in the app header).
   4. User selects "Property Owner".
   5. System queries the navigation model for tabs and routes permitted for `ROLE_CODE = 'OWNER'` in `rnt_menu_roles`.
   6. System renders the Owner Dashboard: Executive Alerts, 12-Month Cashflow analysis, Net Operating Income (NOI), CAP rate metrics, and Mortgage Financing portfolio.
   7. User switches role to "Property Manager"; system instantly swaps navigation to operational views: Rent Rolls, Unit Vacancy, Tenant Actions, Maintenance Payables, and AR Invoicing.

##### Use Case 2: Tenant Lease Onboarding & Rent Charge Generation
1. **Actor**: Property Manager
2. **Workflow**:
   1. Property Manager selects a vacant property unit and initiates "New Lease Agreement" (`tenant_agreements.php`).
   2. Property Manager selects or creates a Tenant record (person details, SSN/tax ID, contact info via `tenant_peoples.php`).
   3. Property Manager specifies lease parameters: agreement date, start date, end date, monthly rent amount, security deposit amount, and payment frequency.
   4. System validates dates and creates the `rnt_tenancy_agreement` record.
   5. System automatically generates initial Accounts Receivable invoice items for first month rent and security deposit.
   6. System posts corresponding debit/credit entries to the General Ledger according to default posting rules (e.g., DR 1200 Accounts Receivable / CR 4100 Rental Revenue).
   7. Property Manager verifies generated lease schedule and confirms unit status transitions from "Vacant" to "Occupied".

##### Use Case 3: Rental Unit Vacancy Marketing & Advertising
1. **Actor**: Property Manager / Leasing Agent (`ADVERTISE` role)
2. **Workflow**:
   1. User navigates to Tenancy Agreements in Advertising Mode (`tenant_agreements.php?type=advertise`).
   2. User selects an upcoming or current vacant unit.
   3. User inputs public listing headline, descriptive marketing copy, amenity tags, available date, and target monthly rent.
   4. User associates property photos from `rnt_property_photos` with display sequence.
   5. User toggles listing status to "Active"; system publishes public advertisement feed and updates unit marketing status.

##### Use Case 4: Tenant Actions, Formal Notices & Rich-Text Communications
1. **Actor**: Property Manager
2. **Workflow**:
   1. Property Manager opens Tenant Actions for an active lease (`tenant_actions.php`).
   2. Manager clicks "Create Action" and selects a document template (e.g., "3-Day Notice to Pay or Vacate", "Lease Renewal Offer", or "Annual Inspection Notice") from `rnt_doc_templates`.
   3. System populates the rich-text editor with the template and merges active tenancy fields (tenant name, property address, outstanding rent balance, current date).
   4. Manager makes custom edits, saves the action record to `rnt_agreement_actions`, and prints/downloads the rendered PDF notice.
   5. System logs the communication milestone in the tenant's permanent audit timeline.

##### Use Case 5: Payment Record Generation & FIFO Receivable Allocation
1. **Actor**: Property Manager / Bookkeeper
2. **Workflow**:
   1. At the beginning of the month, Bookkeeper navigates to Accounts Receivable (`payment_receiveable.php`) and clicks "Update Invoices".
   2. System reviews all active tenancy agreements and generates recurring scheduled rent charges.
   3. Bookkeeper logs an incoming payment ($1,450.00 via Zelle/Check) linked to a Tenant/Tenancy Agreement.
   4. System records the `rnt_payments` entry with payment date, payment type, reference number, and amount.
   5. System queries open `rnt_accounts_receivable` items for the agreement ordered by due date ascending (FIFO).
   6. System automatically suggests allocations matching the payment amount against outstanding invoices (e.g. $1,400.00 rent + $50.00 late fee). Partial payments are supported.
   7. Bookkeeper reviews and confirms allocations; system writes `rnt_payment_allocations` records.
   8. System reconciles balances: updates `amount_paid` on each invoice, transitions fully satisfied items to `PAID`, and posts matching journal entries (DR 1110 Operating Cash / CR 1200 Accounts Receivable).

##### Use Case 6: Supplier Bill Ingestion & Accounts Payable Disbursement
1. **Actor**: Property Manager / Bookkeeper
2. **Workflow**:
   1. User uploads a PDF or photographed vendor bill (e.g., plumbing repair invoice for $350.00) or enters an unscheduled bill in Accounts Payable (`payment_payable.php`).
   2. AI Multimodal Intake parses supplier name, invoice number, due date, property/unit, and line item amounts.
   3. System displays side-by-side draft verification modal. User reviews pre-populated fields and clicks "Confirm Bill".
   4. System records `rnt_accounts_payable` and `rnt_expense_items` linked to the designated `rnt_suppliers_all` vendor and property.
   5. System posts unbilled AP journal entries (DR 5200 Repairs & Maintenance / CR 2100 Accounts Payable).
   6. When payment is disbursed (check/ACH), user marks bill as paid; system updates AP record and posts disbursement journal (DR 2100 Accounts Payable / CR 1110 Operating Cash).

##### Use Case 7: General Ledger Journal Entry Posting & Double-Entry Closing
1. **Actor**: Bookkeeper / Accountant
2. **Workflow**:
   1. Bookkeeper navigates to Journal Entries (`payment_journal.php`) to record an adjusting voucher (e.g., depreciation or bank fee).
   2. Bookkeeper selects Business Unit, transaction date, and adds debit and credit line items from the Chart of Accounts (`rnt_accounts`).
   3. System validates that total debits exactly equal total credits (`debit - credit = 0.00`) and that debit account differs from credit account before persisting to `rnt_ledger_entries`.
   4. At month-end, Accountant navigates to General Ledger (`payment_ledger.php`), reviews trial balance via dynamic ANSI view `v_account_period_balances`, and executes "Close Period" to freeze period accounting.

##### Use Case 8: Property Portfolio Management, Photos & Document Vault
1. **Actor**: Property Manager / Owner
2. **Workflow**:
   1. User navigates to Property Details (`property_details.php`) and selects a property from the Business Unit / Property context selector (`Menu3`).
   2. User updates property attributes: parcel ID, square footage, property type, amenities, and rental units (`rnt_property_units`).
   3. User switches to "Photos and Documents" tab (`type=map`).
   4. User uploads high-resolution property exterior/interior photos and PDF leases/permits.
   5. System generates optimized thumbnails for web display and records metadata in `rnt_property_photos` and `rnt_property_links`.

##### Use Case 9: Property Financing, Loans & Valuation Tracking
1. **Actor**: Property Owner / Investor
2. **Workflow**:
   1. Owner opens Property Finance (`property_finance.php`) for a selected property.
   2. Owner reviews existing mortgages and credit lines (`rnt_loans`), including position (1st/2nd lien), loan amount, interest rate (fixed/ARM/interest-only), amortization term, and balloon dates.
   3. Owner logs a new mortgage refinancing or enters an updated property appraisal valuation (`rnt_property_value`).
   4. Owner reviews Property Financial Summary (`property_summary.php`) showing year-over-year revenue, operating expenses, debt service, and net equity yield.

##### Use Case 10: Property Investment Pro-Forma Estimates & Spreadsheet Pipeline
1. **Actor**: Property Acquisition Buyer / Investor (`BUYER` role)
2. **Workflow**:
   1. Buyer navigates to Buyer Home Summary (`property_home_summary-buyer.php`) or Property Estimates (`property_estimates.php`).
   2. Buyer creates an acquisition pro-forma model: target purchase price, down payment, loan terms, anticipated market rent, vacancy percentage, management fees, and replacement reserve tiers (3-year, 5-year, 12-year replacements).
   3. System calculates projected Cash Flow, Net Operating Income (NOI), and Capitalization Rate (Cap Rate).
   4. Buyer downloads estimates as an Excel spreadsheet (`save_as_spreadsheet.php`) for offline underwriting.
   5. On the Status tab, Buyer uploads an updated acquisition pipeline spreadsheet (`IS_SPREADSHEET_UPLOAD`); system parses and updates status across prospective properties.

##### Use Case 11: AI Multimodal Invoice Intake & Draft Verification
1. **Actor**: Property Manager
2. **Workflow**:
   1. User drags and drops a batch of supplier bills (PDF/JPEG) into the intake dropzone.
   2. Service invokes multimodal LLM extraction pipeline with structured JSON schema.
   3. System extracts supplier name, tax ID, invoice date, due date, line items, amounts, and detected property address.
   4. System fuzzy-matches extracted vendor name against `rnt_suppliers_all` and address against `rnt_properties`.
   5. User reviews matched records with visual confidence score badges.
   6. User clicks "Approve Batch" to generate transactional AP bills and GL ledger journals in a single atomic database transaction.

##### Use Case 12: System Administration & Role-to-Business-Unit Assignment
1. **Actor**: System Administrator (`ADMIN` role)
2. **Workflow**:
   1. Administrator accesses the Admin Console (`admin_users.php`, `admin_assignments.php`).
   2. Administrator provisions a new user account with temporary password and email.
   3. Administrator navigates to Role Assignments (`admin_assignments.php`), selects the user, and grants specific roles (`MANAGER`, `OWNER`, or `BOOKKEEPING`) scoped to designated business units (`rnt_user_assignments`).
   4. Administrator opens Menu Administration (`admin_menus.php`) to inspect or customize navigation tabs, display order, and role permissions across system routes.

##### Use Case 13: Business Unit Hierarchy & Portfolio Management
1. **Actor**: System Administrator / Business Owner (`ADMIN`, `BUSINESS_OWNER`, `MANAGER_OWNER`)
2. **Workflow**:
   1. User navigates to Business Unit Management (`admin_business_units.php` / `property_business_units.php`).
   2. System queries `rnt_business_units` using a recursive CTE to construct and render the 2-level organizational tree (Root Holding Portfolios at Level 1 -> Operating LLCs / Clusters at Level 2).
   3. Administrator creates a new child operating unit under an existing parent portfolio by selecting the parent from the dropdown, populating `parent_business_id`.
   4. Administrator navigates to User Assignments (`admin_assignments.php`) and assigns an operating manager to the child business unit, and assigns a portfolio executive to the parent business unit.
   5. System confirms that the parent-level user context automatically inherits visibility, reporting, and operational actions across all descendant child business units, while the operating manager is strictly quarantined to their assigned unit.

---

#### 3. Functionality and Feature Description

##### Current behavior
- Monolithic schema coupling `RNT_*`, `PR_*`, and `MLS_*` tables in `RNTMGR2`.
- Direct procedural PHP 5 scripts calling Oracle via `oci_parse()` and `oci_execute()`.
- Navigation structure stored in Oracle tables (`RNT_MENU_TABS`, `RNT_MENU_ROLES`, `RNT_MENUS`, `RNT_MENU_PAGES`, `RNT_MENU_LINKS`) and assembled per request by `classes/database/rnt_menus.class.php` and `classes/Menu.class.php`.
- Contextual property selection handled by `classes/Menu3.class.php` organizing properties under Business Units.
- Server-side rendering using 179 Smarty template files and procedural script dispatching in `code/php/pages/`.
- Accounting balance inquiries rely on a physical, denormalized balance cache table (`RNT_ACCOUNT_BALANCES`) populated by complex PL/SQL triggers, leading to synchronization drift.
- Synchronous outbound network requests (`UTL_HTTP`) and email dispatch (`UTL_SMTP`) executing inside database transactions.
- Security constraints rely on legacy DES/MD5 password hashes and unencrypted SSN fields.

##### New functionality
- Standalone PostgreSQL 16+ database schema encompassing 37 active operational and navigation tables with zero foreign key ties to public records.
- Modern TypeScript/Python domain service architecture providing structured, validated REST APIs with OpenAPI documentation.
- Modern Nuxt 3 / Vue 3 / Tailwind CSS / shadcn-vue frontend with client-side reactive routing and role-customized views.
- Dynamic 3-level navigation system seeded and driven by the migrated `rnt_menu_*` data model, delivering persona-specific menus for Owner, Manager, Bookkeeper, Buyer, and Admin.
- Dynamic double-entry accounting view `v_account_period_balances` replacing `RNT_ACCOUNT_BALANCES`, utilizing a unified `UNION ALL` CTE that preserves credit-only accounts without null-join dropouts.
- Automated post-ETL status and payment allocation reconciliation via `reconcile_post_etl_balances()`.
- PostGIS `geometry(Point, 4326)` spatial point mapping with automated Well-Known Text (WKT) transformation from production `PR_PROPERTIES` via `COALESCE(pr.GEO_LOCATION, pr.GEO_COORDINATES)`.
- Asynchronous email and background notification queue replacing database PL/SQL network calls.
- Pure Python streaming ETL pipeline (`python-oracledb` thin mode + `psycopg3` direct memory COPY) with dynamic sequence synchronization (`tools/migration/reset-sequences.sql`).
- Modernized security: bcrypt/Argon2 password hashing with `requires_password_reset = true` flag for migrated accounts, and column-level encryption (`pgcrypto`) for sensitive PII (SSN/Tax ID).

##### Master Screen Inventory & Functional Mapping (`code/php/pages/`)

The modernized application replicates the complete functional capabilities of all 46 legacy PHP entry point scripts in `code/php/pages/`, organized into six core functional domains:

| # | Legacy PHP Script | Screen Title & Sub-tabs | L1 Menu Category | Required Roles | Primary Entity Tables | Modern Nuxt 3 Route / Component |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **1** | `property_home_summary.php` | Property Home Summary (Dispatches to Buyer or Others) | Property | All Logged In | `rnt_business_units`, `rnt_properties`, `rnt_summary` | `/dashboard` |
| **2** | `property_home_summary-others.php` | Executive Portfolio Summary (Alerts, Cashflow, Performance) | Property | `OWNER`, `MANAGER`, `MANAGER_OWNER`, `BOOKKEEPING`, `BUSINESS_OWNER` | `rnt_business_units`, `rnt_accounts`, `rnt_ledger_entries` | `/dashboard/portfolio-summary` |
| **3** | `property_home_summary-buyer.php` | Buyer Acquisition Summary (Estimates, Pipeline Status, Spreadsheet Upload) | Property | `BUYER` | `rnt_business_units`, `rnt_properties`, `rnt_property_estimates` | `/dashboard/buyer-summary` |
| **4** | `property_details.php` | Property Specifications & Units (Details, Photos & Documents with Thumbnails) | Property | `OWNER`, `MANAGER`, `MANAGER_OWNER`, `BOOKKEEPING`, `BUYER`, `ADVERTISE` | `rnt_properties`, `rnt_property_units`, `rnt_property_photos`, `rnt_property_links` | `/properties/:id` |
| **5** | `property_summary.php` | Annual Financial Summary (Month-by-month AR/AP drill-down) | Property | `OWNER`, `MANAGER`, `MANAGER_OWNER`, `BOOKKEEPING`, `BUSINESS_OWNER` | `rnt_properties`, `rnt_accounts_receivable`, `rnt_accounts_payable` | `/properties/:id/summary` |
| **6** | `property_finance.php` | Mortgages & Financing (Loan positions, terms, ARM, valuations) | Property | `OWNER`, `MANAGER`, `MANAGER_OWNER`, `BOOKKEEPING`, `BUYER`, `BUSINESS_OWNER` | `rnt_loans`, `rnt_property_value`, `rnt_properties` | `/properties/:id/finance` |
| **7** | `property_estimates.php` | Pro-Forma Acquisition Estimates (NOI, Cap Rate, Replacement tiers) | Property | `OWNER`, `MANAGER`, `MANAGER_OWNER`, `BOOKKEEPING`, `BUYER`, `BUSINESS_OWNER` | `rnt_property_estimates`, `rnt_properties` | `/properties/:id/estimates` |
| **8** | `property_sales.php` | Market Sales & Comparable Deeds | Property | `OWNER`, `MANAGER`, `MANAGER_OWNER`, `BOOKKEEPING`, `BUYER`, `BUSINESS_OWNER` | `rnt_properties`, `rnt_business_units` | `/properties/sales-comps` |
| **9** | `property_expence.php` | Property Expense Register (Itemized property/unit expense allocations) | Property | `OWNER`, `MANAGER`, `MANAGER_OWNER`, `BOOKKEEPING`, `BUSINESS_OWNER` | `rnt_property_expenses`, `rnt_expense_items`, `rnt_accounts_payable` | `/properties/:id/expenses` |
| **10** | `property_supplier.php` | Supplier & Contractor Directory (Dispatches to Details / Find) | Property | `OWNER`, `MANAGER`, `MANAGER_OWNER`, `BOOKKEEPING`, `BUSINESS_OWNER` | `rnt_suppliers_all`, `rnt_bu_suppliers`, `rnt_supplier_types` | `/suppliers` |
| **11** | `property_supplier-supplier.php` | Supplier Profile & BU Assignments | Property | `OWNER`, `MANAGER`, `MANAGER_OWNER`, `BOOKKEEPING`, `BUSINESS_OWNER` | `rnt_suppliers_all`, `rnt_bu_suppliers` | `/suppliers/:id` |
| **12** | `property_supplier-search.php` | Search Suppliers & Contractors | Property | `OWNER`, `MANAGER`, `MANAGER_OWNER`, `BOOKKEEPING`, `BUSINESS_OWNER` | `rnt_suppliers_all` | `/suppliers/search` |
| **13** | `property_partners.php` | Business Unit Partners (Dispatches to Partner / Find) | Property | `OWNER`, `MANAGER`, `MANAGER_OWNER`, `BUSINESS_OWNER` | `rnt_people`, `rnt_people_bu`, `rnt_business_units` | `/partners` |
| **14** | `property_partners-partner.php` | Partner Profile & Equity Assignments | Property | `OWNER`, `MANAGER`, `MANAGER_OWNER`, `BUSINESS_OWNER` | `rnt_people`, `rnt_people_bu` | `/partners/:id` |
| **15** | `property_partners-search.php` | Search Partner Directory | Property | `OWNER`, `MANAGER`, `MANAGER_OWNER`, `BUSINESS_OWNER` | `rnt_people` | `/partners/search` |
| **16** | `property_section8.php` | Section 8 Housing Offices (Dispatches to Details / Find) | Property | `OWNER`, `MANAGER`, `MANAGER_OWNER`, `BOOKKEEPING`, `BUSINESS_OWNER` | `rnt_section8_offices`, `rnt_section8_offices_bu` | `/section8` |
| **17** | `property_section8-section8.php`| Section 8 Office Details & Contacts | Property | `OWNER`, `MANAGER`, `MANAGER_OWNER`, `BOOKKEEPING`, `BUSINESS_OWNER` | `rnt_section8_offices`, `rnt_section8_offices_bu` | `/section8/:id` |
| **18** | `property_section8-search.php` | Search Section 8 Offices | Property | `OWNER`, `MANAGER`, `MANAGER_OWNER`, `BOOKKEEPING`, `BUSINESS_OWNER` | `rnt_section8_offices` | `/section8/search` |
| **19** | `property_business_units.php` | Business Unit Hierarchy & Agreement Templates (CKEditor) | Property | `MANAGER_OWNER`, `BUSINESS_OWNER`, `ADMIN` | `rnt_business_units`, `rnt_doc_templates` | `/business-units` |
| **20** | `tenant_tenants.php` | Active Tenant Roster & Balances | Tenants | `OWNER`, `MANAGER`, `MANAGER_OWNER`, `BOOKKEEPING`, `BUSINESS_OWNER` | `rnt_tenant`, `rnt_people`, `rnt_section8_offices` | `/tenants` |
| **21** | `tenant_agreements.php` | Lease Contracts & Vacancy Advertising (Details vs. Advertise) | Tenants | `OWNER`, `MANAGER`, `MANAGER_OWNER`, `BOOKKEEPING`, `ADVERTISE`, `BUSINESS_OWNER` | `rnt_tenancy_agreement`, `rnt_property_units`, `rnt_tenant` | `/tenancies` |
| **22** | `tenant_actions.php` | Tenant Actions & Notice Generator (CKEditor Template Merge) | Tenants | `OWNER`, `MANAGER`, `MANAGER_OWNER`, `BOOKKEEPING`, `BUSINESS_OWNER` | `rnt_agreement_actions`, `rnt_doc_templates`, `rnt_tenancy_agreement` | `/tenancies/:id/actions` |
| **23** | `tenant_peoples.php` | Master People Directory (Dispatches to People / Find) | Tenants | `OWNER`, `MANAGER`, `MANAGER_OWNER`, `BOOKKEEPING`, `BUSINESS_OWNER` | `rnt_people`, `rnt_people_bu`, `rnt_leads`, `rnt_lead_actions` | `/people` |
| **24** | `tenant_peoples-people.php` | Person Details, SSN, Contacts & Leads | Tenants | `OWNER`, `MANAGER`, `MANAGER_OWNER`, `BOOKKEEPING`, `BUSINESS_OWNER` | `rnt_people`, `rnt_leads`, `rnt_lead_actions` | `/people/:id` |
| **25** | `tenant_peoples-search.php` | Search People by Name, Phone, Email, SSN | Tenants | `OWNER`, `MANAGER`, `MANAGER_OWNER`, `BOOKKEEPING`, `BUSINESS_OWNER` | `rnt_people` | `/people/search` |
| **26** | `payment_receiveable.php` | Accounts Receivable Hub (Scheduled Rent Roll vs. Unscheduled Charges, FIFO Allocation) | Financials | `OWNER`, `MANAGER`, `MANAGER_OWNER`, `BOOKKEEPING`, `BUYER`, `BUSINESS_OWNER` | `rnt_accounts_receivable`, `rnt_payments`, `rnt_payment_allocations` | `/accounting/receivables` |
| **27** | `payment_payable.php` | Accounts Payable Hub (Scheduled Vendor Bills vs. Unscheduled Invoices, Disbursements) | Financials | `OWNER`, `MANAGER`, `MANAGER_OWNER`, `BOOKKEEPING`, `BUYER`, `BUSINESS_OWNER` | `rnt_accounts_payable`, `rnt_expense_items`, `rnt_suppliers_all` | `/accounting/payables` |
| **28** | `payment_journal.php` | General Ledger Journal Entries (Manual DR/CR Journal Vouchers) | Financials | `OWNER`, `MANAGER`, `MANAGER_OWNER`, `BOOKKEEPING`, `BUYER`, `BUSINESS_OWNER` | `rnt_ledger_entries`, `rnt_accounts`, `rnt_business_units` | `/accounting/journal` |
| **29** | `payment_ledger.php` | General Ledger & Period Closing (Running balances, close periods, trial balance) | Financials | `OWNER`, `MANAGER`, `MANAGER_OWNER`, `BOOKKEEPING`, `BUYER`, `BUSINESS_OWNER` | `rnt_account_periods`, `rnt_ledger_entries`, `v_account_period_balances` | `/accounting/ledger` |
| **30** | `payment_accounts.php` | Chart of Accounts Administration (Account numbers, types, active flags) | Financials | `OWNER`, `MANAGER`, `MANAGER_OWNER`, `BOOKKEEPING`, `BUYER`, `BUSINESS_OWNER` | `rnt_accounts`, `rnt_business_units` | `/accounting/accounts` |
| **31** | `payment_rules.php` | Posting Rules Configuration (Mapping transaction types to DR/CR accounts) | Financials | `OWNER`, `MANAGER`, `MANAGER_OWNER`, `BOOKKEEPING`, `BUYER`, `BUSINESS_OWNER` | `rnt_pt_rules`, `rnt_accounts`, `rnt_payment_types` | `/accounting/posting-rules` |
| **32** | `payment_reports.php` | Financial Statement Suite (10 Reports: Balance Sheet, Income Statement, etc.) | Reports | `OWNER`, `MANAGER`, `MANAGER_OWNER`, `BOOKKEEPING`, `BUYER`, `BUSINESS_OWNER` | `rnt_ledger_entries`, `v_account_period_balances`, `rnt_accounts` | `/reports/financial` |
| **33** | `business_reports.php` | Business Intelligence Suite (7 Reports: Owners, Sellers, Out-of-State, etc.) | Reports | `MANAGER_OWNER`, `BUSINESS_OWNER`, `BUYER` | `rnt_properties`, `rnt_business_units` | `/reports/business` |
| **34** | `calc.php` | Financial Calculators (Cap Rate valuation estimate, Rehab repair cost estimator) | Tools | Public / All | Public reference formulas | `/tools/calculators` |
| **35** | `visulate_search.php` | Global Visulate Search (Omnipresent entity finder) | Tools | All Logged In | `rnt_properties`, `rnt_tenant`, `rnt_people` | `/search` |
| **36** | `get_spreadsheet.php` | Download Property Data Spreadsheet | Tools | `OWNER`, `MANAGER`, `BUYER` | `rnt_property_estimates`, `rnt_properties` | `/api/v1/export/spreadsheet` |
| **37** | `save_as_spreadsheet.php` | Export Estimates to Excel/CSV | Tools | `OWNER`, `MANAGER`, `BUYER` | `rnt_property_estimates` | `/api/v1/export/estimates` |
| **38** | `admin_users.php` | User Account Administration (Profiles, active flags, password resets) | Admin | `ADMIN` | `rnt_users` | `/admin/users` |
| **39** | `admin_assignments.php` | User Role & Business Unit Assignments | Admin | `ADMIN` | `rnt_user_assignments`, `rnt_user_roles`, `rnt_users`, `rnt_business_units` | `/admin/assignments` |
| **40** | `admin_business_units.php`| Administrative Business Unit Management | Admin | `ADMIN` | `rnt_business_units` | `/admin/business-units` |
| **41** | `admin_messages.php` | System Error Message Management | Admin | `ADMIN` | `rnt_error_description` | `/admin/messages` |
| **42** | `admin_menus.php` | Menu Tree & Role Navigation Configuration | Admin | `ADMIN` | `rnt_menu_tabs`, `rnt_menu_roles`, `rnt_menus` | `/admin/menus` |
| **43** | `city_data.php` | Regional Market Data Dispatcher | Content | `SITE_EDITOR`, `ADMIN` | Content tables | `/content/city-data` |
| **44** | `city_data-data.php` | Numeric Market & Demographic Indicators | Content | `SITE_EDITOR`, `ADMIN` | Content tables | `/content/city-data/metrics` |
| **45** | `city_data-description.php`| Rich-Text City Overviews (CKEditor) | Content | `SITE_EDITOR`, `ADMIN` | Content tables | `/content/city-data/descriptions` |
| **46** | `dbcontent.php` | Dynamic Page Content Renderer | Public / CMS | `PUBLIC`, `SITE_EDITOR`, `ADMIN` | `rnt_menu_pages`, `rnt_menu_links` | `/pages/:slug` |

##### Role-Based Access Control (RBAC) Matrix (10 Canonical Roles)

The modernized system strictly respects the 10 canonical roles established in `RNT_USER_ROLES` and enforced in `code/php/classes/User.class.php`:

| Functional Screen Area | `ADMIN` | `MANAGER` | `OWNER` | `MANAGER_OWNER` | `BUSINESS_OWNER` | `BOOKKEEPING` | `BUYER` | `ADVERTISE` | `SITE_EDITOR` | `PUBLIC` |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Executive Summary (`property_home_summary`)** | Full | Operations | Portfolio | Full | Executive | Full | Acquisition | None | None | None |
| **Property Details & Units (`property_details`)** | Full | Edit | View/Edit | Full | Full | View | View | View | None | View |
| **Property Finance & Loans (`property_finance`)** | Full | View | Full | Full | Full | Edit | Full | None | None | None |
| **Property Estimates & Pipeline (`property_estimates`)** | Full | View | Full | Full | Full | View | Full | None | None | None |
| **Property Expenses (`property_expence`)** | Full | Full | View | Full | Full | Full | View | None | None | None |
| **Suppliers & Vendors (`property_supplier`)** | Full | Full | View | Full | Full | Full | View | None | None | None |
| **Partners & Equity (`property_partners`)** | Full | View | Full | Full | Full | View | View | None | None | None |
| **Section 8 Offices (`property_section8`)** | Full | Full | View | Full | Full | Full | View | None | None | None |
| **BU Hierarchy & Templates (`property_business_units`)** | Full | View | View | Full | Full | View | View | None | None | None |
| **Tenant Roster (`tenant_tenants`)** | Full | Full | View | Full | Full | View | View | None | None | None |
| **Lease Agreements (`tenant_agreements`)** | Full | Full | View | Full | Full | View | None | Advertise | None | None |
| **Tenant Actions & Notices (`tenant_actions`)** | Full | Full | View | Full | Full | View | None | None | None | None |
| **People & Lead Directory (`tenant_peoples`)** | Full | Full | View | Full | Full | Full | View | View | None | None |
| **AR Billing & Collections (`payment_receiveable`)** | Full | Full | View | Full | Full | Full | View | None | None | None |
| **AP Bills & Disbursements (`payment_payable`)** | Full | Full | View | Full | Full | Full | View | None | None | None |
| **General Ledger Journal (`payment_journal`)** | Full | Edit | View | Full | Full | Full | Edit | None | None | None |
| **General Ledger & Closing (`payment_ledger`)** | Full | View | View | Full | Full | Full | View | None | None | None |
| **Chart of Accounts (`payment_accounts`)** | Full | View | View | Full | Full | Full | View | None | None | None |
| **Posting Rules (`payment_rules`)** | Full | View | View | Full | Full | Full | View | None | None | None |
| **Financial Reports (`payment_reports`)** | Full | Full | Full | Full | Full | Full | Full | None | None | None |
| **Business Intelligence Reports (`business_reports`)** | Full | None | None | Full | Full | None | Full | None | None | None |
| **Calculators & Search (`calc`, `visulate_search`)** | Full | Full | Full | Full | Full | Full | Full | Full | Full | Full |
| **User & Role Admin (`admin_users`, `admin_assignments`)** | Full | None | None | None | None | None | None | None | None | None |
| **Menu Configuration (`admin_menus`)** | Full | None | None | None | None | None | None | None | None | None |
| **Site Content & City Data (`city_data`, `dbcontent`)** | Full | None | None | None | None | None | None | None | Full | View |

##### Accounting Business Rules & Posting Rules Matrix

| Rule Code | Rule Description | Debit Account Type / Default Account | Credit Account Type / Default Account | Financial Impact |
| :--- | :--- | :--- | :--- | :--- |
| **ARS** | Accounts Receivable Scheduled (Rent Invoicing) | Accounts Receivable (`1200`) | Rental Revenue (`4100`) | Increases AR, increases revenue |
| **ARP** | Accounts Receivable Payment (Tenant Rent Payment) | Operating Bank Account (`1110`) | Accounts Receivable (`1200`) | Increases cash, decreases AR |
| **APS** | Accounts Payable Scheduled (Vendor Bill Invoiced) | Expense Account (e.g. Repairs `5200`) | Accounts Payable (`2100`) | Increases expense, increases AP |
| **APP** | Accounts Payable Payment (Disbursement to Vendor) | Accounts Payable (`2100`) | Operating Bank Account (`1110`) | Decreases AP, decreases cash |
| **DEP** | Security Deposit Received | Escrow Bank Account (`1120`) | Tenant Security Deposits Liability (`2200`) | Increases escrow cash, increases liability |
| **DPR** | Security Deposit Refund | Tenant Security Deposits Liability (`2200`) | Escrow Bank Account (`1120`) | Decreases liability, decreases escrow cash |

##### Payment Allocation & Reconciliation Rules Matrix

| Payment vs. Invoiced Amount | Status Assigned (`rnt_accounts_receivable`) | Status Assigned (`rnt_payments`) | Allocation Logic |
| :--- | :--- | :--- | :--- |
| `amount_paid == 0.00` | `OPEN` | `UNALLOCATED` | Zero allocation recorded. Incurred charge remains open. |
| `0.00 < amount_paid < amount` | `PARTIAL` | `PARTIAL` | Oldest open AR invoice partially satisfied; remainder remains `OPEN`. |
| `amount_paid == amount` | `PAID` | `ALLOCATED` | Invoice fully satisfied; balance closed out to 0.00. |
| `amount_paid > amount` (Overpayment) | `PAID` | `OVERALLOCATED` / `CREDIT` | Invoice marked `PAID`; excess unallocated amount credited to tenant deposit/advance rent. |

##### New concepts
- **Role Persona**: Tailored operational view and navigation context derived from the active `rnt_user_roles` assignment. Selecting a role dynamically adjusts the application menus and landing page to that user's specific operational needs.
- **3-Level Navigation Hierarchy**:
  - Level 1: Primary system modules (Property, Financials, Tenants, Reports, Admin, Tools).
  - Level 2: Functional pages/screens under the primary module.
  - Level 3: Contextual entity switcher (Business Unit -> Property selector via `Menu3`) or intra-page sub-tabs.
- **Business Unit Hierarchy (`rnt_business_units`)**: Multi-tenant corporate entity partition organizing properties, bank accounts, and ledgers into a self-referencing organizational tree via `parent_business_id`:
  - **Level 1 (Parent Portfolio / Holding Entity)**: Root entities (where `parent_business_id IS NULL`), representing portfolio owners, master holding companies, or umbrella investment funds.
  - **Level 2 (Child / Operating Entity)**: Individual operational business units (e.g., distinct property LLCs, commercial vs. residential divisions) linked to their parent portfolio via `parent_business_id`.
  - **Hierarchical User Context Model**: The application's security and session model is structurally coupled to this hierarchy. A user assigned a role at a parent business unit automatically inherits access across all child operating entities beneath it in the tree (resolved via PostgreSQL recursive CTE `WITH RECURSIVE`). Conversely, users assigned at a child unit are strictly sandboxed. Furthermore, vendor relationships (`rnt_bu_suppliers`) and document templates (`rnt_doc_templates`) established at the parent portfolio level are inherited by child operating units.
- **Dynamic Double-Entry Balance**: Virtual calculation of account balances derived dynamically from journal line items using `v_account_period_balances` instead of physical table triggers.
- **FIFO Allocation Engine**: First-In, First-Out reconciliation engine that attributes incoming payments to the oldest outstanding rent charges.
- **Multimodal AI Intake Draft**: Staging state for vendor bills, leases, or Yardi report records where AI-extracted fields are held for one-click human verification prior to transactional commit.
- **PostGIS EWKT (SRID 4326)**: Extended Well-Known Text coordinate standard used to represent latitude and longitude points in PostgreSQL.

---

#### 4. Preconditions and Assumptions
1. **Multi-Environment Separation**:
   - `pdb21` is the full production environment reference containing complete public records and operational data.
   - `pdb22` serves as the isolated rehearsal testbed containing the `RNT_*` dump.
   - All tools, connection profiles, and automation scripts must be parameterized and read configuration from environment variables.
2. **Zero Client Footprint ETL Architecture**:
   - Extraction and streaming to PostgreSQL must use pure Python (`python-oracledb` thin mode + `psycopg3` direct memory COPY).
   - Zero installation of proprietary Oracle Instant Client libraries, C compilers, or Perl modules (Ora2Pg).
3. **Subsystem Boundary Decoupling**:
   - The Property Management domain operates autonomously without hard foreign keys to `PR_*` or `MLS_*` tables.
   - Any external parcel references are retained as optional integer identifiers (`prop_id`).
4. **Spatial Geometry Resolution**:
   - Production spatial coordinates for `rnt_properties` are extracted by joining `RNT_PROPERTIES.PROP_ID` to `PR_PROPERTIES.PROP_ID` in `pdb21` via `SDO_UTIL.TO_WKTGEOMETRY(COALESCE(pr.GEO_LOCATION, pr.GEO_COORDINATES))`.
5. **Role-Driven Navigation Initialization**:
   - The target database seeds and maintains the `rnt_menu_*` tables (`rnt_menu_tabs`, `rnt_menu_roles`, `rnt_menus`).
   - The frontend queries the user's role assignments upon login to dynamically construct permitted routes and menu items.
6. **Historical Cutoff & Coexistence Window**:
   - Legacy Oracle data is frozen as of December 31, 2025.
   - Target application operates in parallel with Yardi Voyager during a multi-month transition.
   - Interim transactions (2026–2027) will be backfilled via the AI Yardi ingestion module.
7. **PII & Credential Modernization**:
   - Sensitive tax IDs (`ssn`) will be protected using `pgcrypto` column-level encryption or secure masking.
   - Legacy password hashes are marked with `requires_password_reset = true` to force bcrypt password reset upon first modern login.
8. **Business Unit Hierarchy & User Context Scoping**:
   - The target PostgreSQL schema preserves `parent_business_id` on `rnt_business_units` as a self-referencing foreign key with a supporting index (`idx_rnt_business_units_parent`).
   - During ETL extraction from Oracle, legacy `PARENT_BUSINESS_ID = 0` (or `-1`) values are cleanly transpiled to `NULL` to establish valid relational self-references in PostgreSQL without orphan key violations.
   - User context queries and multi-tenant scoping filters must resolve accessible business units recursively using standard ANSI/PostgreSQL CTEs (`WITH RECURSIVE`).

---

#### 5. Limitations
1. **Public Records & MLS Exclusions**: Public county records (9.2M in `PR_PROPERTIES`, 44.2M in `PR_TAXES`), corporate registries (`SUNBIZ_*`), and RETS MLS ingestion pipelines are strictly excluded from the property management database and application.
2. **Read-Only Historical Source**: The source Oracle database will be treated as read-only during migration dry runs and cutover; no write-backs or dual-writes to Oracle will be performed.
3. **Modernized Navigation Engine**: The legacy procedural PHP menu generation code (`rnt_menus.class.php`, `Menu.class.php`) is retired and replaced with a modern REST API (`/api/v1/navigation/menus`) and reactive Pinia stores in Nuxt 3, backed by the migrated `rnt_menu_*` PostgreSQL tables.
4. **Binary Photo Transition**: Existing binary images in `RNT_PROPERTY_PHOTOS` are temporarily migrated into PostgreSQL `bytea` columns with an architectural transition path to Google Drive / GCS / Local storage (`STORAGE_DRIVER=local`) URLs.

---

#### 6. Dependencies and Impact Analysis
- **Database Extensions**: PostgreSQL 16+ requires `postgis`, `pgcrypto`, and `uuid-ossp` extensions enabled.
- **Python Runtime**: Python 3.11+ runtime for migration tooling with dependencies `python-oracledb>=2.0.0`, `psycopg[binary]>=3.1.0`, and `python-dotenv>=1.0.0`.
- **Node.js Runtime**: Node.js 20+ LTS runtime for Nuxt 3 web frontend and TypeScript API services.
- **External Email & Storage Services**: Outbound emails transition from Oracle `UTL_SMTP` to modern transactional SMTP/API providers (e.g., SendGrid, AWS SES).
- **Public Records Decoupling**: Property records decouple from `PR_PROPERTIES`; search features query PostGIS coordinates rather than county GIS tables.

---

#### 7. Known issues
- **Remediated Blocker: Dynamic Balances View Credit Dropout**: Previously, months with only credit activity (common in Liability, Equity, and Revenue accounts) dropped out due to null left joins. Resolved via a unified `UNION ALL` CTE in `v_account_period_balances`.
- **Remediated Blocker: Historical AR/AP Delinquency Distortion**: Bulk streaming initially loaded open statuses with zero amounts paid. Resolved via automated post-ETL reconciliation function `reconcile_post_etl_balances()`.
- **Remediated Blocker: PostGIS EWKT SRID 4326 Mismatch**: SDO WKT lacked SRID prefixes, causing PostGIS COPY errors. Resolved by prepending `'SRID=4326;' ||`.
- **Remediated Issue: Missing Coordinate Extraction in Staging (`pdb22`)**: Staging dump lacked `PR_*` records, causing spatial extraction joins to return NULL. Resolved by confirming `pdb21` as the production reference with 9.2M `PR_PROPERTIES` records and standardizing extraction to `COALESCE(pr.GEO_LOCATION, pr.GEO_COORDINATES)`.
- **Remediated Vulnerability: SQL Injection via date_cutoff**: Parameterized with bind variables `:date_cutoff` in Oracle extraction queries and `%s` in post-ETL PostgreSQL reconciliation.
- **Remediated Security: Legacy Password Upgrade Enforcement**: In `001_initial_schema.sql` and `etl_pipeline.py`, added `requires_password_reset = true` on imported accounts to force modern credential upgrade upon initial login.
- **Remediated Issue: Historical AR Record Loss & Schema Alignment**: In `001_initial_schema.sql`, made `rnt_accounts_receivable.agreement_id` nullable, ensured `business_id` and `tenant_id` are populated, and eliminated the restrictive agreement ID filter in `etl_pipeline.py`.
- **Remediated Contract: rnt_pt_rules Alignment**: Aligned design documents and service layer to query `rnt_pt_rules` with `business_id`, `payment_type_id`, `transaction_type`, `debit_account`, and `credit_account`.
- **Remediated Constraint: Ledger Accounts Distinct Constraint**: Added `CONSTRAINT rnt_ledger_distinct_accounts CHECK (debit_account <> credit_account)` to `001_initial_schema.sql`.
- **Remediated Parity: View Definitions Alignment**: Aligned `v_ar_aging` and `v_active_tenancy_agreements` in `01-core-schema-tdd.md` with `002_views.sql` to include `business_id`.
- **Remediated Omission: Role-Based Navigation & Missing Screen Parity (VIS-MIG-008)**: Initial requirements excluded menu tables and collapsed all screens into 5 high-level views. Remediated by bringing `rnt_menu_tabs`, `rnt_menu_roles`, `rnt_menus`, `rnt_menu_pages`, and `rnt_menu_links` into scope, documenting all 46 PHP screens, and defining dynamic role-customized views.
- **Remediated Blocker: Business Unit Hierarchy Flattening & User Context Parity (VIS-MIG-009)**: Earlier denormalization drafts omitted `parent_business_id` from `rnt_business_units`, flattening portfolios into disconnected single-tier entities. This broke the user context model, preventing parent-level roles (`BUSINESS_OWNER`, `MANAGER_OWNER`) from cascading access to child business units and breaking the 2-level hierarchy in `admin_business_units.php`, `property_business_units.php`, and `Menu3.class.php`. Remediated by restoring `parent_business_id` as a self-referencing foreign key (`REFERENCES rnt_business_units(business_id) ON DELETE SET NULL`), creating index `idx_rnt_business_units_parent`, mapping Oracle `0` to `NULL` during ETL, and defining recursive CTE queries for hierarchical user context resolution.
- **Open Item: Production Endpoint Credentials**: Network peering, hostnames, and credentials for the production Oracle database endpoint (`pdb21`) must be configured in production CI/CD before cutover rehearsal.
- **Open Item: Storage Provisioning**: Google Drive or Google Cloud Storage bucket provisioned for high-resolution property photo offloading (configured via `STORAGE_DRIVER`).

---

### User Interface Requirements

1. **Design System & Aesthetics**: Nuxt 3 / Vue 3 styled with Tailwind CSS and `shadcn-vue` component primitives, adhering to clean, accessible modern enterprise dashboard standards.
2. **Dynamic 3-Level Navigation Hierarchy**:
   - **Level 1 (Main Header / App Bar)**: Module tabs customized by active role (e.g. Property, Tenants, Financials, Reports, Admin, Tools).
   - **Level 2 (Sidebar / Secondary Navigation)**: Subsystem page routes (e.g., under Property: Details, Estimates, Finance, Expenses, Summary, Business Units, Suppliers, Partners, Section 8).
   - **Level 3 (Contextual Selectors & Screen Sub-tabs)**:
     - Property & Business Unit Context Picker (`Menu3` parity): Floating or sticky hierarchy selector displaying parent holding units and nested child operating entities, allowing users to filter property dashboards across an entire parent portfolio or focus on a specific child entity.
     - Intra-screen tabs: Distinct sub-views within pages (e.g., Scheduled vs. Unscheduled in AR/AP; Alerts vs. Cashflow vs. Performance in Home Summary; Details vs. Photos/Docs in Property Details; Details vs. Advertise in Leases; Details vs. Search in Suppliers/Partners/Section 8/People).
3. **Role Persona Selector**:
   - Header dropdown allowing multi-role users to toggle active role context (Owner, Manager, Bookkeeper, Buyer, Admin).
   - Instant re-rendering of permitted navigation items and role-specific dashboard views upon role switch.
4. **Mobile Responsiveness & Field Parity**:
   - Full responsive layout with dedicated mobile drawer layouts matching the 10 legacy mobile templates:
     - `mobile-home_summary.tpl` -> Mobile Executive Dashboard
     - `mobile-page-property.tpl` -> Mobile Property Details
     - `mobile-tenant_agreements.tpl` -> Mobile Lease Viewer
     - `mobile-tenant_actions.tpl` -> Mobile Maintenance & Notice Logger
     - `mobile-receiveable.tpl` -> Mobile Rent Receipt Entry
     - `mobile-payable.tpl` -> Mobile Field Bill Logger
     - `mobile-tenant_tenants.tpl` -> Mobile Tenant Directory
     - `mobile-tenant-contact.tpl` -> Mobile Contact & Emergency Call Sheet
     - `mobile-supplier.tpl` -> Mobile Vendor Directory
     - `mobile-expence.tpl` -> Mobile Property Expense Entry
5. **Key Screen Functional Specifications**:
   - **Property Details & Photo Gallery**: Photo uploader with client-side drag-and-drop, automated thumbnail generation, caption editor, and document link attachments.
   - **Property Estimates & Valuation**: Pro-forma modeling table with real-time Cap Rate/NOI calculation, replacement reserves, and Excel spreadsheet import/export.
   - **Lease Agreement Management**: Term date validators, rent schedule generator, security deposit tracker, CKEditor rich-text template merger, and vacancy advertising listing toggle.
   - **Accounts Receivable Hub**: Batch "Update Invoices" button for scheduled monthly billing, unscheduled damage charge entry, payment receipt modal with auto-FIFO allocation preview.
   - **Accounts Payable Hub**: Vendor bill entry, itemized expense allocation to properties/units, payment disbursement check/ACH generator.
   - **General Ledger Register & Period Close**: Double-entry journal voucher modal, multi-line DR/CR balancing validator, running balance register, and period close freeze.
   - **Financial Statement Suite**: 10 interactive reporting screens with period filters, Business Unit dropdowns, and CSV/PDF export.
   - **Business Intelligence Suite**: 7 parcel and deed analysis reports for investment planning.
   - **Admin Console**: User provisioning, role-to-business-unit assignment matrix, system error message dictionary, and navigation menu hierarchy editor.
   - **AI Document Intake**: Drag-and-drop receipt/bill intake center featuring side-by-side PDF preview and extracted field verification.
   - **Conversational Command Bar**: Omnipresent quick-action assistant (`Cmd+K`) supporting natural language payment logging and inquiries.
6. **Accessibility & Compliance**: Strict adherence to WCAG 2.1 AA contrast ratios, screen reader semantics, and keyboard-first navigation shortcuts.

---

### Performance Requirements
- **Downtime Tolerance / Cutover Window**: Target operational migration duration < 30 minutes; zero downtime for end users due to the ongoing parallel operation with Yardi.
- **RPO / RTO Targets**:
  - **RPO (Recovery Point Objective)**: 0 hours (historical operational data frozen through December 31, 2025; 2026–2027 transactions backfilled via verified AI intake).
  - **RTO (Recovery Time Objective)**: < 2 hours for complete end-to-end extraction, loading, sequence synchronization, and financial reconciliation.
- **Measured Production Operational Volumes (from `pdb21` Baseline)**:
  - Source Monolithic Footprint: 147 tables, >17 GB total segment size.
  - In-Scope Operational Property Management: 37 active tables (32 domain + 5 navigation), **~262,000 records** (< 455 MB total data segment size).
- **Streaming ETL Throughput**:
  - Direct memory `psycopg3` COPY streaming achieves **15,000 to 30,000 rows/second**, streaming the entire operational dataset (~262k rows) in 15 to 25 seconds.
- **API & Query Latency Targets**:
  - Standard REST API p95 response time: < 100ms.
  - Dynamic navigation menu endpoint (`/api/v1/navigation/menus`): < 30ms (cached in Redis/memory).
  - Complex GL Trial Balance query execution (`v_account_period_balances`): < 150ms.
  - Full-text search and spatial proximity search (PostGIS GiST): < 50ms.

---

## Design

**Referenced Technical Design Documents:**
- [Technical Design Document: Core Schema & Entity Model](./02-designs/01-core-schema-tdd.md)
- [Technical Design Document: Application Services, PL/SQL Disposition & AI Helpers](./02-designs/02-application-services-tdd.md)
- [Data Migration & Cutover Plan: Oracle to PostgreSQL](./02-designs/data-migration-plan.md)
- [Self-Contained AI-Executable Implementation Plan](./02-designs/implementation-plan.md)
- [Work Package 01 Spec: Target PostgreSQL Schema & Migration Scripts](./02-designs/work-packages/wp-01-schema.md)
- [Work Package 02 Spec: Native Python Data Extraction & Streaming ETL Pipeline](./02-designs/work-packages/wp-02-data-migration.md)
- [Work Package 03 Spec: Core Property, Tenancy & Contact Backend Services](./02-designs/work-packages/wp-03-backend-domain-services.md)
- [Work Package 04 Spec: General Ledger, Billing & Double-Entry Accounting Service](./02-designs/work-packages/wp-04-accounting-ledger-engine.md)
- [Work Package 05 Spec: Document OCR, Smart Payment Allocation & Natural Language Copilot](./02-designs/work-packages/wp-05-ai-intake-copilot.md)
- [Work Package 06 Spec: Responsive Nuxt 3 / Vue 3 / shadcn-vue UI & Dashboard](./02-designs/work-packages/wp-06-web-frontend.md)
- [Work Package 07 Spec: End-to-End Financial Integrity & Data Reconciliation Suite](./02-designs/work-packages/wp-07-verification-reconciliation.md)

---

### Data Model

#### Schema Changes
The operational target schema on PostgreSQL 16+ establishes 37 cleanly decoupled tables grouped into five functional domains, completely eliminating foreign key ties to `PR_*` and `MLS_*` tables:
1. **Business Units & Security**: `rnt_business_units` (preserving self-referencing `parent_business_id BIGINT REFERENCES rnt_business_units(business_id) ON DELETE SET NULL` for hierarchical user context and portfolio rollups), `rnt_users` (with `requires_password_reset`), `rnt_user_roles`, `rnt_user_assignments`, `rnt_people`, `rnt_people_bu`.
2. **Navigation & Dynamic Menus**: `rnt_menu_tabs`, `rnt_menu_roles`, `rnt_menus`, `rnt_menu_pages`, `rnt_menu_links`.
3. **Properties & Units**: `rnt_properties` (with PostGIS `geometry(Point, 4326)`), `rnt_property_units`, `rnt_property_value`, `rnt_property_photos`, `rnt_property_expenses`, `rnt_property_estimates`, `rnt_property_links`.
4. **Tenancy & Leasing**: `rnt_tenant`, `rnt_tenancy_agreement`, `rnt_agreement_actions`, `rnt_leads`, `rnt_lead_actions`, `rnt_doc_templates`, `rnt_section8_offices`, `rnt_section8_offices_bu`.
5. **Accounting & Ledgers**: `rnt_accounts`, `rnt_account_periods`, `rnt_payment_types`, `rnt_pt_rules` (keyed by `business_id`, `payment_type_id`, and `transaction_type`), `rnt_accounts_receivable` (with `business_id`, `tenant_id`, and nullable `agreement_id`), `rnt_payments`, `rnt_payment_allocations`, `rnt_accounts_payable`, `rnt_expense_items`, `rnt_suppliers_all`, `rnt_bu_suppliers`, `rnt_ledger_entries` (enforcing distinct debit/credit accounts), `rnt_loans`.

All tables include `created_at` and `updated_at` timestamps managed via automated trigger `set_updated_at()` for optimistic concurrency. Primary keys utilize standard 64-bit integer identities (`BIGINT GENERATED BY DEFAULT AS IDENTITY`).

The legacy static table `RNT_ACCOUNT_BALANCES` is replaced by the dynamic ANSI view `v_account_period_balances` defined in `packages/database/migrations/002_views.sql`, featuring a unified `UNION ALL` CTE that correctly balances Asset, Liability, Equity, Revenue, and Expense accounts.

*For complete table DDL listings and column definitions, see [Technical Design Document: Core Schema & Entity Model](./02-designs/01-core-schema-tdd.md) and [Work Package 01 Spec](./02-designs/work-packages/wp-01-schema.md).*

#### Seed Data
Pre-configured JSON fixtures are provided in `packages/database/seeds/` to ensure immediate operational readiness:
- `default_accounts.json`: Standard Chart of Accounts containing 39 accounts across Asset (`1100`-`1200`), Liability (`2100`-`2200`), Equity (`3100`), Revenue (`4100`-`4200`), and Expense (`5100`-`6800`) categories.
- `default_pt_rules.json`: Complete posting rule matrix defining debit/credit accounts for all transaction types (`ARS`, `ARP`, `APS`, `APP`, `DEP`, `DPR`).
- `payment_types.json`: Payment type lookup definitions, depreciation schedules, and Net Operating Income (NOI) calculation flags.
- `user_roles.json`: Canonical 10 user roles (`ADMIN`, `MANAGER`, `OWNER`, `MANAGER_OWNER`, `BUSINESS_OWNER`, `BOOKKEEPING`, `BUYER`, `ADVERTISE`, `SITE_EDITOR`, `PUBLIC`).
- `navigation_menus.json`: Base navigation hierarchy, Level 1 tabs, Level 2 subtabs, route hrefs, and default role mappings derived from `RNT_MENU_TABS` and `RNT_MENU_ROLES`.

*For fixture formats and seeding scripts, see `packages/database/src/seed.ts` and [Work Package 01 Spec](./02-designs/work-packages/wp-01-schema.md).*

#### Data Upgrade
Historical data is migrated using a high-performance native Python streaming ETL pipeline (`tools/migration/etl_pipeline.py`):
1. **5-Tier Topological Streaming**: Tables are extracted from Oracle and loaded into PostgreSQL in strict dependency order (Tier 1: Foundations, Lookups & Menus -> Tier 2: Properties & Units -> Tier 3: Tenancies & Payables -> Tier 4: Receivables & Payments -> Tier 5: Ledger Entries & Allocations).
2. **Zero-Disk In-Memory COPY**: Streams records directly from `python-oracledb` cursors into `psycopg3` memory buffers (`io.StringIO`), piping into PostgreSQL `COPY FROM STDIN` with zero intermediate disk staging.
3. **Session Replication Role**: Bulk streaming temporarily disables constraint triggers (`SET session_replication_role = 'replica'`) and resets to `'origin'` upon completion.
4. **Sequence Resynchronization**: `tools/migration/reset-sequences.sql` dynamically advances all identity sequences to `COALESCE(MAX(pk), 0) + 1` across all tables.
5. **Post-ETL Balance & Status Reconciliation**: Executes `reconcile_post_etl_balances()` to calculate `amount_paid`, assign `PAID`/`PARTIAL`/`OPEN` statuses, and sync allocation links.

*For end-to-end extraction scripts, memory buffers, and runbooks, see [Data Migration & Cutover Plan](./02-designs/data-migration-plan.md) and [Work Package 02 Spec](./02-designs/work-packages/wp-02-data-migration.md).*

---

### Code

#### APIs
The application backend replaces legacy procedural PHP scripts with modular TypeScript or Python domain services exposing RESTful endpoints:
- **Navigation & RBAC Service**: Endpoints for dynamic menu construction, role permissions, and active persona configuration (`/api/v1/navigation/menus`, `/api/v1/navigation/user-menu`, `/api/v1/auth/roles`).
- **Property Management Service**: Endpoints for properties, units, valuation logs, loans, pro-forma estimates, and PostGIS proximity queries (`/api/v1/properties`, `/api/v1/properties/:id/units`, `/api/v1/properties/:id/loans`, `/api/v1/properties/:id/estimates`).
- **Tenancy & Leasing Service**: Endpoints for tenant onboarding, lease lifecycle, advertising mode, action notices, and Section 8 housing vouchers (`/api/v1/tenancies`, `/api/v1/tenants`, `/api/v1/tenancies/:id/actions`, `/api/v1/section8`).
- **Billing & Accounting Engine**: Endpoints for Accounts Receivable invoicing, payment logging, automated FIFO allocation, Accounts Payable bills, journal entries, and period closing trial balance reports (`/api/v1/accounting/ar`, `/api/v1/accounting/ap`, `/api/v1/accounting/payments`, `/api/v1/accounting/journal`, `/api/v1/accounting/trial-balance`).
- **Reporting Service**: Endpoints serving the 10 financial reports and 7 business intelligence reports (`/api/v1/reports/financial/:reportCode`, `/api/v1/reports/business/:reportCode`).
- **AI Copilot & Intake Service**: Endpoints for document OCR parsing, bank statement matching, conversational intent processing, and Yardi report ingestion (`/api/v1/ai/ocr-intake`, `/api/v1/ai/chat-transaction`).

*For API signatures, OpenAPI contracts, and auth schemas, see [Technical Design Document: Application Services](./02-designs/02-application-services-tdd.md).*

#### Non-API Code Changes

##### PL/SQL Package Disposition Strategy
The 148 legacy PL/SQL packages/bodies in `RNTMGR2` are systematically refactored or retired:

| Legacy PL/SQL Package | Lines of Code | Target Disposition | Rationale & Modern Implementation |
| :--- | ---: | :--- | :--- |
| `RNT_LEDGER_PKG` | 1,240 | **Move to Application Service** | Complex double-entry validation, journal posting, and amount lookups refactored into TypeScript Accounting Service (`wp-04`). |
| `RNT_ACCOUNTS_RECEIVABLE_PKG` | 890 | **Move to Application Service** | Rent invoicing, payment allocation, and aging logic moved to API service with explicit database transactions (`wp-04`). |
| `RNT_ACCOUNTS_PAYABLE_PKG` | 740 | **Move to Application Service** | Vendor bill management and payment disbursements implemented in TypeScript AP domain service (`wp-04`). |
| `RNT_MENU_TABS_PKG` / `RNT_MENUS_PKG` | 650 | **Move to Navigation Service** | Menu hierarchy and role access logic implemented in Navigation Service backed by PostgreSQL tables (`wp-03`). |
| `RNT_USER_MAIL_PKG` | 310 | **Move to Background Worker** | Synchronous Oracle `UTL_SMTP` calls retired in favor of asynchronous BullMQ/Celery worker with SendGrid/SES. |
| `RNT_SUMMARY_PKG` / `RNT_ACCOUNT_BALANCES_PKG` | 1,450 | **Replace with SQL ANSI View** | Physical balance cache retired; replaced with high-speed dynamic SQL view `v_account_period_balances`. |
| `MLS_*_PKG` / `PR_RETS_PKG` | 8,600 | **Retire from Scope** | MLS RETS ingestion feeds excluded from the Property Management bounded context. |
| Auto-generated CRUD packages (50+) | ~11,000 | **Retire** | Replaced with modern ORM/query builder (e.g., Prisma, Kysely, or Drizzle) in TypeScript service layer. |

##### Work Breakdown Structure (Work Packages)
The project is organized into seven modular, AI-executable work packages:
- **[wp-01-schema](./02-designs/work-packages/wp-01-schema.md)**: Target PostgreSQL Schema, PostGIS DDL, 37 Operational & Navigation Tables, Views & Seeds (`status: review`).
- **[wp-02-data-migration](./02-designs/work-packages/wp-02-data-migration.md)**: Zero-Dependency Native Python Streaming ETL Pipeline & Sequence Reset (`status: review`).
- **[wp-03-backend-domain-services](./02-designs/work-packages/wp-03-backend-domain-services.md)**: Core Property, Tenancy, Contact & Navigation Backend Services (`status: pending`).
- **[wp-04-accounting-ledger-engine](./02-designs/work-packages/wp-04-accounting-ledger-engine.md)**: General Ledger, Billing, Double-Entry Accounting & Reporting Service (`status: pending`).
- **[wp-05-ai-intake-copilot](./02-designs/work-packages/wp-05-ai-intake-copilot.md)**: Multimodal OCR Intake, Smart Payment Allocation & Yardi Ingest (`status: pending`).
- **[wp-06-web-frontend](./02-designs/work-packages/wp-06-web-frontend.md)**: Responsive Nuxt 3 / Vue 3 / shadcn-vue Web Dashboard & Role-Based Views (`status: pending`).
- **[wp-07-verification-reconciliation](./02-designs/work-packages/wp-07-verification-reconciliation.md)**: End-to-End Financial Integrity & Data Reconciliation Suite (`status: pending`).

*For execution phases, dependency graphs, and automated verification commands, see [Self-Contained Implementation Plan](./02-designs/implementation-plan.md).*

---

### User Interface
The user interface is engineered as a modern, reactive single-page application using **Nuxt 3 (Vue 3)** with **Tailwind CSS** and **shadcn-vue** components:
- Replaces 179 legacy Smarty templates and procedural PHP scripts with dynamic client-side routing and reactive Pinia state stores.
- Unified App Shell featuring responsive sidebar navigation, global tenant/property search, role persona switcher, notifications bell, and user profile avatar.
- Implements the 3-level navigation model: Level 1 top tabs, Level 2 secondary routes, and Level 3 contextual property/business-unit selector (`Menu3` parity).
- Replicates all 46 functional screens from `code/php/pages/` with interactive data tables, sorting, filtering, CSV/PDF export, and spreadsheet import/export pipelines.
- Embedded document viewer with canvas annotation for reviewing uploaded vendor bills and OCR draft matches.

*For wireframes, screen flows, and component specs, see [Technical Design Document: Application Services](./02-designs/02-application-services-tdd.md) and [Work Package 06 Spec](./02-designs/work-packages/wp-06-web-frontend.md).*

---

## Test Plans

The testing strategy spans automated unit tests, schema validation, data migration reconciliation, and end-to-end functional workflows:

### 1. Functional Acceptance Tests
- **Role-Based Navigation & Route Guards**: Verify that logging in as `OWNER`, `MANAGER`, `BOOKKEEPING`, `BUYER`, or `ADMIN` presents the exact set of permitted menu tabs and redirects unauthorized URL attempts to default landing screens (`packages/frontend/tests/navigation.test.ts`).
- **User Context Model & Business Unit Hierarchy**: Verify that a user assigned a role at a parent business unit level (`parent_business_id IS NULL`) can view, navigate, and manage properties, leases, and ledgers across all child business units; verify that a user assigned to a child unit cannot access parent or sibling business unit data (`packages/server/tests/unit/business_unit_hierarchy.test.ts`). Verify that `admin_business_units.php` and `property_business_units.php` correctly render and mutate the 2-level parent-child tree.
- **Persona Switcher**: Verify that switching role persona in the header instantly updates the sidebar navigation, dashboard widgets, and permitted action buttons without page reloads.
- **Screen Parity & Workflow Tests**:
  - Test property details update, unit addition, and photo upload with automated thumbnail creation.
  - Test lease onboarding, deposit tracking, and vacancy advertising status toggle.
  - Test tenant notice creation with rich-text CKEditor template variable interpolation.
  - Test scheduled monthly rent roll generation ("Update Invoices" button) and manual charge creation.
  - Test vendor bill entry, line-item property expense categorization, and check disbursement.
  - Test manual GL journal entry balancing enforcement (`debit == credit` and `debit_account <> credit_account`).
  - Test general ledger period closing and trial balance zero-variance verification.
  - Test financial report generation across all 10 report codes with period filtering.
  - Test spreadsheet download and bulk property status spreadsheet upload.

### 2. Schema Validation & Constraint Verification
- Automated test suite `packages/database/tests/schema_validation.test.ts` executes against target PostgreSQL instance:
  - Validates existence and column types for all 37 operational and navigation tables.
  - Confirms foreign key cascading and nullability constraints (including nullable `agreement_id` on `rnt_accounts_receivable`).
  - Verifies PostGIS extension and `geometry(Point, 4326)` column definitions.
  - Validates `requires_password_reset` column on `rnt_users` and distinct debit/credit constraint on `rnt_ledger_entries`.
  - Validates `rnt_menu_tabs`, `rnt_menu_roles`, and `rnt_menus` table structures and foreign keys.
  - Validates `set_updated_at()` trigger execution on row update.

### 3. Data Migration & Financial Reconciliation Tests
Automated cross-engine verification executed via `tools/migration/verify-reconciliation.py`:
- **Dual-Database Row Count Matching**: Exact row-count parity checks between Oracle source (`RNTMGR2`) and PostgreSQL across all 37 migrated operational and navigation tables (~262k total operational records).
- **Business Unit Hierarchy Integrity**: Verify that 100% of parent-child relationships from Oracle `RNT_BUSINESS_UNITS` are preserved in PostgreSQL `rnt_business_units`, with root records having `parent_business_id IS NULL` and child records referencing valid parent `business_id` values with zero dangling references.
- **Zero-Variance Trial Balance Reconciliation**: Executes trial balance queries on both Oracle (`RNT_LEDGER_PKG`) and PostgreSQL (`v_account_period_balances`) for all historical periods through 2025-12-31; asserts zero cent variance across debits and credits.
- **AP/AR Status Reconciliation**: Verifies that `reconcile_post_etl_balances()` leaves zero historical invoices with corrupt open status where matching allocations exist.
- **Spatial Geometry Validation**: Executes `ST_IsValid(geom)` and SRID verification (`ST_SRID(geom) = 4326`) for all migrated property points.
- **Menu Hierarchy & Role Integrity**: Asserts that every tab in `rnt_menu_tabs` with assigned roles in `rnt_menu_roles` maps to a valid route in the modernized navigation configuration.

### 4. Performance & Cutover Dry-Run Rehearsals
- **ETL Throughput Benchmark**: Automated execution of `./tools/migration/run-dryrun.sh testbed` validating completion within 30 seconds.
- **Sequence Reset Verification**: Asserts that `SELECT MAX(id) FROM table` is strictly less than `nextval(pg_get_serial_sequence('table', 'id'))` across all 37 tables.

---

- **Approval Status**: Approved — requirements updated to encapsulate full screen inventory (`code/php/pages`) and role-based navigation data model.
