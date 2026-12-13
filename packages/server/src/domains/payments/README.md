# Payments Domain (`packages/server/src/domains/payments`)

## Functional Overview

The `payments` domain module encapsulates the server-side business logic for recording tenant payments and allocating collected funds against open accounts receivable (AR) obligations. It serves as the TypeScript/Node.js modernization counterpart to legacy Oracle PL/SQL payment and allocation packages (such as `rnt_payments_pkg.sql` and `rnt_payment_allocations_pkg.sql`).

This domain works in coordination with `AccountingService` (`../accounting/accounting.service`) to ensure that payment collection and FIFO (First-In, First-Out) receivable allocation remain consistent with general ledger posting and domain validation rules.

---

## Files & Component Responsibilities

| File | Description |
| :--- | :--- |
| `payment.service.ts` | Implements `PaymentService` and its supporting domain types (`PaymentMethod`, `RecordPaymentInput`, `PaymentAllocationItem`, `PaymentAllocationResult`). Handles input validation (e.g., positive payment amounts and date normalization), records tenant payments via the database pool (`../../db`), supports optional automated FIFO allocation against open receivables (`autoAllocate`, defaulting to `true`), updates receivable statuses (`OPEN`, `PARTIAL`, `PAID`), and delegates accounting/ledger interactions to `AccountingService`. |

### Key Exports (`payment.service.ts`)
- **`PaymentMethod`**: Supported payment channels (`CHECK`, `CASH`, `ACH`, `ZELLE`, `WIRE`, `CREDIT_CARD`, `OTHER`).
- **`RecordPaymentInput`**: Input contract for recording a payment (`tenantId`, `paymentDate`, `amount`, `paymentMethod`, optional `referenceNumber`, `notes`, and `autoAllocate`).
- **`PaymentAllocationItem` & `PaymentAllocationResult`**: Structured results describing individual AR allocations (`payAllocId`, `arId`, `allocatedAmount`, `newArStatus`), total allocated amount, and any remaining unallocated balance.
- **`PaymentService`**: Primary domain service initialized with `IDatabasePool` and `AccountingService`.

---

## Database Dependencies & Interactions

`payment.service.ts` interacts directly with the following indexed database tables (defined in `packages/database/migrations/001_initial_schema.sql`) using parameterized SQL helpers (`queryMany`, `queryOne`, `queryOneOrNone`, and `QueryExecutor`) from `../../db`:

| Database Object | Type | Schema / Owner | Role in `payments` Domain | Related Domain Services |
| :--- | :--- | :--- | :--- | :--- |
| `RNT_PAYMENTS` | `TABLE` | `PUBLIC` | Stores recorded payment headers (amount, date, payment method, reference/notes, and tenant association). | `ai/transaction_copilot.service.ts` |
| `RNT_PAYMENT_ALLOCATIONS` | `TABLE` | `PUBLIC` | Stores junction/allocation records linking collected payments in `RNT_PAYMENTS` to specific charges in `RNT_ACCOUNTS_RECEIVABLE`. | *(Primary owner in server domain layer)* |
| `RNT_ACCOUNTS_RECEIVABLE` | `TABLE` | `PUBLIC` | Queried for open/partially paid tenant receivables during FIFO allocation and updated as balances transition across `OPEN`, `PARTIAL`, and `PAID` states. | `billing/billing.service.ts` |
| `RNT_TENANT` | `TABLE` | `PUBLIC` | Validates tenant context and resolves tenant-to-agreement relationships for payment attribution and receivable lookup. | `billing/billing.service.ts`, `contacts/contact.service.ts`, `tenancy/tenancy.service.ts` |
| `RNT_TENANCY_AGREEMENT` | `TABLE` | `PUBLIC` | Links tenants, leased units, and receivable records when resolving eligible AR items and property/unit context for allocations. | `billing/billing.service.ts`, `tenancy/tenancy.service.ts` |
| `RNT_PROPERTY_UNITS` | `TABLE` | `PUBLIC` | Provides unit-level property context tied to tenancy agreements and receivables during payment processing and accounting handoff. | `billing/billing.service.ts`, `properties/property.service.ts`, `tenancy/tenancy.service.ts` |

### Indirect / Cross-Domain Database Interactions
Through its injected dependency on `AccountingService`, payment recording and allocation may also trigger downstream writes or lookups against general ledger tables (`RNT_LEDGER_ENTRIES`, `RNT_ACCOUNTS`, `RNT_ACCOUNT_PERIODS`, `RNT_PT_RULES`, and `RNT_PAYMENT_TYPES`).

---

## Submodules / Subdirectories

This directory contains no subdirectories.

---

## Maintenance & Modernization Notes

- **Transactional Atomicity**: Recording a payment (`RNT_PAYMENTS`), creating allocation rows (`RNT_PAYMENT_ALLOCATIONS`), updating receivable states (`RNT_ACCOUNTS_RECEIVABLE`), and posting corresponding ledger entries via `AccountingService` must execute within a single database transaction (`QueryExecutor`) to prevent partial writes or balance drift.
- **Legacy Parity**: When modifying FIFO allocation logic or partial-payment rules, verify behavioral alignment with the legacy PL/SQL implementations (`code/database/plsql/rnt_payments_pkg.sql`, `rnt_payment_allocations_pkg.sql`, `rnt_accounts_receivable_pkg.sql`, and `rnt_ledger_pkg.sql`) as well as the design specifications in `docs/projects/property-management/02-designs/02-application-services-tdd.md`.
- **Cross-Module Impact**: Changes to payment or allocation status conventions affect `packages/server/src/ai/transaction_copilot.service.ts` (which queries `RNT_PAYMENTS`), `packages/server/src/domains/billing/billing.service.ts` (which shares `RNT_ACCOUNTS_RECEIVABLE`), database reporting views (`packages/database/migrations/002_views.sql`, such as `V_AR_AGING`), and the data migration pipeline (`tools/migration/etl_pipeline.py`).
- **Numeric Precision & Identifier Types**: Payment identifiers use `bigint` while monetary inputs use JavaScript `number`; ensure currency rounding and `bigint` serialization are handled consistently when refactoring queries or exposing service outputs over HTTP/JSON APIs.
