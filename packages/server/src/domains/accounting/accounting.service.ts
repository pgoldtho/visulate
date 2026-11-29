import { IDatabasePool, QueryExecutor, queryMany, queryOne, queryOneOrNone } from '../../db';
import { DomainError, PeriodClosedError, RuleNotFoundError } from '../../errors';

export { DomainError, PeriodClosedError, RuleNotFoundError };

export type TransactionType = 'APS' | 'APP' | 'ARS' | 'ARP' | 'DEP';

export interface JournalEntryInput {
  businessId: bigint | number | string;
  entryDate: Date | string;
  description: string;
  amount: number;
  paymentTypeId: bigint | number | string;
  transactionType: TransactionType;
  propertyId?: bigint | number | string;
  arId?: bigint | number | string;
  apId?: bigint | number | string;
  payAllocId?: bigint | number | string;
  overrideDebitAccount?: bigint | number | string;
  overrideCreditAccount?: bigint | number | string;
}

export interface PostingRule {
  rule_id?: string;
  business_id: string;
  payment_type_id: string;
  transaction_type: TransactionType;
  debit_account: string;
  credit_account: string;
}

export interface TrialBalanceAccount {
  accountId: string;
  accountNumber: string;
  accountName: string;
  accountType: 'ASSET' | 'LIABILITY' | 'EQUITY' | 'REVENUE' | 'EXPENSE';
  totalDebit: number;
  totalCredit: number;
  netBalance: number;
}

export interface TrialBalanceReport {
  businessId: string;
  periodMonth?: string;
  accounts: TrialBalanceAccount[];
  totalDebits: number;
  totalCredits: number;
  difference: number;
  isBalanced: boolean;
}

export interface PropertyProfitAndLoss {
  propertyId: string;
  startDate?: string;
  endDate?: string;
  totalRevenue: number;
  totalExpense: number;
  netOperatingIncome: number;
  revenueDetails: Array<{ category: string; amount: number }>;
  expenseDetails: Array<{ category: string; amount: number }>;
}

export class AccountingService {
  constructor(private pool: IDatabasePool) {}

  /**
   * Verifies if an accounting period for a given date is closed.
   */
  async checkPeriodOpen(client: QueryExecutor, businessId: bigint | number | string, entryDate: string | Date): Promise<void> {
    const formattedDate = entryDate instanceof Date ? entryDate.toISOString().slice(0, 10) : entryDate;

    const closedPeriod = await queryOneOrNone<{ period_id: string }>(
      client,
      `SELECT period_id 
       FROM rnt_account_periods 
       WHERE business_id = $1 
         AND start_date <= $2::DATE 
         AND (end_date IS NULL OR end_date >= $2::DATE) 
         AND closed_yn = 'Y' 
       LIMIT 1`,
      [businessId.toString(), formattedDate]
    );

    if (closedPeriod) {
      throw new PeriodClosedError(`Accounting period containing ${formattedDate} is closed for business unit ${businessId}`);
    }
  }

