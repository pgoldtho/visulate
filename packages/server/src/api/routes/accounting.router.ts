import { Request, Response, Router } from 'express';
import { AccountingService } from '../../domains/accounting/accounting.service';
import { BillingService } from '../../domains/billing/billing.service';
import { PaymentService } from '../../domains/payments/payment.service';
import { PayablesService } from '../../domains/payables/payable.service';
import { ValidationError } from '../../errors';

export interface ServiceContainer {
  accountingService: AccountingService;
  billingService: BillingService;
  paymentService: PaymentService;
  payablesService: PayablesService;
}

/**
 * Express router for General Ledger endpoints.
 */
export function createLedgerRouter(accountingService: AccountingService): Router {
  const router = Router();

  // POST /api/v1/ledger/journal-entries
  router.post('/journal-entries', async (req: Request, res: Response, next) => {
    try {
      const ledgerId = await accountingService.recordJournalEntry((accountingService as any).pool, req.body);
      res.status(201).json({ success: true, ledgerId: ledgerId.toString() });
    } catch (err) {
      next(err);
    }
  });

  // GET /api/v1/ledger/trial-balance?businessId=...&periodMonth=...
  router.get('/trial-balance', async (req: Request, res: Response, next) => {
    try {
      const businessId = req.query.businessId as string;
      if (!businessId) {
        throw new ValidationError('businessId query parameter is required');
      }
      const periodMonth = req.query.periodMonth as string | undefined;
      const report = await accountingService.calculateTrialBalance(businessId, periodMonth);
      res.json(report);
    } catch (err) {
      next(err);
    }
  });

  // GET /api/v1/ledger/property/:id?startDate=...&endDate=...
  router.get('/property/:id', async (req: Request, res: Response, next) => {
    try {
      const propertyId = req.params.id;
      const startDate = req.query.startDate as string | undefined;
      const endDate = req.query.endDate as string | undefined;
      const pnl = await accountingService.getPropertyProfitAndLoss(propertyId, startDate, endDate);
      res.json(pnl);
    } catch (err) {
      next(err);
    }
  });

  return router;
}

/**
 * Express router for Billing and Rent Roll endpoints.
 */
