import assert from 'assert';
import { MockDatabasePool } from './test_helper';
import {
  AccountingService,
  DomainError,
  PeriodClosedError,
  RuleNotFoundError,
} from '../src/domains/accounting/accounting.service';
import { BillingService } from '../src/domains/billing/billing.service';
import { PaymentService } from '../src/domains/payments/payment.service';
import { PayablesService } from '../src/domains/payables/payable.service';
import {
  createLedgerRouter,
  createBillingRouter,
  createPaymentRouter,
  createPayablesRouter,
} from '../src/api/routes/accounting.router';

// Standalone runner shim if describe is not globally available
const describeFn = (global as any).describe || function (name: string, fn: () => void) {
  console.log(`\n--- ${name} ---`);
  fn();
};

const itFn = (global as any).it || async function (name: string, fn: () => Promise<void>) {
  try {
    await fn();
    console.log(`  [PASS] ${name}`);
  } catch (err: any) {
    console.error(`  [FAIL] ${name}: ${err.message || err}`);
    throw err;
  }
};

describeFn('Accounting: Double-Entry Ledger & Financial Invariants', () => {
  let pool: MockDatabasePool;
  let service: AccountingService;

  const init = () => {
    pool = new MockDatabasePool();
    service = new AccountingService(pool);
  };
  if ((global as any).beforeEach) {
    (global as any).beforeEach(init);
  } else {
    init();
  }

  itFn('1. Invariant - Rejects posting where debit_account == credit_account', async () => {
    init();
    await assert.rejects(
      async () => {
        await service.recordJournalEntry(pool, {
          businessId: '1',
          entryDate: '2026-03-01',
          description: 'Self-balancing invalid entry',
          amount: 100.0,
          paymentTypeId: '1',
          transactionType: 'ARS',
          overrideDebitAccount: '2',
          overrideCreditAccount: '2',
        });
      },
      DomainError,
      'Should reject entry where debit_account equals credit_account'
    );
  });

  itFn('2. Invariant - Rejects posting with non-positive amount (amount <= 0)', async () => {
    init();
    await assert.rejects(
      async () => {
        await service.recordJournalEntry(pool, {
          businessId: '1',
          entryDate: '2026-03-01',
          description: 'Zero amount entry',
          amount: 0.0,
          paymentTypeId: '1',
          transactionType: 'ARS',
        });
      },
      DomainError,
      'Should reject zero or negative ledger amount'
    );
  });

  itFn('3. Invariant - Rejects posting to closed accounting period', async () => {
    init();
    await assert.rejects(
      async () => {
        await service.recordJournalEntry(pool, {
          businessId: '1',
          entryDate: '2025-06-15', // 2025 is closed
          description: 'Post into closed period',
          amount: 500.0,
          paymentTypeId: '1',
          transactionType: 'ARS',
        });
      },
      PeriodClosedError,
      'Should reject posting to closed accounting period'
    );
  });

  itFn('4. Invariant - Rejects posting when no matching rule is found', async () => {
    init();
    await assert.rejects(
      async () => {
        await service.recordJournalEntry(pool, {
          businessId: '1',
          entryDate: '2026-03-01',
          description: 'Unconfigured payment type',
          amount: 250.0,
          paymentTypeId: '9999', // Missing rule
          transactionType: 'ARS',
        });
      },
      RuleNotFoundError,
      'Should throw RuleNotFoundError for missing posting rule'
    );
  });

  itFn('5. Valid Ledger Postings - Verifies trial balance invariant (net balance 0.00)', async () => {
    init();
    // 1. Post Rent invoice (ARS: Debit AR #2 $1200, Credit Rental Income #5 $1200)
    const ledgerId1 = await service.recordJournalEntry(pool, {
      businessId: '1',
      entryDate: '2026-03-01',
      description: 'Rent Invoice for Unit 1A',
      amount: 1200.0,
      paymentTypeId: '1',
      transactionType: 'ARS',
      propertyId: '10',
    });
    assert.ok(ledgerId1 > 0n);

    // 2. Post Rent payment (ARP: Debit Cash #1 $1200, Credit AR #2 $1200)
    const ledgerId2 = await service.recordJournalEntry(pool, {
      businessId: '1',
      entryDate: '2026-03-05',
      description: 'Rent Payment for Unit 1A',
      amount: 1200.0,
      paymentTypeId: '1',
      transactionType: 'ARP',
      propertyId: '10',
    });
    assert.ok(ledgerId2 > 0n);

    // 3. Verify Trial Balance Invariant: Total Debits == Total Credits (Difference == 0.00)
    const tb = await service.calculateTrialBalance('1', '2026-03-01');
    assert.strictEqual(tb.isBalanced, true, 'Trial balance must be balanced');
    assert.strictEqual(tb.difference, 0, 'Trial balance difference must be 0.00');
    assert.strictEqual(tb.totalDebits, 2400);
    assert.strictEqual(tb.totalCredits, 2400);
  });
});