  /**
   * Atomic double-entry ledger posting deconstructing legacy RNT_LEDGER_PKG.GEN_LEDGER_ENTRY.
   * Enforces:
   * 1. Amount must be positive (> 0.00).
   * 2. Active rule lookup or validated debit/credit accounts.
   * 3. Debit account must be distinct from credit account.
   * 4. Accounting period must not be closed.
   */
  async recordJournalEntry(clientOrPool: QueryExecutor, entry: JournalEntryInput): Promise<bigint> {
    // 1. Invariant: Amount must be positive
    const amount = Number(entry.amount);
    if (isNaN(amount) || amount <= 0) {
      throw new DomainError(`Ledger entry amount must be strictly greater than 0.00 (received: ${entry.amount})`);
    }

    const formattedDate = entry.entryDate instanceof Date ? entry.entryDate.toISOString().slice(0, 10) : entry.entryDate;

    // 2. Closed Period Check
    await this.checkPeriodOpen(clientOrPool, entry.businessId, formattedDate);

    // 3. Resolve Debit & Credit Accounts
    let debitAccount = entry.overrideDebitAccount ? entry.overrideDebitAccount.toString() : null;
    let creditAccount = entry.overrideCreditAccount ? entry.overrideCreditAccount.toString() : null;

    if (!debitAccount || !creditAccount) {
      const rule = await queryOneOrNone<PostingRule>(
        clientOrPool,
        `SELECT debit_account, credit_account 
         FROM rnt_pt_rules 
         WHERE business_id = $1 
           AND payment_type_id = $2 
           AND transaction_type = $3`,
        [entry.businessId.toString(), entry.paymentTypeId.toString(), entry.transactionType]
      );

      if (!rule) {
        throw new RuleNotFoundError(
          `No posting rule found for business unit ${entry.businessId}, payment type ${entry.paymentTypeId}, transaction type ${entry.transactionType}`
        );
      }

      debitAccount = rule.debit_account.toString();
      creditAccount = rule.credit_account.toString();
    }

    // 4. Invariant: Distinct Accounts
    if (debitAccount === creditAccount) {
      throw new DomainError(`Debit account (${debitAccount}) and Credit account (${creditAccount}) must be distinct`);
    }

    // 5. Insert General Ledger record
    const result = await queryOne<{ ledger_id: string }>(
      clientOrPool,
      `INSERT INTO rnt_ledger_entries (
        business_id, entry_date, description, debit_account, credit_account,
        amount, payment_type_id, property_id, ar_id, ap_id, pay_alloc_id
      ) VALUES ($1, $2::DATE, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      RETURNING ledger_id`,
      [
        entry.businessId.toString(),
        formattedDate,
        entry.description,
        debitAccount,
        creditAccount,
        amount.toFixed(2),
        entry.paymentTypeId ? entry.paymentTypeId.toString() : null,
        entry.propertyId ? entry.propertyId.toString() : null,
        entry.arId ? entry.arId.toString() : null,
        entry.apId ? entry.apId.toString() : null,
        entry.payAllocId ? entry.payAllocId.toString() : null,
      ]
    );

    return BigInt(result.ledger_id);
  }

  /**
   * Calculates the trial balance across all accounts for a business unit.
   * Asserts the fundamental accounting invariant: Total Debits == Total Credits (difference == 0.00).
   */
  async calculateTrialBalance(businessId: bigint | number | string, periodMonth?: string): Promise<TrialBalanceReport> {
    const rawAccounts = await queryMany<{
      account_id: string;
      account_number: string;
      account_name: string;
      account_type: 'ASSET' | 'LIABILITY' | 'EQUITY' | 'REVENUE' | 'EXPENSE';
      total_debit: string;
      total_credit: string;
    }>(
      this.pool,
      `WITH debits AS (
        SELECT debit_account AS account_id, SUM(amount) AS sum_debit
        FROM rnt_ledger_entries
        WHERE business_id = $1
          AND ($2::DATE IS NULL OR DATE_TRUNC('month', entry_date) = DATE_TRUNC('month', $2::DATE))
        GROUP BY debit_account
      ),
      credits AS (
        SELECT credit_account AS account_id, SUM(amount) AS sum_credit
        FROM rnt_ledger_entries
        WHERE business_id = $1
          AND ($2::DATE IS NULL OR DATE_TRUNC('month', entry_date) = DATE_TRUNC('month', $2::DATE))
        GROUP BY credit_account
      )
      SELECT 
        a.account_id,
        a.account_number,
        a.account_name,
        a.account_type,
        COALESCE(d.sum_debit, 0.00)::NUMERIC(12, 2) AS total_debit,
        COALESCE(c.sum_credit, 0.00)::NUMERIC(12, 2) AS total_credit
      FROM rnt_accounts a
      LEFT JOIN debits d ON a.account_id = d.account_id
      LEFT JOIN credits c ON a.account_id = c.account_id
      WHERE a.business_id = $1
      ORDER BY a.account_number ASC`,
      [businessId.toString(), periodMonth ? periodMonth : null]
    );

    let totalDebits = 0;
    let totalCredits = 0;

    const accounts: TrialBalanceAccount[] = rawAccounts.map((row) => {
      const debit = parseFloat(row.total_debit) || 0;
      const credit = parseFloat(row.total_credit) || 0;
      totalDebits += debit;
      totalCredits += credit;

      // Calculate net balance according to standard normal balance side
      const netBalance =
        row.account_type === 'ASSET' || row.account_type === 'EXPENSE'
          ? Math.round((debit - credit) * 100) / 100
          : Math.round((credit - debit) * 100) / 100;

      return {
        accountId: row.account_id,
        accountNumber: row.account_number,
        accountName: row.account_name,
        accountType: row.account_type,
        totalDebit: debit,
        totalCredit: credit,
        netBalance,
      };
    });

    const roundedDebits = Math.round(totalDebits * 100) / 100;
    const roundedCredits = Math.round(totalCredits * 100) / 100;
    const difference = Math.round(Math.abs(roundedDebits - roundedCredits) * 100) / 100;

    return {
      businessId: businessId.toString(),
      periodMonth,
      accounts,
      totalDebits: roundedDebits,
      totalCredits: roundedCredits,
      difference,
      isBalanced: difference === 0,
    };
  }

