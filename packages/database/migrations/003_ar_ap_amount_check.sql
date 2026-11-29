-- =============================================================================
-- Migration 003: Allow Zero-Amount Charges & Bills in AR and AP
-- Subsystem: Accounting & Invoicing (rnt_accounts_receivable & rnt_accounts_payable)
-- Description: Updates check constraints on rnt_accounts_receivable and
--              rnt_accounts_payable from CHECK (amount > 0) to CHECK (amount >= 0).
--              Accommodates legitimate zero-dollar charges (such as 100% subsidized
--              Section 8 tenant portions, rent concessions, promo periods, warranty
--              repairs, and fee waivers) while strictly preventing negative values.
-- =============================================================================

ALTER TABLE rnt_accounts_receivable
    DROP CONSTRAINT IF EXISTS rnt_accounts_receivable_amount_check;

ALTER TABLE rnt_accounts_receivable
    ADD CONSTRAINT rnt_accounts_receivable_amount_check CHECK (amount >= 0);

ALTER TABLE rnt_accounts_payable
    DROP CONSTRAINT IF EXISTS rnt_accounts_payable_amount_check;

ALTER TABLE rnt_accounts_payable
    ADD CONSTRAINT rnt_accounts_payable_amount_check CHECK (amount >= 0);