describeFn('Billing: Monthly Rent Roll & Idempotency', () => {
  let pool: MockDatabasePool;
  let accountingService: AccountingService;
  let billingService: BillingService;

  const init = () => {
    pool = new MockDatabasePool();
    accountingService = new AccountingService(pool);
    billingService = new BillingService(pool, accountingService);

    // Seed properties, units, and leases for rent roll
    pool.properties.set('10', { property_id: '10', business_id: '1', name: 'Oceanview', address1: '100 Ocean Blvd' });
    pool.units.set('101', { unit_id: '101', property_id: '10', unit_name: 'Unit 1A' });
    pool.units.set('102', { unit_id: '102', property_id: '10', unit_name: 'Unit 1B' });
    pool.units.set('103', { unit_id: '103', property_id: '10', unit_name: 'Unit 2A' });
    pool.agreements.set('401', { agreement_id: '401', unit_id: '101', tenant_id: '301', start_date: '2026-01-01', end_date: '2026-12-31', amount: '1200.00', status: 'ACTIVE' });
    pool.agreements.set('402', { agreement_id: '402', unit_id: '102', tenant_id: '302', start_date: '2026-01-01', end_date: '2026-12-31', amount: '1500.00', status: 'ACTIVE' });
    pool.agreements.set('403', { agreement_id: '403', unit_id: '103', tenant_id: '303', start_date: '2026-01-01', end_date: '2026-12-31', amount: '0.00', status: 'ACTIVE' });
  };
  if ((global as any).beforeEach) {
    (global as any).beforeEach(init);
  } else {
    init();
  }

  itFn('1. Monthly Rent Roll - Generates active lease charges and posts ARS entries', async () => {
    init();
    const result = await billingService.generateMonthlyRentRoll({
      businessId: '1',
      targetMonth: '2026-04-01',
    });

    assert.strictEqual(result.generatedCount, 3, 'Should generate 3 charges for 3 active leases');
    assert.strictEqual(result.totalBilledAmount, 2700.0, 'Total billed amount should be 1200 + 1500 = $2700');

    // Subsidized $0 lease
    const subsidized = result.charges.find((c) => c.agreementId === 403n);
    assert.ok(subsidized, 'Subsidized lease should be generated');
    assert.strictEqual(subsidized.amount, 0);
    assert.strictEqual(subsidized.status, 'PAID', 'Zero-dollar subsidized lease should have status PAID');
  });

  itFn('2. Rent Roll Idempotency - Prevents duplicate billing on repeated execution', async () => {
    init();
    // First run
    await billingService.generateMonthlyRentRoll({
      businessId: '1',
      targetMonth: '2026-04-01',
    });

    // Second run
    const secondResult = await billingService.generateMonthlyRentRoll({
      businessId: '1',
      targetMonth: '2026-04-01',
    });

    assert.strictEqual(secondResult.generatedCount, 0, 'Second run should generate 0 new charges');
    assert.strictEqual(secondResult.skippedCount, 3, 'Second run should skip all 3 existing leases');
  });

  itFn('3. AR Aging - Returns aged receivables report', async () => {
    init();
    // Generate charges first
    await billingService.generateMonthlyRentRoll({ businessId: '1', targetMonth: '2026-04-01' });

    const aging = await billingService.getArAging('1');
    assert.ok(Array.isArray(aging.buckets));
    assert.strictEqual(aging.buckets.length, 5);
    assert.ok(aging.totalOutstanding >= 0);
  });
});

