# Billing Domain (`packages/server/src/domains/billing`)

## Functional Overview

The **Billing** domain module manages accounts receivable (AR) billing workflows for property management operations in the TypeScript server application (`packages/server`). It replaces legacy PL/SQL (`rnt_accounts_receivable_pkg.sql`) and PHP (`rnt_acc_receivable.class.php`) billing logic with a structured domain service.

Based on its exported interfaces and dependencies, this module is responsible for:
- **Rent Roll Generation**: Creating monthly receivable charges (`RNT_ACCOUNTS_RECEIVABLE`) for active tenancy agreements within a business unit for a given target month, tracking newly generated charges, total billed amounts, and skipped leases (e.g., for idempotency or duplicate prevention).
- **General Ledger Integration**: Coordinating with `AccountingService` (`../accounting/accounting.service`) so generated receivables can be posted to the ledger (referenced via `ledgerId` on `GeneratedCharge`).
- **Accounts Receivable Aging Reporting**: Aggregating open receivable balances by property, unit, tenant, and due date across standard aging buckets (`CURRENT`, `1-30 DAYS`, `31-60 DAYS`, `61-90 DAYS`, `90+ DAYS`).

---

## Files & Component Responsibilities

| File | Size | Responsibility |
| --- | --- | --- |
| `billing.service.ts` | ~13.4 KB | Core billing service implementation and TypeScript domain types (`GenerateRentRollInput`, `GeneratedCharge`, `RentRollResult`, `ArAgingBucketSummary`, `ArAgingReport`). Executes parameterized SQL queries via `../../db` (`IDatabasePool`, `queryMany`, `queryOne`, `queryOneOrNone`) and integrates with `AccountingService` for accounting postings. |

### Key Domain Interfaces (`billing.service.ts`)
- `GenerateRentRollInput`: Parameters for monthly rent roll execution (`businessId`, `targetMonth` ISO date string such as `'2026-03-01'`, and optional `paymentTypeId`).
- `GeneratedCharge`: Represents a created AR charge (`arId`, `agreementId`, `tenantId`, `amount`, `status: 'OPEN' | 'PAID'`, and optional `ledgerId`).
- `RentRollResult`: Summary output of a rent roll run (`businessId`, `targetMonth`, `generatedCount`, `skippedCount`, `totalBilledAmount`, `charges`, `skippedLeaseIds`).
- `ArAgingBucketSummary` & `ArAgingReport`: Structured aging breakdown by bucket along with itemized AR records containing property, unit, tenant, and due date metadata.

---

## Database Dependencies & Interactions

`billing.service.ts` interacts directly with 7 tables in the `PUBLIC` schema via the database pool utilities in `packages/server/src/db`:

| Database Object | Schema / Type | Role in Billing Domain | Shared Across Server Domains |
| --- | --- | --- | --- |
| `RNT_ACCOUNTS_RECEIVABLE` | `PUBLIC` / `TABLE` | Primary transactional table where generated rent/billing charges are stored and queried for aging balances and open/paid status. | `payments/payment.service.ts` |
| `RNT_TENANCY_AGREEMENT` | `PUBLIC` / `TABLE` | Source of active lease terms and agreement identifiers used to determine which tenancies are eligible for rent roll generation and to link AR items to leases. | `payments/payment.service.ts`, `tenancy/tenancy.service.ts` |
| `RNT_TENANT` | `PUBLIC` / `TABLE` | Links tenancy agreements and AR charges to tenant records. | `contacts/contact.service.ts`, `payments/payment.service.ts`, `tenancy/tenancy.service.ts` |
| `RNT_PEOPLE` | `PUBLIC` / `TABLE` | Provides tenant person details (such as `tenantName`) for AR aging reports and billing records. | `contacts/contact.service.ts` |
| `RNT_PROPERTY_UNITS` | `PUBLIC` / `TABLE` | Resolves unit-level details (`unitName`) associated with tenancy agreements and receivables. | `payments/payment.service.ts`, `properties/property.service.ts`, `tenancy/tenancy.service.ts` |
| `RNT_PROPERTIES` | `PUBLIC` / `TABLE` | Scopes leases and receivables to properties (`propertyName`) and business units (`businessId`). | `contacts/contact.service.ts`, `payables/payable.service.ts`, `properties/property.service.ts`, `tenancy/tenancy.service.ts` |
| `RNT_PAYMENT_TYPES` | `PUBLIC` / `TABLE` | Resolves charge/payment type classifications (e.g., default rent payment type or caller-supplied `paymentTypeId`) for billing and downstream accounting rules. | `accounting/accounting.service.ts` |

*Note: Indirectly, via `AccountingService`, rent roll generation also interacts with accounting tables such as `RNT_LEDGER_ENTRIES`, `RNT_ACCOUNTS`, `RNT_ACCOUNT_PERIODS`, and `RNT_PT_RULES` when posting ledger entries.*

---

## Submodules / Subdirectories

None. This directory currently contains only `billing.service.ts`.

---

## Maintenance & Modernization Notes

- **Alignment with Database Views**: The schema defines a `PUBLIC.V_AR_AGING` view (`packages/database/migrations/002_views.sql`), while `billing.service.ts` currently queries the underlying base tables (`RNT_ACCOUNTS_RECEIVABLE`, `RNT_TENANCY_AGREEMENT`, `RNT_PROPERTY_UNITS`, `RNT_PROPERTIES`, `RNT_TENANT`, `RNT_PEOPLE`) directly. When refactoring aging queries, evaluate whether to standardize on `V_AR_AGING` or keep aging bucket calculations in SQL/service logic to avoid drift between reporting definitions.
- **Transactional Integrity with Accounting**: Because rent roll generation creates records in `RNT_ACCOUNTS_RECEIVABLE` and links them to ledger postings via `AccountingService` (`ledgerId`), ensure AR inserts and corresponding ledger entries execute within a single database transaction so partial failures do not leave unposted receivables or orphaned ledger entries.
- **Idempotency & Concurrency**: Rent roll execution explicitly tracks `skippedCount` and `skippedLeaseIds`. Preserve duplicate-charge checks (and consider database-level uniqueness or row-level locking on `RNT_TENANCY_AGREEMENT` / `RNT_ACCOUNTS_RECEIVABLE`) when modernizing batch billing to prevent double-billing under concurrent requests.
- **Identifier Type Consistency**: Interfaces currently mix `bigint`, `number`, and `string` across inputs (`bigint | number | string`), generated charge records (`bigint`), and report DTOs (`string`). Keep serialization consistent (especially for JSON API responses where `bigint` requires string conversion).
- **Cross-Domain Coordination**: Changes to `RNT_ACCOUNTS_RECEIVABLE` status semantics or payment type handling must be coordinated with `packages/server/src/domains/payments/payment.service.ts` (payment allocation against AR) and `packages/server/src/domains/accounting/accounting.service.ts`, as well as legacy parity tests (`packages/server/tests/test_helper.ts`) and migration scripts (`tools/migration/etl_pipeline.py`).
