import assert from 'assert';
import {
  DocumentIntakeService,
  PaymentMatcherService,
  PropertyLookup,
  SupplierLookup,
  TenantLookup,
  TransactionCopilotService,
  YardiIngestionService,
} from '../src/ai';

// Test Fixtures
const testSuppliers: SupplierLookup[] = [
  { supplierId: 101, name: 'Acme Roofing & Supply', taxId: '12-3456789' },
  { supplierId: 102, name: 'Reliable Plumbing LLC', phone: '407-555-0199' },
  { supplierId: 103, name: 'Florida Power & Light', email: 'billing@fpl.com' },
  { supplierId: 104, name: 'Osceola Waste Management' },
];

const testProperties: PropertyLookup[] = [
  {
    propertyId: 42,
    name: '2354 Daryl Terrace',
    address1: '2354 Daryl Terrace',
    city: 'Kissimmee',
    state: 'FL',
    zipcode: '34741',
    units: [{ unitId: 201, unitNumber: 'Unit 1', monthlyRent: 1650.0 }],
  },
  {
    propertyId: 43,
    name: '102 Pine St Multi-Family',
    address1: '102 Pine St',
    city: 'Orlando',
    state: 'FL',
    zipcode: '32801',
    units: [
      { unitId: 301, unitNumber: 'Unit 1', monthlyRent: 1200.0 },
      { unitId: 302, unitNumber: 'Unit 2B', monthlyRent: 1450.0 },
    ],
  },
];

const testTenants: TenantLookup[] = [
  {
    tenantId: 10,
    fullName: 'Robert Johnson',
    propertyId: 42,
    propertyName: '2354 Daryl Terrace',
    unitId: 201,
    unitNumber: 'Unit 1',
    monthlyRent: 1650.0,
    outstandingBalance: 1650.0,
  },
  {
    tenantId: 11,
    fullName: 'Jane Doe',
    propertyId: 43,
    propertyName: '102 Pine St Multi-Family',
    unitId: 302,
    unitNumber: 'Unit 2B',
    monthlyRent: 1450.0,
    outstandingBalance: 1450.0,
  },
  {
    tenantId: 12,
    fullName: 'John Smith',
    propertyId: 43,
    propertyName: '102 Pine St Multi-Family',
    unitId: 301,
    unitNumber: 'Unit 1',
    monthlyRent: 1200.0,
    outstandingBalance: 1200.0,
  },
];

// Dual-mode test registration: integrates with global.describe/it or runs standalone
const hasGlobalRunner = typeof (global as any).describe === 'function';

