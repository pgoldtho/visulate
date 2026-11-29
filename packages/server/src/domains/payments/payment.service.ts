import { IDatabasePool, QueryExecutor, queryMany, queryOne, queryOneOrNone } from '../../db';
import { AccountingService, DomainError } from '../accounting/accounting.service';

export type PaymentMethod = 'CHECK' | 'CASH' | 'ACH' | 'ZELLE' | 'WIRE' | 'CREDIT_CARD' | 'OTHER';

export interface RecordPaymentInput {
  tenantId: bigint | number | string;
  paymentDate: Date | string;
  amount: number;
  paymentMethod: PaymentMethod;
  referenceNumber?: string;
  notes?: string;
  autoAllocate?: boolean; // Defaults to true
}

export interface PaymentAllocationItem {
  payAllocId: bigint;
  arId: bigint;
  allocatedAmount: number;
  newArStatus: 'OPEN' | 'PARTIAL' | 'PAID';
}

export interface PaymentAllocationResult {
  paymentId: bigint;
  allocatedAmount: number;
  remainingUnallocated: number;
  allocations: PaymentAllocationItem[];
}

export class PaymentService {
  constructor(
    private pool: IDatabasePool,
    private accountingService: AccountingService
  ) {}

  /**
   * Records a collected tenant payment and optionally triggers automated FIFO allocation.
   */
  async recordPayment(input: RecordPaymentInput): Promise<{ paymentId: bigint; allocation?: PaymentAllocationResult }> {
    const amount = Number(input.amount);
    if (isNaN(amount) || amount <= 0) {
      throw new DomainError(`Payment amount must be strictly greater than 0.00 (received: ${input.amount})`);
    }

    const formattedDate = input.paymentDate instanceof Date
      ? input.paymentDate.toISOString().slice(0, 10)
      : input.paymentDate;

    return this.pool.transaction(async (tx) => {
      // 1. Insert payment header record
      const paymentRow = await queryOne<{ payment_id: string }>(
        tx,
        `INSERT INTO rnt_payments (
          tenant_id, payment_date, amount, allocated_amount,
          payment_method, reference_number, notes
        ) VALUES ($1, $2::DATE, $3, 0.00, $4, $5, $6)
        RETURNING payment_id`,
        [
          input.tenantId.toString(),
          formattedDate,
          amount.toFixed(2),
          input.paymentMethod,
          input.referenceNumber || null,
          input.notes || null,
        ]
      );

      const paymentId = BigInt(paymentRow.payment_id);

      // 2. Perform FIFO allocation if autoAllocate is true (default)
      if (input.autoAllocate !== false) {
        const allocation = await this.allocatePaymentWithTx(tx, paymentId);
        return { paymentId, allocation };
      }

      return { paymentId };
    });
  }

  /**
   * Public transaction-wrapped entry point for payment allocation.
   */
  async allocatePayment(
    paymentId: bigint | number | string,
    customAllocations?: Map<string, number>
  ): Promise<PaymentAllocationResult> {
    return this.pool.transaction(async (tx) => {
      return this.allocatePaymentWithTx(tx, paymentId, customAllocations);
    });
  }

