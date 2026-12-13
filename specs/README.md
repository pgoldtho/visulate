# `specs`

## Functional Overview

The `specs` directory serves as the central archive of functional requirements, architectural and domain specifications, financial whitepapers, data-mapping guides, documentation templates, and ad-hoc utility SQL scripts for the Visulate platform. It captures the historical design and business domain context behind Visulate's property management, rental listing, public records ingestion, and real estate investment evaluation features.

While active modernization designs live under `docs/projects/`, the artifacts in `specs` remain a valuable reference for understanding legacy Oracle data models, county public-record ETL workflows, rental advertising requirements, and real estate valuation methodologies.

---

## Files & Component Responsibilities

| File | Format | Responsibility & Description |
| :--- | :--- | :--- |
| `Amazon EC2 Environment.odt` | OpenDocument Text | Infrastructure documentation detailing the setup and configuration of the Amazon EC2 deployment environment for Visulate. |
| `NOI_Estimates.odt` | OpenDocument Text | Specification (authored 2013) outlining the methodology and tables for calculating Net Operating Income (NOI) estimates within Visulate. |
| `RatingsWhitePaper.docx` | Word (DOCX) | Whitepaper covering property or real estate investment rating methodologies. |
| `SingleFamilyRentalCMBS Evaluation.docx` | Word (DOCX) | Analytical documentation detailing evaluation criteria and methodologies for Single-Family Rental (SFR) Commercial Mortgage-Backed Securities (CMBS). |
| `advertise_properties.doc` | Word (DOC) | Internal requirements specification (Oct 2008) for extending Visulate with public rental property searches, rental unit advertising from the rental agreements screen, and required data model and website structural changes. References `RNT_PROPERTY_PHOTOS`. |
| `advertise_properties_public.doc` | Word (DOC) | Companion/externalized version of the Oct 2008 rental listings specification focusing on functional and data-entry requirements for advertising rental units via the tenant agreements screen. |
| `brevard_mapping.doc` | Word (DOC) | Operational and data-mapping guide describing how Brevard County Property Appraiser Microsoft Access (`.mdb`) exports are configured via Windows ODBC System DSNs and mapped into Visulate public records tables. |
| `kroll_multi_family.docx` | Word (DOCX) | Research/specification document covering multi-family property evaluation standards (e.g., Kroll rating agency criteria). |
| `vacancy_rate.sql` | Oracle PL/SQL | Anonymous PL/SQL block that iterates through business units, properties, property units, and tenancy agreements to print property ownership windows (`date_purchased` – `date_sold`) alongside lease date ranges (`agreement_date` – `end_date`) via `DBMS_OUTPUT.PUT_LINE` for occupancy/vacancy inspection. |
| `visulate_public_records.docx` | Word (DOCX) | Documentation covering the design, acquisition, and use of public property records data in Visulate (Word format). |
| `visulate_public_records.odt` | OpenDocument Text | OpenDocument counterpart covering Visulate's public records data architecture and usage. |
| `whitepaperTemplate.docx` | Word (DOCX) | Reusable Microsoft Word template for authoring Visulate analytical and technical whitepapers. |
| `wiki-requirements-template.txt` | Plain Text (Wiki) | Plain-text wiki markup template (`==Heading==`, `<<toc>>`) defining standard sections for feature specs: Overview, Functional/UI/Performance Requirements, Design (Data Model, Code, UI), and Test Plans. |

---

## Database Dependencies & Interactions

Files directly within `specs` reference core rental management tables in the `PUBLIC` schema (originating in Oracle and migrated into the PostgreSQL schema in `packages/database/migrations/001_initial_schema.sql`):

