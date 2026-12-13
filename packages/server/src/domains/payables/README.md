# Payables Domain (`packages/server/src/domains/payables`)

## Functional Overview

The `payables` domain module encapsulates the server-side Accounts Payable (AP) business logic for the Property Management application. It manages the lifecycle of vendor/supplier bills and outgoing payment disbursements, associating payable obligations with business units, suppliers, properties, expenses, and payment types.

To maintain financial integrity and double-entry bookkeeping consistency, `PayablesService` integrates directly with the `AccountingService` (`../accounting/accounting.service.ts`) so that bill recording and payment disbursement workflows coordinate properly with the general ledger and domain error handling.

## Files & Component Responsibilities

| File | Size | Responsibilities |
| --- | --- | --- |
| `payable.service.ts` | 8.6 KB | Defines the `PayablesService` class and its core domain data contracts (`RecordBillInput`, `DisbursePaymentInput`, `ApBillSummary`). Coordinates AP bill recording, payment disbursements, bill status tracking (`OPEN`, `PARTIAL`, `PAID`, `VOID`), balance calculations, and ledger integration via `AccountingService` and the shared database helper utilities (`IDatabasePool`, `queryMany`, `queryOne`, `queryOneOrNone`). |

### Exported Types & Interfaces (`payable.service.ts`)
- **`RecordBillInput`**: Input contract for recording a new payable bill, capturing `businessId`, optional `supplierId`, `propertyId`, `expenseId`, `invoiceNumber`, `invoiceDate`, `dueDate`, `amount`, `paymentTypeId`, and `description`.
- **`DisbursePaymentInput`**: Input contract for disbursing a payment against an existing AP record (`apId`), including `paymentDate`, `amount`, optional `disbursementMethod`, `checkNumber`, and `notes`.
- **`ApBillSummary`**: Read-model summary representing an AP bill, combining bill metadata, resolved `supplierName` and `propertyName`, total `amount`, `amountPaid`, `balanceDue`, and lifecycle `status` (`'OPEN' | 'PARTIAL' | 'PAID' | 'VOID'`).
- **`PayablesService`**: Core service class injected with `IDatabasePool` and `AccountingService`.

## Database Dependencies & Interactions

The service queries and mutates the following indexed database objects (defined in `packages/database/migrations/001_initial_schema.sql`) via parameterized queries using the shared `../../db` pool helpers:

| Database Object | Schema / Owner | Type | Usage in Module |
| --- | --- | --- | --- |
| `RNT_ACCOUNTS_PAYABLE` | `PUBLIC` | `TABLE` | Primary persistence table for accounts payable bills, invoice metadata, due dates, amounts, payment status, and links to business units, expenses, suppliers, and properties. |
| `RNT_SUPPLIERS_ALL` | `PUBLIC` | `TABLE` | Referenced to validate supplier associations and resolve `supplierName` values in AP bill summaries (`ApBillSummary`). |
| `RNT_PROPERTIES` | `PUBLIC` | `TABLE` | Referenced to validate property-level bill associations and resolve `propertyName` values in AP bill summaries (`ApBillSummary`). |

### Indirect / Collaborating Domain Dependencies
- **`AccountingService` (`../accounting/accounting.service.ts`)**: Injected into `PayablesService` to handle accounting/ledger side effects (such as posting entries via `RNT_LEDGER_ENTRIES`, `RNT_ACCOUNTS`, `RNT_ACCOUNT_PERIODS`, `RNT_PAYMENT_TYPES`, and `RNT_PT_RULES`) and to provide standardized `DomainError` validation exceptions.

## Submodules / Subdirectories

None. This directory currently contains only `payable.service.ts`.

## Maintenance & Modernization Notes

- **Legacy Parity Reference**: This TypeScript service modernizes AP workflows previously implemented in Oracle PL/SQL (`code/database/plsql/rnt_accounts_payable_pkg.sql`, `code/database/plsql/rnt_suppliers_all_pkg.sql`) and legacy PHP data-access classes (`code/php/classes/database/rnt_acc_payable.class.php`, `code/php/classes/database/rnt_supplier.class.php`). When modifying bill status transitions or disbursement rules, verify parity against those legacy packages and the ETL/data migration assumptions in `docs/projects/property-management/02-designs/data-migration-plan.md`.
- **Transactional Integrity**: Because `PayablesService` updates `RNT_ACCOUNTS_PAYABLE` while delegating general ledger postings to `AccountingService`, ensure bill creation, payment disbursement, and voiding operations execute atomically so AP balances never drift from `RNT_LEDGER_ENTRIES`.
- **Identifier & Numeric Precision**: Input DTOs accept `bigint | number | string` for database IDs while returning stringified IDs (`apId`, `businessId`) in `ApBillSummary` to avoid JavaScript precision loss on 64-bit integer keys. Keep monetary calculations (`amount`, `amountPaid`, `balanceDue`) consistent with database decimal/numeric precision to prevent rounding discrepancies when computing `PARTIAL` vs. `PAID` statuses.
- **Cross-Domain Schema Coupling**: `RNT_ACCOUNTS_PAYABLE` and `RNT_PROPERTIES` are heavily shared across billing, tenancy, contacts, properties, and ETL scripts (`tools/migration/etl_pipeline.py`). Any schema changes to these tables require coordinated updates across `packages/database/migrations/` and `packages/server/tests/test_helper.ts`.