  /**
   * Allocates payment in strict FIFO order across open receivables with pessimistic row-locking (FOR UPDATE).
   * Deconstructs legacy RNT_PAYMENTS_PKG.
   */
  private async allocatePaymentWithTx(
    tx: QueryExecutor,
    paymentId: bigint | number | string,
    customAllocations?: Map<string, number>
  ): Promise<PaymentAllocationResult> {
    const paymentIdStr = paymentId.toString();

    // 1. Lock payment record and retrieve tenant context
    const payment = await queryOneOrNone<{
      payment_id: string;
      tenant_id: string;
      payment_date: string;
      amount: string;
      allocated_amount: string;
      reference_number: string | null;
      business_id: string;
    }>(
      tx,
      `SELECT 
        p.payment_id,
        p.tenant_id,
        p.payment_date::TEXT,
        p.amount,
        p.allocated_amount,
        p.reference_number,
        t.business_id
       FROM rnt_payments p
       JOIN rnt_tenant t ON p.tenant_id = t.tenant_id
       WHERE p.payment_id = $1
       FOR UPDATE`,
      [paymentIdStr]
    );

    if (!payment) {
      throw new DomainError(`Payment #${paymentIdStr} not found`);
    }

    const totalAmount = parseFloat(payment.amount);
    let currentAllocated = parseFloat(payment.allocated_amount);
    let unallocated = Math.round((totalAmount - currentAllocated) * 100) / 100;

    const allocations: PaymentAllocationItem[] = [];

    if (unallocated <= 0.001) {
      return {
        paymentId: BigInt(paymentIdStr),
        allocatedAmount: currentAllocated,
        remainingUnallocated: 0.0,
        allocations,
      };
    }

    // 2. Fetch and lock open AR records for this tenant in chronological FIFO order
    const openArItems = await queryMany<{
      ar_id: string;
      amount: string;
      amount_paid: string;
      balance: string;
      business_id: string;
      payment_type_id: string;
      property_id: string | null;
    }>(
      tx,
      `SELECT 
        ar.ar_id,
        ar.amount,
        ar.amount_paid,
        (ar.amount - ar.amount_paid) AS balance,
        ar.business_id,
        ar.payment_type_id,
        pu.property_id
       FROM rnt_accounts_receivable ar
       LEFT JOIN rnt_tenancy_agreement ta ON ar.agreement_id = ta.agreement_id
       LEFT JOIN rnt_property_units pu ON ta.unit_id = pu.unit_id
       WHERE COALESCE(ar.tenant_id, ta.tenant_id) = $1
         AND ar.status IN ('OPEN', 'PARTIAL')
       ORDER BY ar.due_date ASC, ar.ar_id ASC
       FOR UPDATE OF ar`,
      [payment.tenant_id]
    );

    for (const ar of openArItems) {
      if (unallocated <= 0.001) break;

      const balance = Math.round(parseFloat(ar.balance) * 100) / 100;
      if (balance <= 0) continue;

      let applyAmount = Math.min(unallocated, balance);

      if (customAllocations && customAllocations.has(ar.ar_id)) {
        const customAmt = customAllocations.get(ar.ar_id)!;
        applyAmount = Math.min(applyAmount, customAmt);
      }

      applyAmount = Math.round(applyAmount * 100) / 100;
      if (applyAmount <= 0) continue;

      // 3. Record allocation link
      const allocRow = await queryOne<{ pay_alloc_id: string }>(
        tx,
        `INSERT INTO rnt_payment_allocations (payment_id, ar_id, amount)
         VALUES ($1, $2, $3)
         RETURNING pay_alloc_id`,
        [paymentIdStr, ar.ar_id, applyAmount.toFixed(2)]
      );

      // 4. Update AR paid amount and status
      const existingPaid = parseFloat(ar.amount_paid);
      const newPaid = Math.round((existingPaid + applyAmount) * 100) / 100;
      const totalCharge = parseFloat(ar.amount);
      const newStatus: 'OPEN' | 'PARTIAL' | 'PAID' =
        newPaid >= totalCharge - 0.001 ? 'PAID' : 'PARTIAL';

      await tx.query(
        `UPDATE rnt_accounts_receivable 
         SET amount_paid = $1, status = $2, updated_at = clock_timestamp() 
         WHERE ar_id = $3`,
        [newPaid.toFixed(2), newStatus, ar.ar_id]
      );

      // 5. Post General Ledger entry (ARP: Accounts Receivable Payment)
      await this.accountingService.recordJournalEntry(tx, {
        businessId: BigInt(ar.business_id),
        entryDate: payment.payment_date,
        description: `Payment allocation for AR #${ar.ar_id} (Ref: ${payment.reference_number || paymentIdStr})`,
        amount: applyAmount,
        paymentTypeId: BigInt(ar.payment_type_id),
        transactionType: 'ARP',
        payAllocId: BigInt(allocRow.pay_alloc_id),
        arId: BigInt(ar.ar_id),
        propertyId: ar.property_id ? BigInt(ar.property_id) : undefined,
      });

      unallocated = Math.round((unallocated - applyAmount) * 100) / 100;
      currentAllocated = Math.round((currentAllocated + applyAmount) * 100) / 100;

      allocations.push({
        payAllocId: BigInt(allocRow.pay_alloc_id),
        arId: BigInt(ar.ar_id),
        allocatedAmount: applyAmount,
        newArStatus: newStatus,
      });
    }

    // 6. Update payment record allocated_amount
    await tx.query(
      `UPDATE rnt_payments 
       SET allocated_amount = $1, updated_at = clock_timestamp() 
       WHERE payment_id = $2`,
      [currentAllocated.toFixed(2), paymentIdStr]
    );

    return {
      paymentId: BigInt(paymentIdStr),
      allocatedAmount: currentAllocated,
      remainingUnallocated: unallocated,
      allocations,
    };
  }
}