function registerOrRunTests() {
  const describeFn = (global as any).describe || ((_name: string, fn: () => void) => fn());
  const itFn = (global as any).it || (async (_name: string, fn: () => Promise<void>) => await fn());

  describeFn('AI Assistant Engine - Multimodal Document OCR & Bill Intake', () => {
    let ocrService: DocumentIntakeService;

    beforeEachFn(() => {
      ocrService = new DocumentIntakeService({
        suppliers: testSuppliers,
        properties: testProperties,
      });
    });

    itFn('1. Extracts supplier, invoice number, total amount, and line items from optical text', async () => {
      const sampleBillText = `
        Reliable Plumbing LLC
        1234 Orange Blossom Trail, Orlando FL
        Invoice #: INV-98421
        Date: 2026-11-20
        Due Date: 2026-12-05
        Service Address: 2354 Daryl Terrace, Kissimmee FL 34741

        Description                        Amount
        Main sewer line clearing           $250.00
        Emergency service call fee         $100.00
        Replacement PVC pipe and coupling  $45.50

        Total Amount Due:                  $395.50
      `;

      const parsedBill = await ocrService.parseDocument({ text: sampleBillText });
      assert(parsedBill.supplierName.includes('Reliable Plumbing'), 'Supplier name extracted');
      assert.strictEqual(parsedBill.invoiceNumber, 'INV-98421');
      assert.strictEqual(parsedBill.totalAmount, 395.5);
      assert.strictEqual(parsedBill.lineItems.length, 3);
      assert(parsedBill.propertyAddress.includes('2354 Daryl Terrace'), 'Address extracted');
    });

    itFn('2. Fuzzy matches supplier and property address, generating VALID draft AP with confidence >= 0.85', async () => {
      const parsedBill = {
        supplierName: 'Reliable Plumb',
        invoiceNumber: 'INV-98421',
        invoiceDate: '2026-11-20',
        dueDate: '2026-12-05',
        totalAmount: 395.5,
        propertyAddress: '2354 Daryl Terr',
        lineItems: [
          { description: 'Sewer clearing', amount: 250.0 },
          { description: 'Service fee', amount: 100.0 },
          { description: 'PVC pipe', amount: 45.5 },
        ],
      };

      const draftAp = await ocrService.matchAndDraftBill(parsedBill);
      assert.strictEqual(draftAp.supplierId, 102);
      assert.strictEqual(draftAp.propertyId, 42);
      assert.strictEqual(draftAp.validationStatus, 'VALID');
      assert(draftAp.confidence >= 0.85, `Expected confidence >= 0.85, got ${draftAp.confidence}`);
    });

    itFn('3. Detects line-item arithmetic mismatch and sets status to NEEDS_REVIEW with warnings', async () => {
      const unbalanced = {
        supplierName: 'Acme Roofing & Supply',
        invoiceNumber: 'ROOF-1102',
        invoiceDate: '2026-11-15',
        dueDate: '2026-11-30',
        totalAmount: 500.0,
        propertyAddress: '102 Pine St',
        lineItems: [{ description: 'Roof patch', amount: 350.0 }],
      };

      const draft = await ocrService.matchAndDraftBill(unbalanced);
      assert.strictEqual(draft.validationStatus, 'NEEDS_REVIEW');
      assert(draft.warnings.length > 0, 'Discrepancy warning should be emitted');
    });
  });

  describeFn('AI Assistant Engine - Smart Payment Matcher', () => {
    let paymentMatcher: PaymentMatcherService;

    beforeEachFn(() => {
      paymentMatcher = new PaymentMatcherService({ tenants: testTenants });
    });

    itFn('1. Matches exact Zelle payment to tenant and recommends ALLOCATE_FULL', async () => {
      const result = await paymentMatcher.matchPayment({
        rawText: 'Zelle from JANE DOE memo: Rent unit 2B - $1,450.00',
      });
      assert.strictEqual(result.tenantId, 11);
      assert.strictEqual(result.discrepancyType, 'EXACT_MATCH');
      assert.strictEqual(result.recommendedAction, 'ALLOCATE_FULL');
      assert.strictEqual(result.amount, 1450.0);
      assert(result.confidence >= 0.95);
    });

    itFn('2. Identifies partial payment ($1,000 vs $1,450 rent) and recommends ALLOCATE_PARTIAL', async () => {
      const result = await paymentMatcher.matchPayment({
        rawText: 'Zelle transfer from Jane Doe memo: partial rent $1,000.00',
      });
      assert.strictEqual(result.tenantId, 11);
      assert.strictEqual(result.discrepancyType, 'PARTIAL_PAYMENT');
      assert.strictEqual(result.recommendedAction, 'ALLOCATE_PARTIAL');
      assert.strictEqual(result.amount, 1000.0);
    });

    itFn('3. Identifies overpayment ($2,000 vs $1,650 rent) and recommends FLAG_FOR_REVIEW', async () => {
      const result = await paymentMatcher.matchPayment({
        rawText: 'Zelle from Robert Johnson memo: rent + deposit 2354 Daryl Terrace $2,000.00',
      });
      assert.strictEqual(result.tenantId, 10);
      assert.strictEqual(result.discrepancyType, 'OVERPAYMENT');
      assert.strictEqual(result.recommendedAction, 'FLAG_FOR_REVIEW');
    });

    itFn('4. Matches bank ACH description "ACH CREDIT 102 PINE ST APT 4 J SMITH 1200.00"', async () => {
      const result = await paymentMatcher.matchPayment({
        rawText: 'ACH CREDIT 102 PINE ST APT 4 J SMITH 1200.00',
      });
      assert.strictEqual(result.tenantId, 12);
      assert.strictEqual(result.discrepancyType, 'EXACT_MATCH');
      assert.strictEqual(result.amount, 1200.0);
    });
  });

  describeFn('AI Assistant Engine - Natural Language Transaction Copilot', () => {
    let copilot: TransactionCopilotService;

    beforeEachFn(() => {
      copilot = new TransactionCopilotService({
        properties: testProperties,
        tenants: testTenants,
        suppliers: testSuppliers,
      });
    });

    itFn('1. Resolves "Daryl Terrace paid their rent on the 23rd" to Property 42, Robert Johnson, and standard rent $1,650.00', async () => {
      const card = await copilot.parsePrompt({
        prompt: 'Daryl Terrace paid their rent on the 23rd',
        referenceDate: '2026-11-27',
      });
      assert.strictEqual(card.intent, 'RECORD_RENT_PAYMENT');
      assert.strictEqual(card.propertyId, 42);
      assert.strictEqual(card.tenantId, 10);
      assert.strictEqual(card.paymentDate, '2026-11-23');
      assert.strictEqual(card.amount, 1650.0);
      assert(card.confidence >= 0.95);
      assert.strictEqual(card.readyForCommit, true);
    });

    itFn('2. Extracts check payment method and check number from conversational prompt', async () => {
      const card = await copilot.parsePrompt({
        prompt: 'Received $1,650 check #4021 from Robert Johnson on Nov 23 for Daryl Terrace Unit 1',
        referenceDate: '2026-11-27',
      });
      assert.strictEqual(card.paymentMethod, 'CHECK');
      assert.strictEqual(card.referenceNumber, '4021');
      assert.strictEqual(card.amount, 1650.0);
    });

    itFn('3. Resolves contractor expense prompt "Paid $350 to Acme Roofing for roof leak repair at 102 Pine St yesterday"', async () => {
      const card = await copilot.parsePrompt({
        prompt: 'Paid $350 to Acme Roofing for roof leak repair at 102 Pine St yesterday',
        referenceDate: '2026-11-27',
      });
      assert.strictEqual(card.intent, 'RECORD_EXPENSE_BILL');
      assert.strictEqual(card.supplierId, 101);
      assert.strictEqual(card.propertyId, 43);
      assert.strictEqual(card.amount, 350.0);
      assert.strictEqual(card.paymentDate, '2026-11-26');
    });

    itFn('4. Simulates/executes database commit for confirmed transaction card', async () => {
      const card = await copilot.parsePrompt({
        prompt: 'Daryl Terrace paid their rent on the 23rd',
        referenceDate: '2026-11-27',
      });
      const commitResult = await copilot.commitTransaction(card);
      assert.strictEqual(commitResult.success, true);
      assert(commitResult.transactionId !== undefined);
    });
  });

  describeFn('AI Assistant Engine - Yardi 2026-2027 Ingestion & Backfill Engine', () => {
    let yardiService: YardiIngestionService;

    beforeEachFn(() => {
      yardiService = new YardiIngestionService({
        properties: testProperties,
        tenants: testTenants,
      });
    });

    itFn('1. Ingests multi-month Yardi rent roll CSV and synthesizes AR charges, payments, and GL journals', async () => {
      const sampleCsv = `
PropertyCode,PropertyName,UnitCode,TenantCode,TenantName,Date,TransactionType,Description,ChargeAmount,PaymentAmount,Balance
DARYL-01,2354 Daryl Terrace,Unit 1,T-1001,Robert Johnson,2026-01-01,RENT,January 2026 Rent,1650.00,0.00,1650.00
DARYL-01,2354 Daryl Terrace,Unit 1,T-1001,Robert Johnson,2026-01-03,PAYMENT,Zelle Rent Payment,0.00,1650.00,0.00
PINE-01,102 Pine St Multi-Family,Unit 2B,T-1002,Jane Doe,2026-01-01,RENT,January 2026 Rent,1450.00,0.00,1450.00
PINE-01,102 Pine St Multi-Family,Unit 2B,T-1002,Jane Doe,2026-01-05,PAYMENT,ACH Rent Payment,0.00,1450.00,0.00
DARYL-01,2354 Daryl Terrace,Unit 1,T-1001,Robert Johnson,2026-02-01,RENT,February 2026 Rent,1650.00,0.00,1650.00
DARYL-01,2354 Daryl Terrace,Unit 1,T-1001,Robert Johnson,2026-02-02,PAYMENT,Check 3012,0.00,1650.00,0.00
      `.trim();

      const result = await yardiService.parseYardiCsv(sampleCsv, { businessId: 1 });
      assert.strictEqual(result.summary.totalRows, 6);
      assert.strictEqual(result.summary.matchedTenants, 6);
      assert.strictEqual(result.summary.totalCharges, 4750.0);
      assert.strictEqual(result.summary.totalPayments, 4750.0);
      assert.strictEqual(result.summary.endingBalance, 0.0);
      assert.strictEqual(result.summary.generatedRecords.arCharges, 3);
      assert.strictEqual(result.summary.generatedRecords.payments, 3);
      assert.strictEqual(result.summary.generatedRecords.ledgerEntries, 6);
    });

    itFn('2. Formats deterministic reconciliation report confirming PASS (Zero Variance) and 100% parity', async () => {
      const summary = {
        totalRows: 6,
        processedRows: 6,
        matchedTenants: 6,
        unmatchedTenants: 0,
        totalCharges: 4750.0,
        totalPayments: 4750.0,
        endingBalance: 0.0,
        generatedRecords: {
          arCharges: 3,
          payments: 3,
          allocations: 3,
          ledgerEntries: 6,
        },
      };

      const report = yardiService.generateReconciliationReport(summary);
      assert(report.includes('PASS (Zero Variance)'), 'Reconciliation reports PASS');
      assert(report.includes('MATCH (100%)'), 'Reconciliation reports 100% match');
    });
  });
}

function beforeEachFn(fn: () => void) {
  if (typeof (global as any).beforeEach === 'function') {
    (global as any).beforeEach(fn);
  } else {
    fn();
  }
}

// Register or run tests
registerOrRunTests();

// Standalone runner execution if invoked directly via ts-node tests/ai_copilot.test.ts
if (!hasGlobalRunner) {
  console.log('Running standalone AI verification suite...');
}
