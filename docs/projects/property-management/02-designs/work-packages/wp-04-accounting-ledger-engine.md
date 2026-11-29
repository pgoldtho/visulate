---
id: wp-04-accounting-ledger-engine
title: "Work Package 04: General Ledger, Billing & Double-Entry Accounting Service"
status: review
phase: implementation
slug: property-management
target_repo: visulate
branch: feat/wp-04-accounting-ledger-engine
design_doc: docs/projects/property-management/02-designs/02-application-services-tdd.md
dependencies:
  - wp-01-schema
  - wp-03-backend-domain-services
scope:
  - accounting
  - ledger
  - billing
  - plsql-disposition
---

# Work Package 04: General Ledger, Billing & Double-Entry Accounting Service

## 1. Objective & Deliverables Overview
Deconstruct and replace legacy Oracle PL/SQL packages `RNT_LEDGER_PKG` (1,187 LOC), `RNT_ACCOUNTS_RECEIVABLE_PKG` (1,070 LOC), and `RNT_PAYMENTS_PKG` (420 LOC). Implement the TypeScript double-entry accounting engine, monthly rent roll generator, payment allocation FIFO engine, and accounts payable bill manager.

### Key Target Files Created:
1. `packages/database/migrations/004_accounting_optimizations.sql`: Covering performance indexes for FIFO payment allocation, rent roll duplicate prevention, and ledger reconciliation.
2. `packages/database/tests/schema_validation.test.ts`: Updated schema test suite asserting migration 004 index definitions.
3. `packages/server/src/domains/accounting/accounting.service.ts`: Atomic journal entries, debit/credit distinctness validation, period closure checks, trial balance calculation, and property P&L.
4. `packages/server/src/domains/billing/billing.service.ts`: Monthly rent roll batching with idempotency duplicate prevention, zero-dollar subsidized Section 8 lease support, late fee assessment, and AR aging buckets.
5. `packages/server/src/domains/payments/payment.service.ts`: Payment recording and FIFO allocation against open AR records with row-locking (`FOR UPDATE`) and matching ARP ledger postings.
6. `packages/server/src/domains/payables/payable.service.ts`: Supplier invoice recording (APS) and contractor disbursement tracking (APP).
7. `packages/server/src/api/routes/accounting.router.ts`: REST endpoints for ledger journals, trial balance, AR/AP operations, and payments.
8. `packages/server/src/app.ts`: Express application router integration mounting `/api/v1/ledger`, `/api/v1/billing`, `/api/v1/payments`, and `/api/v1/payables`.
9. `packages/server/tests/accounting_engine.test.ts`: Automated financial integrity, double-entry balancing, rent roll idempotency, and FIFO allocation test suite.
10. `packages/server/tests/test_helper.ts`: In-memory `MockDatabasePool` extended with accounting fixtures, posting rules, and queries.
11. `packages/server/tests/run_tests.ts`: Unified runner loading accounting test suite and supporting `--grep` CLI filtering.

---

## 2. PL/SQL Package Deconstruction & Rules
- **`RNT_LEDGER_PKG`**:
  - Legacy `GEN_LEDGER_ENTRY` queried `RNT_PT_RULES` for debit and credit account IDs and inserted into `RNT_LEDGER_ENTRIES`.
  - Target: `AccountingService.recordJournalEntry()` validates `debitAccount != creditAccount`, amount > 0, checks that accounting period is not closed, and commits inside an atomic transaction.
- **`RNT_ACCOUNTS_RECEIVABLE_PKG`**:
  - Legacy generated monthly rent charges for all active leases.
  - Target: `BillingService.generateMonthlyRentRoll(businessId, targetMonth)` queries active leases, checks for existing charges to guarantee idempotency, supports zero-dollar subsidized Section 8 tenant portions, generates `rnt_accounts_receivable` entries, and creates matching ARS ledger entries.
- **`RNT_PAYMENTS_PKG`**:
  - Legacy allocated payment against open AR charges.
  - Target: `PaymentService.allocatePayment()` locks the payment and matching open AR rows (`SELECT ... FOR UPDATE`), allocates payment amounts in strict FIFO order of due date, updates `ar.amount_paid` and `ar.status` (`OPEN`, `PARTIAL`, `PAID`), and logs `rnt_payment_allocations` records and ARP ledger entries.
- **`RNT_ACCOUNTS_PAYABLE_PKG`**:
  - Legacy recorded supplier bills and disbursements.
  - Target: `PayablesService.recordBill()` (APS) and `PayablesService.disbursePayment()` (APP) manage supplier obligations and payment disbursements.

---

## 3. Core Implementation Contracts & Logic

### 3.1 Accounting Service Contract
```typescript
export interface JournalEntryInput {
  businessId: bigint | number | string;
  entryDate: Date | string;
  description: string;
  amount: number;
  paymentTypeId: bigint | number | string;
  transactionType: 'APS' | 'APP' | 'ARS' | 'ARP' | 'DEP';
  propertyId?: bigint | number | string;
  arId?: bigint | number | string;
  apId?: bigint | number | string;
  payAllocId?: bigint | number | string;
  overrideDebitAccount?: bigint | number | string;
  overrideCreditAccount?: bigint | number | string;
}

export interface PaymentAllocationResult {
  paymentId: bigint;
  allocatedAmount: number;
  remainingUnallocated: number;
  allocations: Array<{
    payAllocId: bigint;
    arId: bigint;
    allocatedAmount: number;
    newArStatus: 'OPEN' | 'PARTIAL' | 'PAID';
  }>;
}
```

### 3.2 Trial Balance Invariant
```sql
-- Trial balance must evaluate to exactly 0.00 across all accounts
WITH debits AS (
  SELECT debit_account AS account_id, SUM(amount) AS sum_debit
  FROM rnt_ledger_entries
  WHERE business_id = :businessId
  GROUP BY debit_account
),
credits AS (
  SELECT credit_account AS account_id, SUM(amount) AS sum_credit
  FROM rnt_ledger_entries
  WHERE business_id = :businessId
  GROUP BY credit_account
)
SELECT 
  a.account_id,
  a.account_number,
  a.account_name,
  a.account_type,
  COALESCE(d.sum_debit, 0.00) AS total_debit,
  COALESCE(c.sum_credit, 0.00) AS total_credit
FROM rnt_accounts a
LEFT JOIN debits d ON a.account_id = d.account_id
LEFT JOIN credits c ON a.account_id = c.account_id
WHERE a.business_id = :businessId
ORDER BY a.account_number ASC;
```

---

## 4. Acceptance Criteria & Automated Verification Commands
1. [x] Double-entry engine rejects unbalanced postings or postings where `debit_account == credit_account`.
2. [x] Payment allocation correctly handles partial payments, full payments, and multi-invoice allocations.
3. [x] Monthly rent roll batching creates exact AR charges without duplicate entries for the same month.
4. [x] Automated test suite execution:
   ```bash
   npm --prefix packages/server test -- --grep "Accounting|Billing|Payment"
   ```
