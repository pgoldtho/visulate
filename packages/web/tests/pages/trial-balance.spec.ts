import { describe, it, expect } from 'vitest'

describe('General Ledger Trial Balance Parity Verification', () => {
  it('calculates zero variance between debits and credits for balanced trial balance', () => {
    const trialBalanceAccounts = [
      { accountCode: '1010', accountName: 'Operating Checking', type: 'ASSET', debit: 148000.00, credit: 0.00 },
      { accountCode: '1020', accountName: 'Tenant Deposits Escrow', type: 'ASSET', debit: 42000.00, credit: 0.00 },
      { accountCode: '1200', accountName: 'Accounts Receivable', type: 'ASSET', debit: 15400.00, credit: 0.00 },
      { accountCode: '1500', accountName: 'Real Estate Buildings', type: 'ASSET', debit: 4850000.00, credit: 0.00 },
      { accountCode: '2010', accountName: 'Accounts Payable', type: 'LIABILITY', debit: 0.00, credit: 12450.00 },
      { accountCode: '2050', accountName: 'Tenant Deposit Liability', type: 'LIABILITY', debit: 0.00, credit: 42000.00 },
      { accountCode: '2200', accountName: 'Mortgage Notes Payable', type: 'LIABILITY', debit: 0.00, credit: 2850000.00 },
      { accountCode: '3010', accountName: "Owner's Equity", type: 'EQUITY', debit: 0.00, credit: 2004950.00 },
      { accountCode: '4010', accountName: 'Gross Rental Income', type: 'REVENUE', debit: 0.00, credit: 215000.00 },
      { accountCode: '4020', accountName: 'Late Fee Revenue', type: 'REVENUE', debit: 0.00, credit: 3200.00 },
      { accountCode: '5010', accountName: 'Property Admin Fees', type: 'EXPENSE', debit: 16500.00, credit: 0.00 },
      { accountCode: '5020', accountName: 'Repairs & Maintenance', type: 'EXPENSE', debit: 24700.00, credit: 0.00 },
      { accountCode: '5030', accountName: 'Property Taxes', type: 'EXPENSE', debit: 18500.00, credit: 0.00 },
      { accountCode: '5040', accountName: 'Property Insurance', type: 'EXPENSE', debit: 12500.00, credit: 0.00 },
    ]

    const totalDebit = trialBalanceAccounts.reduce((sum, a) => sum + a.debit, 0)
    const totalCredit = trialBalanceAccounts.reduce((sum, a) => sum + a.credit, 0)
    const variance = Math.abs(totalDebit - totalCredit)

    expect(totalDebit).toBe(5127600.00)
    expect(totalCredit).toBe(5127600.00)
    expect(variance).toBeLessThanOrEqual(0.0001)
  })
})