export function createBillingRouter(billingService: BillingService): Router {
  const router = Router();

  // POST /api/v1/billing/generate-rent-roll
  router.post('/generate-rent-roll', async (req: Request, res: Response, next) => {
    try {
      const { businessId, targetMonth, paymentTypeId } = req.body;
      if (!businessId || !targetMonth) {
        throw new ValidationError('businessId and targetMonth are required fields');
      }
      const result = await billingService.generateMonthlyRentRoll({ businessId, targetMonth, paymentTypeId });
      res.json({
        ...result,
        charges: result.charges.map((c) => ({
          ...c,
          arId: c.arId.toString(),
          agreementId: c.agreementId.toString(),
          tenantId: c.tenantId.toString(),
          ledgerId: c.ledgerId ? c.ledgerId.toString() : undefined,
        })),
      });
    } catch (err) {
      next(err);
    }
  });

  // GET /api/v1/billing/ar/aging?businessId=...
  router.get('/ar/aging', async (req: Request, res: Response, next) => {
    try {
      const businessId = req.query.businessId as string;
      if (!businessId) {
        throw new ValidationError('businessId query parameter is required');
      }
      const report = await billingService.getArAging(businessId);
      res.json(report);
    } catch (err) {
      next(err);
    }
  });

  // POST /api/v1/billing/late-fees
  router.post('/late-fees', async (req: Request, res: Response, next) => {
    try {
      const { businessId, asOfDate, graceDays, feeAmount, lateFeePaymentTypeId } = req.body;
      if (!businessId || !asOfDate || feeAmount === undefined) {
        throw new ValidationError('businessId, asOfDate, and feeAmount are required');
      }
      const count = await billingService.assessLateFees({
        businessId,
        asOfDate,
        graceDays,
        feeAmount: Number(feeAmount),
        lateFeePaymentTypeId,
      });
      res.json({ success: true, assessedCount: count });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

/**
 * Express router for Payment and FIFO Allocation endpoints.
 */
export function createPaymentRouter(paymentService: PaymentService): Router {
  const router = Router();

  // POST /api/v1/payments
  router.post('/', async (req: Request, res: Response, next) => {
    try {
      const { tenantId, paymentDate, amount, paymentMethod, referenceNumber, notes, autoAllocate } = req.body;
      if (!tenantId || !paymentDate || amount === undefined || !paymentMethod) {
        throw new ValidationError('tenantId, paymentDate, amount, and paymentMethod are required');
      }
      const result = await paymentService.recordPayment({
        tenantId,
        paymentDate,
        amount: Number(amount),
        paymentMethod,
        referenceNumber,
        notes,
        autoAllocate,
      });

      res.status(201).json({
        paymentId: result.paymentId.toString(),
        allocation: result.allocation
          ? {
              paymentId: result.allocation.paymentId.toString(),
              allocatedAmount: result.allocation.allocatedAmount,
              remainingUnallocated: result.allocation.remainingUnallocated,
              allocations: result.allocation.allocations.map((a) => ({
                payAllocId: a.payAllocId.toString(),
                arId: a.arId.toString(),
                allocatedAmount: a.allocatedAmount,
                newArStatus: a.newArStatus,
              })),
            }
          : undefined,
      });
    } catch (err) {
      next(err);
    }
  });

  // POST /api/v1/payments/:id/allocate
  router.post('/:id/allocate', async (req: Request, res: Response, next) => {
    try {
      const paymentId = req.params.id;
      const result = await paymentService.allocatePayment(paymentId);
      res.json({
        paymentId: result.paymentId.toString(),
        allocatedAmount: result.allocatedAmount,
        remainingUnallocated: result.remainingUnallocated,
        allocations: result.allocations.map((a) => ({
          payAllocId: a.payAllocId.toString(),
          arId: a.arId.toString(),
          allocatedAmount: a.allocatedAmount,
          newArStatus: a.newArStatus,
        })),
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

/**
 * Express router for Accounts Payable endpoints.
 */
export function createPayablesRouter(payablesService: PayablesService): Router {
  const router = Router();

  // POST /api/v1/payables/bills
  router.post('/bills', async (req: Request, res: Response, next) => {
    try {
      const { businessId, supplierId, propertyId, expenseId, invoiceNumber, invoiceDate, dueDate, amount, paymentTypeId, description } = req.body;
      if (!businessId || !invoiceDate || !dueDate || amount === undefined || !paymentTypeId) {
        throw new ValidationError('businessId, invoiceDate, dueDate, amount, and paymentTypeId are required');
      }
      const result = await payablesService.recordBill({
        businessId,
        supplierId,
        propertyId,
        expenseId,
        invoiceNumber,
        invoiceDate,
        dueDate,
        amount: Number(amount),
        paymentTypeId,
        description,
      });

      res.status(201).json({
        apId: result.apId.toString(),
        ledgerId: result.ledgerId ? result.ledgerId.toString() : undefined,
      });
    } catch (err) {
      next(err);
    }
  });

  // POST /api/v1/payables/bills/:id/disburse
  router.post('/bills/:id/disburse', async (req: Request, res: Response, next) => {
    try {
      const apId = req.params.id;
      const { paymentDate, amount, disbursementMethod, checkNumber, notes } = req.body;
      if (!paymentDate || amount === undefined) {
        throw new ValidationError('paymentDate and amount are required');
      }
      const result = await payablesService.disbursePayment({
        apId,
        paymentDate,
        amount: Number(amount),
        disbursementMethod,
        checkNumber,
        notes,
      });

      res.json({
        apId: result.apId.toString(),
        ledgerId: result.ledgerId.toString(),
        newStatus: result.newStatus,
      });
    } catch (err) {
      next(err);
    }
  });

  // GET /api/v1/payables/bills?businessId=...
  router.get('/bills', async (req: Request, res: Response, next) => {
    try {
      const businessId = req.query.businessId as string;
      if (!businessId) {
        throw new ValidationError('businessId query parameter is required');
      }
      const bills = await payablesService.getOpenBills(businessId);
      res.json(bills);
    } catch (err) {
      next(err);
    }
  });

  return router;
}

/**
 * Combined Accounting REST Router.
 */
export function createAccountingRouter(services: ServiceContainer): Router {
  const router = Router();

  router.use('/ledger', createLedgerRouter(services.accountingService));
  router.use('/billing', createBillingRouter(services.billingService));
  router.use('/payments', createPaymentRouter(services.paymentService));
  router.use('/payables', createPayablesRouter(services.payablesService));

  return router;
}
