import { IDatabasePool, queryMany, queryOne, queryOneOrNone } from '../../db';
import { AccountingService } from '../accounting/accounting.service';

export interface GenerateRentRollInput {
  businessId: bigint | number | string;
  targetMonth: string; // ISO date string (e.g. '2026-03-01')
  paymentTypeId?: bigint | number | string;
}

export interface GeneratedCharge {
  arId: bigint;
  agreementId: bigint;
  tenantId: bigint;
  amount: number;
  status: 'OPEN' | 'PAID';
  ledgerId?: bigint;
}

export interface RentRollResult {
  businessId: string;
  targetMonth: string;
  generatedCount: number;
  skippedCount: number;
  totalBilledAmount: number;
  charges: GeneratedCharge[];
  skippedLeaseIds: string[];
}

export interface ArAgingBucketSummary {
  bucket: 'CURRENT' | '1-30 DAYS' | '31-60 DAYS' | '61-90 DAYS' | '90+ DAYS';
  count: number;
  totalBalance: number;
}

export interface ArAgingReport {
  businessId: string;
  totalOutstanding: number;
  buckets: ArAgingBucketSummary[];
  items: Array<{
    arId: string;
    agreementId?: string;
    propertyName: string;
    unitName: string;
    tenantName: string;
    dueDate: string;
    totalAmount: number;
    amountPaid: number;
    balanceDue: number;
    daysPastDue: number;
    agingBucket: string;
  }>;
}

export interface LateFeeInput {
  businessId: bigint | number | string;
  asOfDate: string; // e.g. '2026-03-15'
  graceDays?: number; // default 5 days
  feeAmount: number;
  lateFeePaymentTypeId?: bigint | number | string;
}

export class BillingService {
  constructor(
    private pool: IDatabasePool,
    private accountingService: AccountingService
  ) {}

  /**
   * Batch generates monthly rent roll AR charges for all active leases in a business unit.
   * Deconstructs legacy RNT_ACCOUNTS_RECEIVABLE_PKG.generate_payments_list.
   *
   * Features:
   * 1. Idempotency: Avoids duplicate charges if an AR charge already exists for the lease and month.
   * 2. Supports zero-dollar charges (e.g. 100% subsidized Section 8 tenant portions) marked as 'PAID'.
   * 3. Automatically posts double-entry AR Schedule (ARS) general ledger entries.
   */
  async generateMonthlyRentRoll(input: GenerateRentRollInput): Promise<RentRollResult> {
    return this.pool.transaction(async (tx) => {
      const businessIdStr = input.businessId.toString();
      const targetMonthStr = input.targetMonth;

      // 1. Resolve Rent Payment Type if not explicitly provided
      let paymentTypeId = input.paymentTypeId ? input.paymentTypeId.toString() : null;
      if (!paymentTypeId) {
        const pt = await queryOneOrNone<{ payment_type_id: string }>(
          tx,
          `SELECT payment_type_id 
           FROM rnt_payment_types 
           WHERE business_id = $1 
             AND receivable_yn = 'Y' 
             AND (payment_type_name ILIKE '%rent%' OR is_income = true)
           ORDER BY payment_type_id ASC
           LIMIT 1`,
          [businessIdStr]
        );

        if (!pt) {
          throw new Error(`No receivable rent payment type configured for business unit ${businessIdStr}`);
        }
        paymentTypeId = pt.payment_type_id;
      }

      // 2. Discover active leases for target month
      const activeLeases = await queryMany<{
        agreement_id: string;
        tenant_id: string;
        property_id: string;
        unit_name: string;
        property_address: string;
        monthly_rent: string;
      }>(
        tx,
        `SELECT 
          ta.agreement_id,
          ta.tenant_id,
          p.property_id,
          pu.unit_name,
          p.address1 AS property_address,
          ta.amount AS monthly_rent
         FROM rnt_tenancy_agreement ta
         JOIN rnt_property_units pu ON ta.unit_id = pu.unit_id
         JOIN rnt_properties p ON pu.property_id = p.property_id
         WHERE p.business_id = $1
           AND ta.status = 'ACTIVE'
           AND ta.start_date <= $2::DATE
           AND (ta.end_date IS NULL OR ta.end_date >= $2::DATE)
         ORDER BY ta.agreement_id ASC`,
        [businessIdStr, targetMonthStr]
      );

      const charges: GeneratedCharge[] = [];
      const skippedLeaseIds: string[] = [];
      let totalBilledAmount = 0;

      for (const lease of activeLeases) {
        // 3. Idempotency Check: check if charge already exists for this agreement & month
        const existing = await queryOneOrNone<{ ar_id: string }>(
          tx,
          `SELECT ar_id 
           FROM rnt_accounts_receivable 
           WHERE agreement_id = $1 
             AND DATE_TRUNC('month', due_date) = DATE_TRUNC('month', $2::DATE)`,
          [lease.agreement_id, targetMonthStr]
        );

        if (existing) {
          skippedLeaseIds.push(lease.agreement_id);
          continue;
        }

        const rentAmount = parseFloat(lease.monthly_rent) || 0;
        const isZeroCharge = rentAmount === 0;
        const initialStatus: 'OPEN' | 'PAID' = isZeroCharge ? 'PAID' : 'OPEN';
        const description = `Monthly Rent: ${lease.property_address} (Unit ${lease.unit_name}) - ${targetMonthStr.slice(0, 7)}`;

        // 4. Create AR Charge
        const arRecord = await queryOne<{ ar_id: string }>(
          tx,
          `INSERT INTO rnt_accounts_receivable (
            business_id, tenant_id, agreement_id, payment_type_id,
            due_date, amount, amount_paid, description, status
          ) VALUES ($1, $2, $3, $4, $5::DATE, $6, $7, $8, $9)
          RETURNING ar_id`,
          [
            businessIdStr,
            lease.tenant_id,
            lease.agreement_id,
            paymentTypeId,
            targetMonthStr,
            rentAmount.toFixed(2),
            isZeroCharge ? '0.00' : '0.00',
            description,
            initialStatus,
          ]
        );

        let ledgerId: bigint | undefined;

        // 5. Post General Ledger Entry for non-zero charges (ARS: Accounts Receivable Schedule)
        if (rentAmount > 0) {
          ledgerId = await this.accountingService.recordJournalEntry(tx, {
            businessId: BigInt(businessIdStr),
            entryDate: targetMonthStr,
            description,
            amount: rentAmount,
            paymentTypeId: BigInt(paymentTypeId),
            transactionType: 'ARS',
            propertyId: BigInt(lease.property_id),
            arId: BigInt(arRecord.ar_id),
          });
          totalBilledAmount += rentAmount;
        }

        charges.push({
          arId: BigInt(arRecord.ar_id),
          agreementId: BigInt(lease.agreement_id),
          tenantId: BigInt(lease.tenant_id),
          amount: rentAmount,
          status: initialStatus,
          ledgerId,
        });
      }

      return {
        businessId: businessIdStr,
        targetMonth: targetMonthStr,
        generatedCount: charges.length,
        skippedCount: skippedLeaseIds.length,
        totalBilledAmount: Math.round(totalBilledAmount * 100) / 100,
        charges,
        skippedLeaseIds,
      };
    });
  }