  /**
   * Generates a property-level Profit & Loss statement based on general ledger entries.
   */
  async getPropertyProfitAndLoss(
    propertyId: bigint | number | string,
    startDate?: string,
    endDate?: string
  ): Promise<PropertyProfitAndLoss> {
    const rows = await queryMany<{
      entry_type: 'REVENUE' | 'EXPENSE';
      category: string;
      amount: string;
    }>(
      this.pool,
      `SELECT 
        CASE 
          WHEN a.account_type = 'REVENUE' THEN 'REVENUE'
          WHEN a.account_type = 'EXPENSE' THEN 'EXPENSE'
          ELSE 'OTHER'
        END AS entry_type,
        COALESCE(pt.payment_type_name, a.account_name) AS category,
        SUM(le.amount) AS amount
       FROM rnt_ledger_entries le
       JOIN rnt_accounts a ON (
         (a.account_type = 'REVENUE' AND le.credit_account = a.account_id) OR
         (a.account_type = 'EXPENSE' AND le.debit_account = a.account_id)
       )
       LEFT JOIN rnt_payment_types pt ON le.payment_type_id = pt.payment_type_id
       WHERE le.property_id = $1
         AND ($2::DATE IS NULL OR le.entry_date >= $2::DATE)
         AND ($3::DATE IS NULL OR le.entry_date <= $3::DATE)
       GROUP BY entry_type, category
       ORDER BY entry_type, category`,
      [propertyId.toString(), startDate || null, endDate || null]
    );

    const revenueDetails: Array<{ category: string; amount: number }> = [];
    const expenseDetails: Array<{ category: string; amount: number }> = [];
    let totalRevenue = 0;
    let totalExpense = 0;

    for (const row of rows) {
      const amt = parseFloat(row.amount) || 0;
      if (row.entry_type === 'REVENUE') {
        revenueDetails.push({ category: row.category, amount: amt });
        totalRevenue += amt;
      } else if (row.entry_type === 'EXPENSE') {
        expenseDetails.push({ category: row.category, amount: amt });
        totalExpense += amt;
      }
    }

    totalRevenue = Math.round(totalRevenue * 100) / 100;
    totalExpense = Math.round(totalExpense * 100) / 100;
    const netOperatingIncome = Math.round((totalRevenue - totalExpense) * 100) / 100;

    return {
      propertyId: propertyId.toString(),
      startDate,
      endDate,
      totalRevenue,
      totalExpense,
      netOperatingIncome,
      revenueDetails,
      expenseDetails,
    };
  }
}