| Database Object | Type | Referenced By | Access Pattern & Role |
| :--- | :--- | :--- | :--- |
| `PUBLIC.RNT_BUSINESS_UNITS` | `TABLE` | `specs/vacancy_rate.sql` | **Read (`SELECT`)**: Queried in cursor `cur_business_units` (`business_id`, `business_name`) ordered by `business_name` to group properties by business entity. Used broadly across PL/SQL (`rnt_business_units_pkg.sql`, `rnt_ledger_pkg.sql`), PHP, and TypeScript (`contact.service.ts`). |
| `PUBLIC.RNT_PROPERTIES` | `TABLE` | `specs/vacancy_rate.sql` | **Read (`SELECT`)**: Queried in cursor `cur_properties` (`property_id`, `address1`, `date_purchased`, `date_sold`), filtered by `business_id` and joined to `RNT_PROPERTY_UNITS`. Central entity across legacy PL/SQL/PHP and modernized services (`property.service.ts`, `billing.service.ts`, `tenancy.service.ts`). |
| `PUBLIC.RNT_PROPERTY_UNITS` | `TABLE` | `specs/vacancy_rate.sql` | **Read (`SELECT`)**: Joined directly with `RNT_PROPERTIES` on `property_id` inside `cur_properties` to retrieve `unit_id` and `unit_name` for per-unit lease inspection. *(Direct SQL reference complementing the indexed tables.)* |
| `PUBLIC.RNT_TENANCY_AGREEMENT` | `TABLE` | `specs/vacancy_rate.sql` | **Read (`SELECT`)**: Queried in cursor `cur_agreements` (`agreement_date`, `end_date`) filtered by `unit_id` and ordered by `agreement_date` to list lease occupancy intervals per unit. |
| `PUBLIC.RNT_PROPERTY_PHOTOS` | `TABLE` | `specs/advertise_properties.doc` | **Specification Reference**: Referenced in the rental listings requirements for storing and displaying property images in public advertisements (implemented in `rnt_property_photos_pkg.sql` and `rnt_property_photos.class.php`). |

*(Note: Subdirectories also document additional schema dependencies, such as `PUBLIC.RNT_ACCOUNTS` in `specs/Bookkeeping/general_ledger.*` and `PUBLIC.RNT_EXPENSE_ITEMS` in `specs/buyer_role/property_analysis.doc`.)*

---

## Submodules / Subdirectories

- **`architecture`**: Architectural documentation and web server configuration files covering deployment topology, security, and operations.
- **`Bookkeeping`**: Legacy specification documents and diagrams detailing double-entry bookkeeping, general ledger design, and financial reporting (referencing tables such as `RNT_ACCOUNTS`).
- **`buyer_role`**: Design specifications and documentation for Visulate's "Buyer Role", covering property investment analysis, advertising, and loan workflows (referencing tables such as `RNT_EXPENSE_ITEMS`).
- **`creole`**: Core interfaces and foundational specification/reference assets for the Creole PHP database abstraction layer, defining contracts for connections, statements, result sets, and error handling.
- **`datamodel`**: Data models, Entity-Relationship diagrams (Visio, Oracle XML), and supporting documentation for county public records (Brevard, Volusia) and the rental management schema.
- **`help`**: Contains `error_code.doc`, documenting custom application error codes and descriptions for Oracle PL/SQL packages and their mapping to `RNT_ERROR_DESCRIPTION`.
- **`leads`**: UI mockups and functional requirements for lead management workflows, including finding contacts and recording new leads.
- **`training`**: Static training materials (`cfri.pptx`) with no direct code or database dependencies.
- **`UI`**: Early UI prototypes, wireframes, layout standards, and mobile requirements for the Property, Tenant, and Payment modules.
- **`Visio`**: Microsoft Visio diagrams illustrating visual specifications, ERDs, and conceptual business process models across Visulate.

---

## Maintenance & Modernization Notes

1. **Legacy Binary Document Formats**: Most specifications are stored in binary `.doc`, `.docx`, and `.odt` formats (including duplicate formats such as `visulate_public_records.docx` and `.odt`, and overlapping drafts `advertise_properties.doc` vs. `advertise_properties_public.doc`). Any specifications still actively referenced for product behavior should be migrated to version-controlled Markdown under `docs/` to enable diffing, full-text search, and automated dependency indexing.
2. **Modernizing `vacancy_rate.sql`**:
   - The script is an Oracle-specific anonymous PL/SQL block using `%type` anchored declarations, legacy comma-join syntax, nested cursor loops (N+1 query pattern), and `DBMS_OUTPUT.PUT_LINE` output without actually computing a numeric vacancy rate.
   - When migrating reporting to the PostgreSQL backend (`packages/database` / `packages/server`), replace the procedural nested loops with a single set-based SQL query or database view (leveraging `V_ACTIVE_TENANCY_AGREEMENTS` / `RNT_PROPERTY_UNITS` / `RNT_TENANCY_AGREEMENT`) that computes occupied vs. available unit-days directly.
3. **County Public Records ETL (`brevard_mapping.doc`)**: The documented Windows ODBC / MS Access (`.mdb`) manual workflow represents legacy tooling; modern ingestion pipelines should be containerized and automated using cross-platform database tooling (e.g., Python ETL scripts under `tools/`).