  /**
   * Assesses late fees on overdue accounts receivable charges.
   */
  async assessLateFees(input: LateFeeInput): Promise<number> {
    return this.pool.transaction(async (tx) => {
      const graceDays = input.graceDays ?? 5;
      const businessIdStr = input.businessId.toString();

      let feePtId = input.lateFeePaymentTypeId ? input.lateFeePaymentTypeId.toString() : null;
      if (!feePtId) {
        const pt = await queryOneOrNone<{ payment_type_id: string }>(
          tx,
          `SELECT payment_type_id 
           FROM rnt_payment_types 
           WHERE business_id = $1 
             AND payment_type_name ILIKE '%late%'
           LIMIT 1`,
          [businessIdStr]
        );
        if (!pt) {
          throw new Error(`No late fee payment type configured for business unit ${businessIdStr}`);
        }
        feePtId = pt.payment_type_id;
      }

      // Find overdue open/partial AR charges beyond grace period without existing late fees
      const overdueCharges = await queryMany<{
        ar_id: string;
        tenant_id: string;
        agreement_id: string;
        due_date: string;
      }>(
        tx,
        `SELECT ar.ar_id, ar.tenant_id, ar.agreement_id, ar.due_date
         FROM rnt_accounts_receivable ar
         WHERE ar.business_id = $1
           AND ar.status IN ('OPEN', 'PARTIAL')
           AND ar.due_date + $2::INTEGER < $3::DATE
           AND NOT EXISTS (
             SELECT 1 FROM rnt_accounts_receivable lf
             WHERE lf.agreement_id = ar.agreement_id
               AND lf.payment_type_id = $4
               AND DATE_TRUNC('month', lf.due_date) = DATE_TRUNC('month', ar.due_date)
           )`,
        [businessIdStr, graceDays, input.asOfDate, feePtId]
      );

      let assessedCount = 0;
      for (const ar of overdueCharges) {
        const feeDesc = `Late fee assessed for overdue balance on AR #${ar.ar_id}`;
        const newAr = await queryOne<{ ar_id: string }>(
          tx,
          `INSERT INTO rnt_accounts_receivable (
            business_id, tenant_id, agreement_id, payment_type_id,
            due_date, amount, amount_paid, description, status
          ) VALUES ($1, $2, $3, $4, $5::DATE, $6, 0.00, $7, 'OPEN')
          RETURNING ar_id`,
          [
            businessIdStr,
            ar.tenant_id,
            ar.agreement_id,
            feePtId,
            input.asOfDate,
            input.feeAmount.toFixed(2),
            feeDesc,
          ]
        );

        await this.accountingService.recordJournalEntry(tx, {
          businessId: BigInt(businessIdStr),
          entryDate: input.asOfDate,
          description: feeDesc,
          amount: input.feeAmount,
          paymentTypeId: BigInt(feePtId),
          transactionType: 'ARS',
          arId: BigInt(newAr.ar_id),
        });

        assessedCount++;
      }

      return assessedCount;
    });
  }

