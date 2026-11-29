import { IDatabasePool, queryMany, queryOne, queryOneOrNone } from '../../db';
import { AccountingService, DomainError } from '../accounting/accounting.service';

export interface RecordBillInput {
  businessId: bigint | number | string;
  supplierId?: bigint | number | string;
  propertyId?: bigint | number | string;
  expenseId?: bigint | number | string;
  invoiceNumber?: string;
  invoiceDate: Date | string;
  dueDate: Date | string;
  amount: number;
  paymentTypeId: bigint | number | string;
  description?: string;
}

export interface DisbursePaymentInput {
  apId: bigint | number | string;
  paymentDate: Date | string;
  amount: number;
  disbursementMethod?: string;
  checkNumber?: string;
  notes?: string;
}

export interface ApBillSummary {
  apId: string;
  businessId: string;
  supplierName?: string;
  propertyName?: string;
  invoiceNumber?: string;
  invoiceDate: string;
  dueDate: string;
  amount: number;
  amountPaid: number;
  balanceDue: number;
  status: 'OPEN' | 'PARTIAL' | 'PAID' | 'VOID';
}

export class PayablesService {
  constructor(
    private pool: IDatabasePool,
    private accountingService: AccountingService
  ) {}

  /**
   * Records a supplier bill / contractor invoice and posts an Accounts Payable Schedule (APS) ledger entry.
   * Deconstructs legacy RNT_ACCOUNTS_PAYABLE_PKG.insert_row.
   */
  async recordBill(input: RecordBillInput): Promise<{ apId: bigint; ledgerId?: bigint }> {
    const amount = Number(input.amount);
    if (isNaN(amount) || amount < 0) {
      throw new DomainError(`Bill amount cannot be negative (received: ${input.amount})`);
    }

    const invoiceDateStr = input.invoiceDate instanceof Date
      ? input.invoiceDate.toISOString().slice(0, 10)
      : input.invoiceDate;

    const dueDateStr = input.dueDate instanceof Date
      ? input.dueDate.toISOString().slice(0, 10)
      : input.dueDate;

    return this.pool.transaction(async (tx) => {
      const isZeroBill = amount === 0;
      const initialStatus: 'OPEN' | 'PAID' = isZeroBill ? 'PAID' : 'OPEN';
      const description = input.description || `Supplier Bill: Inv #${input.invoiceNumber || 'N/A'}`;

      // 1. Insert AP bill record
      const apRow = await queryOne<{ ap_id: string }>(
        tx,
        `INSERT INTO rnt_accounts_payable (
          business_id, supplier_id, property_id, expense_id,
          invoice_number, invoice_date, due_date, amount,
          amount_paid, payment_type_id, description, status
        ) VALUES ($1, $2, $3, $4, $5, $6::DATE, $7::DATE, $8, 0.00, $9, $10, $11)
        RETURNING ap_id`,
        [
          input.businessId.toString(),
          input.supplierId ? input.supplierId.toString() : null,
          input.propertyId ? input.propertyId.toString() : null,
          input.expenseId ? input.expenseId.toString() : null,
          input.invoiceNumber || null,
          invoiceDateStr,
          dueDateStr,
          amount.toFixed(2),
          input.paymentTypeId.toString(),
          description,
          initialStatus,
        ]
      );

      const apId = BigInt(apRow.ap_id);
      let ledgerId: bigint | undefined;

      // 2. Post APS (Accounts Payable Schedule) double-entry journal if amount > 0
      if (amount > 0) {
        ledgerId = await this.accountingService.recordJournalEntry(tx, {
          businessId: BigInt(input.businessId.toString()),
          entryDate: invoiceDateStr,
          description,
          amount,
          paymentTypeId: BigInt(input.paymentTypeId.toString()),
          transactionType: 'APS',
          propertyId: input.propertyId ? BigInt(input.propertyId.toString()) : undefined,
          apId,
        });
      }

      return { apId, ledgerId };
    });
  }