describeFn('Payment: Recording & FIFO Allocation Engine', () => {
  let pool: MockDatabasePool;
  let accountingService: AccountingService;
  let paymentService: PaymentService;

  const init = () => {
    pool = new MockDatabasePool();
    accountingService = new AccountingService(pool);
    paymentService = new PaymentService(pool, accountingService);

    pool.tenants.set('301', { tenant_id: '301', business_id: '1', people_id: '201' });
    pool.tenants.set('302', { tenant_id: '302', business_id: '1', people_id: '202' });
  };
  if ((global as any).beforeEach) {
    (global as any).beforeEach(init);
  } else {
    init();
  }

  itFn('1. FIFO Allocation - Full payment transitions status to PAID', async () => {
    init();
    // Create an open AR charge for tenant 301
    pool.accountsReceivable.set('101', {
      ar_id: '101',
      business_id: '1',
      tenant_id: '301',
      agreement_id: '401',
      payment_type_id: '1',
      due_date: '2026-04-01',
      amount: 1200.0,
      amount_paid: 0.0,
      description: 'Rent April',
      status: 'OPEN',
    });

    const { paymentId, allocation } = await paymentService.recordPayment({
      tenantId: '301',
      paymentDate: '2026-04-02',
      amount: 1200.0,
      paymentMethod: 'ACH',
      referenceNumber: 'ACH-1001',
    });

    assert.ok(paymentId > 0n);
    assert.ok(allocation);
    assert.strictEqual(allocation.allocatedAmount, 1200.0);
    assert.strictEqual(allocation.remainingUnallocated, 0.0);
    assert.strictEqual(allocation.allocations[0].newArStatus, 'PAID');

    const updatedAr = pool.accountsReceivable.get('101');
    assert.strictEqual(updatedAr.amount_paid, 1200.0);
    assert.strictEqual(updatedAr.status, 'PAID');
  });

  itFn('2. FIFO Allocation - Partial payment transitions status to PARTIAL', async () => {
    init();
    pool.accountsReceivable.set('102', {
      ar_id: '102',
      business_id: '1',
      tenant_id: '302',
      agreement_id: '402',
      payment_type_id: '1',
      due_date: '2026-04-01',
      amount: 1500.0,
      amount_paid: 0.0,
      description: 'Rent April',
      status: 'OPEN',
    });

    const { allocation } = await paymentService.recordPayment({
      tenantId: '302',
      paymentDate: '2026-04-03',
      amount: 500.0,
      paymentMethod: 'CHECK',
      referenceNumber: 'CHK-994',
    });

    assert.ok(allocation);
    assert.strictEqual(allocation.allocatedAmount, 500.0);
    assert.strictEqual(allocation.remainingUnallocated, 0.0);
    assert.strictEqual(allocation.allocations[0].newArStatus, 'PARTIAL');

    const updatedAr = pool.accountsReceivable.get('102');
    assert.strictEqual(updatedAr.amount_paid, 500.0);
    assert.strictEqual(updatedAr.status, 'PARTIAL');
  });

  itFn('3. FIFO Allocation - Multi-invoice payment allocates chronologically across due dates', async () => {
    init();
    // Tenant 302 has:
    // Invoice A: $1000 due 2026-03-01 (older)
    // Invoice B: $1500 due 2026-04-01 (newer, has $500 already paid, balance $1000)
    pool.accountsReceivable.set('103', {
      ar_id: '103',
      business_id: '1',
      tenant_id: '302',
      agreement_id: '402',
      payment_type_id: '1',
      due_date: '2026-03-01',
      amount: 1000.0,
      amount_paid: 0.0,
      description: 'Rent March',
      status: 'OPEN',
    });
    pool.accountsReceivable.set('104', {
      ar_id: '104',
      business_id: '1',
      tenant_id: '302',
      agreement_id: '402',
      payment_type_id: '1',
      due_date: '2026-04-01',
      amount: 1500.0,
      amount_paid: 500.0,
      description: 'Rent April',
      status: 'PARTIAL',
    });

    // Collect $1500:
    // Should fully pay Invoice 103 ($1000 -> PAID)
    // Should allocate remaining $500 to Invoice 104 ($500 -> total paid $1000, balance $500, PARTIAL)
    const { allocation } = await paymentService.recordPayment({
      tenantId: '302',
      paymentDate: '2026-04-05',
      amount: 1500.0,
      paymentMethod: 'ZELLE',
    });

    assert.ok(allocation);
    assert.strictEqual(allocation.allocatedAmount, 1500.0);
    assert.strictEqual(allocation.remainingUnallocated, 0.0);
    assert.strictEqual(allocation.allocations.length, 2);

    // 1st allocation (older invoice)
    assert.strictEqual(allocation.allocations[0].arId, 103n);
    assert.strictEqual(allocation.allocations[0].allocatedAmount, 1000.0);
    assert.strictEqual(allocation.allocations[0].newArStatus, 'PAID');

    // 2nd allocation (newer invoice)
    assert.strictEqual(allocation.allocations[1].arId, 104n);
    assert.strictEqual(allocation.allocations[1].allocatedAmount, 500.0);
    assert.strictEqual(allocation.allocations[1].newArStatus, 'PARTIAL');
  });
});