  /**
   * Retrieves aged accounts receivable report partitioned into standard aging buckets.
   */
  async getArAging(businessId: bigint | number | string): Promise<ArAgingReport> {
    const rawItems = await queryMany<{
      ar_id: string;
      agreement_id: string | null;
      property_name: string | null;
      property_address: string | null;
      unit_name: string | null;
      tenant_name: string | null;
      due_date: string;
      total_amount: string;
      amount_paid: string;
      balance_due: string;
      days_past_due: string;
      aging_bucket: string;
    }>(
      this.pool,
      `SELECT 
        ar.ar_id,
        ar.agreement_id,
        p.name AS property_name,
        p.address1 AS property_address,
        pu.unit_name,
        pe.first_name || ' ' || pe.last_name AS tenant_name,
        ar.due_date::TEXT,
        ar.amount AS total_amount,
        ar.amount_paid,
        (ar.amount - ar.amount_paid) AS balance_due,
        CURRENT_DATE - ar.due_date AS days_past_due,
        CASE 
          WHEN CURRENT_DATE <= ar.due_date THEN 'CURRENT'
          WHEN CURRENT_DATE - ar.due_date BETWEEN 1 AND 30 THEN '1-30 DAYS'
          WHEN CURRENT_DATE - ar.due_date BETWEEN 31 AND 60 THEN '31-60 DAYS'
          WHEN CURRENT_DATE - ar.due_date BETWEEN 61 AND 90 THEN '61-90 DAYS'
          ELSE '90+ DAYS'
        END AS aging_bucket
       FROM rnt_accounts_receivable ar
       LEFT JOIN rnt_tenancy_agreement ta ON ar.agreement_id = ta.agreement_id
       LEFT JOIN rnt_property_units pu ON ta.unit_id = pu.unit_id
       LEFT JOIN rnt_properties p ON pu.property_id = p.property_id
       LEFT JOIN rnt_tenant t ON COALESCE(ar.tenant_id, ta.tenant_id) = t.tenant_id
       LEFT JOIN rnt_people pe ON t.people_id = pe.people_id
       WHERE ar.business_id = $1
         AND ar.status IN ('OPEN', 'PARTIAL')
       ORDER BY ar.due_date ASC, ar.ar_id ASC`,
      [businessId.toString()]
    );

    const bucketTotals: Record<string, { count: number; total: number }> = {
      CURRENT: { count: 0, total: 0 },
      '1-30 DAYS': { count: 0, total: 0 },
      '31-60 DAYS': { count: 0, total: 0 },
      '61-90 DAYS': { count: 0, total: 0 },
      '90+ DAYS': { count: 0, total: 0 },
    };

    let totalOutstanding = 0;

    const items = rawItems.map((r) => {
      const balance = parseFloat(r.balance_due) || 0;
      const bucket = r.aging_bucket in bucketTotals ? r.aging_bucket : '90+ DAYS';

      bucketTotals[bucket].count += 1;
      bucketTotals[bucket].total += balance;
      totalOutstanding += balance;

      return {
        arId: r.ar_id,
        agreementId: r.agreement_id || undefined,
        propertyName: r.property_name || 'Unassigned Property',
        unitName: r.unit_name || '-',
        tenantName: r.tenant_name || 'Tenant',
        dueDate: r.due_date,
        totalAmount: parseFloat(r.total_amount) || 0,
        amountPaid: parseFloat(r.amount_paid) || 0,
        balanceDue: balance,
        daysPastDue: parseInt(r.days_past_due, 10) || 0,
        agingBucket: bucket,
      };
    });

    const buckets: ArAgingBucketSummary[] = (
      ['CURRENT', '1-30 DAYS', '31-60 DAYS', '61-90 DAYS', '90+ DAYS'] as const
    ).map((b) => ({
      bucket: b,
      count: bucketTotals[b].count,
      totalBalance: Math.round(bucketTotals[b].total * 100) / 100,
    }));

    return {
      businessId: businessId.toString(),
      totalOutstanding: Math.round(totalOutstanding * 100) / 100,
      buckets,
      items,
    };
  }
}