  /**
   * Disburses payment against an open AP bill and posts an Accounts Payable Payment (APP) ledger entry.
   * Deconstructs legacy RNT_ACCOUNTS_PAYABLE_PKG.update_row2.
   */
  async disbursePayment(input: DisbursePaymentInput): Promise<{ apId: bigint; ledgerId: bigint; newStatus: string }> {
    const paymentAmount = Number(input.amount);
    if (isNaN(paymentAmount) || paymentAmount <= 0) {
      throw new DomainError(`Disbursement payment amount must be strictly positive (received: ${input.amount})`);
    }

    const paymentDateStr = input.paymentDate instanceof Date
      ? input.paymentDate.toISOString().slice(0, 10)
      : input.paymentDate;

    return this.pool.transaction(async (tx) => {
      // 1. Lock AP bill record
      const ap = await queryOneOrNone<{
        ap_id: string;
        business_id: string;
        amount: string;
        amount_paid: string;
        payment_type_id: string;
        property_id: string | null;
        invoice_number: string | null;
        status: string;
      }>(
        tx,
        `SELECT ap_id, business_id, amount, amount_paid, payment_type_id, property_id, invoice_number, status
         FROM rnt_accounts_payable
         WHERE ap_id = $1
         FOR UPDATE`,
        [input.apId.toString()]
      );

      if (!ap) {
        throw new DomainError(`Accounts payable bill #${input.apId} not found`);
      }

      if (ap.status === 'PAID' || ap.status === 'VOID') {
        throw new DomainError(`Cannot disburse payment on bill #${input.apId} with status '${ap.status}'`);
      }

      const totalAmount = parseFloat(ap.amount);
      const existingPaid = parseFloat(ap.amount_paid);
      const remainingBalance = Math.round((totalAmount - existingPaid) * 100) / 100;

      if (paymentAmount > remainingBalance + 0.001) {
        throw new DomainError(
          `Disbursement amount ($${paymentAmount.toFixed(2)}) exceeds remaining balance ($${remainingBalance.toFixed(2)}) on bill #${input.apId}`
        );
      }

      // 2. Update AP bill
      const newPaid = Math.round((existingPaid + paymentAmount) * 100) / 100;
      const newStatus = newPaid >= totalAmount - 0.001 ? 'PAID' : 'PARTIAL';

      await tx.query(
        `UPDATE rnt_accounts_payable
         SET amount_paid = $1, status = $2, updated_at = clock_timestamp()
         WHERE ap_id = $3`,
        [newPaid.toFixed(2), newStatus, ap.ap_id]
      );

      // 3. Post APP (Accounts Payable Payment) general ledger entry
      const description = `Disbursement for AP #${ap.ap_id} (Inv #${ap.invoice_number || 'N/A'})${
        input.checkNumber ? ` Check #${input.checkNumber}` : ''
      }`;

      const ledgerId = await this.accountingService.recordJournalEntry(tx, {
        businessId: BigInt(ap.business_id),
        entryDate: paymentDateStr,
        description,
        amount: paymentAmount,
        paymentTypeId: BigInt(ap.payment_type_id),
        transactionType: 'APP',
        apId: BigInt(ap.ap_id),
        propertyId: ap.property_id ? BigInt(ap.property_id) : undefined,
      });

      return {
        apId: BigInt(ap.ap_id),
        ledgerId,
        newStatus,
      };
    });
  }

  /**
   * Retrieves open or partial bills for a business unit.
   */
  async getOpenBills(businessId: bigint | number | string): Promise<ApBillSummary[]> {
    const rows = await queryMany<{
      ap_id: string;
      business_id: string;
      supplier_name: string | null;
      property_name: string | null;
      invoice_number: string | null;
      invoice_date: string;
      due_date: string;
      amount: string;
      amount_paid: string;
      balance_due: string;
      status: 'OPEN' | 'PARTIAL' | 'PAID' | 'VOID';
    }>(
      this.pool,
      `SELECT 
        ap.ap_id,
        ap.business_id,
        s.supplier_name,
        p.name AS property_name,
        ap.invoice_number,
        ap.invoice_date::TEXT,
        ap.due_date::TEXT,
        ap.amount,
        ap.amount_paid,
        (ap.amount - ap.amount_paid) AS balance_due,
        ap.status
       FROM rnt_accounts_payable ap
       LEFT JOIN rnt_suppliers_all s ON ap.supplier_id = s.supplier_id
       LEFT JOIN rnt_properties p ON ap.property_id = p.property_id
       WHERE ap.business_id = $1
         AND ap.status IN ('OPEN', 'PARTIAL')
       ORDER BY ap.due_date ASC, ap.ap_id ASC`,
      [businessId.toString()]
    );

    return rows.map((r) => ({
      apId: r.ap_id,
      businessId: r.business_id,
      supplierName: r.supplier_name || undefined,
      propertyName: r.property_name || undefined,
      invoiceNumber: r.invoice_number || undefined,
      invoiceDate: r.invoice_date,
      dueDate: r.due_date,
      amount: parseFloat(r.amount) || 0,
      amountPaid: parseFloat(r.amount_paid) || 0,
      balanceDue: parseFloat(r.balance_due) || 0,
      status: r.status,
    }));
  }
}
