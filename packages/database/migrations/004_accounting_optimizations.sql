-- =============================================================================
-- Migration 004: Accounting Performance Indexes & Ledger Optimization
-- Subsystem: General Ledger, Billing & Double-Entry Accounting Service (wp-04)
-- Description: Adds covering indexes to support high-throughput FIFO payment
--              allocation, idempotent monthly rent roll generation, and fast
--              reconciliation queries across ledger journal entries.
-- =============================================================================

-- 1. Index for FIFO payment allocation: quickly locates open/partial receivables by tenant ordered by due date
CREATE INDEX IF NOT EXISTS idx_rnt_ar_tenant_status_due
ON rnt_accounts_receivable(tenant_id, status, due_date)
WHERE status IN ('OPEN', 'PARTIAL');

-- 2. Index for monthly rent roll duplicate prevention: fast lookup by lease and due date
CREATE INDEX IF NOT EXISTS idx_rnt_ar_agreement_due
ON rnt_accounts_receivable(agreement_id, due_date);

-- 3. Indexes for ledger journal reconciliation: fast lookup by source document (AR, AP, Payment Allocation)
CREATE INDEX IF NOT EXISTS idx_rnt_ledger_ar_id
ON rnt_ledger_entries(ar_id)
WHERE ar_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_rnt_ledger_ap_id
ON rnt_ledger_entries(ap_id)
WHERE ap_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_rnt_ledger_pay_alloc_id
ON rnt_ledger_entries(pay_alloc_id)
WHERE pay_alloc_id IS NOT NULL;

-- 4. Index for fast accounting period closed-status verification
CREATE INDEX IF NOT EXISTS idx_rnt_account_periods_check
ON rnt_account_periods(business_id, start_date, closed_yn);