describeFn('Payables: Supplier Bills & Disbursements', () => {
  let pool: MockDatabasePool;
  let accountingService: AccountingService;
  let payablesService: PayablesService;

  const init = () => {
    pool = new MockDatabasePool();
    accountingService = new AccountingService(pool);
    payablesService = new PayablesService(pool, accountingService);
  };
  if ((global as any).beforeEach) {
    (global as any).beforeEach(init);
  } else {
    init();
  }

  itFn('1. Record Bill - Creates AP bill and posts APS ledger entry', async () => {
    init();
    const bill = await payablesService.recordBill({
      businessId: '1',
      supplierId: '501',
      propertyId: '10',
      invoiceNumber: 'INV-2026-001',
      invoiceDate: '2026-03-10',
      dueDate: '2026-03-31',
      amount: 450.0,
      paymentTypeId: '3', // Plumbing & Repairs
      description: 'Emergency pipe repair',
    });

    assert.ok(bill.apId > 0n);
    assert.ok(bill.ledgerId);
  });

  itFn('2. Disburse Payment - Updates bill status and posts APP ledger entry', async () => {
    init();
    pool.accountsPayable.set('201', {
      ap_id: '201',
      business_id: '1',
      supplier_id: '501',
      property_id: '10',
      invoice_number: 'INV-100',
      invoice_date: '2026-03-01',
      due_date: '2026-03-31',
      amount: 450.0,
      amount_paid: 0.0,
      payment_type_id: '3',
      status: 'OPEN',
    });

    const result = await payablesService.disbursePayment({
      apId: '201',
      paymentDate: '2026-03-15',
      amount: 450.0,
      checkNumber: '1044',
    });

    assert.strictEqual(result.newStatus, 'PAID');
    assert.ok(result.ledgerId > 0n);

    const updated = pool.accountsPayable.get('201');
    assert.strictEqual(updated.amount_paid, 450.0);
    assert.strictEqual(updated.status, 'PAID');
  });

  itFn('3. Invariant - Rejects disbursement exceeding remaining bill balance', async () => {
    init();
    pool.accountsPayable.set('202', {
      ap_id: '202',
      business_id: '1',
      amount: 200.0,
      amount_paid: 0.0,
      payment_type_id: '3',
      status: 'OPEN',
    });

    await assert.rejects(
      async () => {
        await payablesService.disbursePayment({
          apId: '202',
          paymentDate: '2026-03-15',
          amount: 250.0, // Exceeds balance
        });
      },
      DomainError,
      'Should reject payment exceeding balance'
    );
  });
});
