import cors from 'cors';
import express, { Express, NextFunction, Request, Response } from 'express';
import { createAiRouter } from './api/routes/ai.router';
import { createContactRouter } from './api/routes/contact.router';
import { createNavigationRouter } from './api/routes/navigation.router';
import { createPropertyRouter } from './api/routes/property.router';
import { createTenancyRouter } from './api/routes/tenancy.router';
import {
  createLedgerRouter,
  createBillingRouter,
  createPaymentRouter,
  createPayablesRouter,
} from './api/routes/accounting.router';
import {
  DocumentIntakeService,
  PaymentMatcherService,
  TransactionCopilotService,
  YardiIngestionService,
} from './ai';
import { ContactService } from './domains/contacts/contact.service';
import { NavigationService } from './domains/navigation/navigation.service';
import { PropertyService } from './domains/properties/property.service';
import { TenancyService } from './domains/tenancy/tenancy.service';
import { AccountingService } from './domains/accounting/accounting.service';
import { BillingService } from './domains/billing/billing.service';
import { PaymentService } from './domains/payments/payment.service';
import { PayablesService } from './domains/payables/payable.service';
import { AppError } from './errors';
import { IDatabasePool } from './db';

export interface AppDependencies {
  pool: IDatabasePool;
  corsOrigin?: string;
  propertyService?: PropertyService;
  tenancyService?: TenancyService;
  contactService?: ContactService;
  navigationService?: NavigationService;
  accountingService?: AccountingService;
  billingService?: BillingService;
  paymentService?: PaymentService;
  payablesService?: PayablesService;
  documentIntakeService?: DocumentIntakeService;
  paymentMatcherService?: PaymentMatcherService;
  transactionCopilotService?: TransactionCopilotService;
  yardiIngestionService?: YardiIngestionService;
}

export function createApp(deps: AppDependencies): Express {
  const app = express();

  const corsOptions = deps.corsOrigin && deps.corsOrigin !== '*'
    ? { origin: deps.corsOrigin.includes(',') ? deps.corsOrigin.split(',').map((s) => s.trim()) : deps.corsOrigin, credentials: true }
    : undefined;
  app.use(cors(corsOptions));
  app.use(express.json());

  // Domain Services
  const propertyService = deps.propertyService || new PropertyService(deps.pool);
  const contactService = deps.contactService || new ContactService(deps.pool);
  const navigationService = deps.navigationService || new NavigationService(deps.pool);
  const tenancyService = deps.tenancyService || new TenancyService(deps.pool);
  const accountingService = deps.accountingService || new AccountingService(deps.pool);
  const billingService = deps.billingService || new BillingService(deps.pool, accountingService);
  const paymentService = deps.paymentService || new PaymentService(deps.pool, accountingService);
  const payablesService = deps.payablesService || new PayablesService(deps.pool, accountingService);

  // AI Services
  const documentIntakeService = deps.documentIntakeService || new DocumentIntakeService();
  const paymentMatcherService = deps.paymentMatcherService || new PaymentMatcherService();
  const transactionCopilotService = deps.transactionCopilotService || new TransactionCopilotService();
  const yardiIngestionService = deps.yardiIngestionService || new YardiIngestionService();

  // Health check endpoint
  app.get('/health', async (_req: Request, res: Response) => {
    try {
      await deps.pool.query('SELECT 1');
      res.json({ status: 'ok', database: 'connected', timestamp: new Date().toISOString() });
    } catch {
      res.status(503).json({ status: 'unhealthy', database: 'disconnected' });
    }
  });

  // API Routes - Property, Tenancy, Contacts & Navigation
  app.use('/api/v1/properties', createPropertyRouter(propertyService));
  app.use('/api/v1/tenancy', createTenancyRouter(tenancyService, contactService));
  app.use('/api/v1/contacts', createContactRouter(contactService));
  app.use('/api/v1/navigation', createNavigationRouter(navigationService));

  app.get(['/api/v1/business-units/hierarchy', '/api/v1/business-units/tree'], async (_req: Request, res: Response, next) => {
    try {
      const hierarchy = await contactService.getBusinessUnitsHierarchy();
      res.json(hierarchy);
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/v1/business-units', async (req: Request, res: Response, next) => {
    try {
      const activeOnly = req.query.all !== 'true';
      const units = await contactService.listBusinessUnits(activeOnly);
      res.json(units);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/v1/business-units', async (req: Request, res: Response, next) => {
    try {
      const unit = await contactService.createBusinessUnit(req.body);
      res.status(201).json(unit);
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/v1/business-units/:id', async (req: Request, res: Response, next) => {
    try {
      const unit = await contactService.getBusinessUnitById(req.params.id);
      res.json(unit);
    } catch (err) {
      next(err);
    }
  });

  app.put('/api/v1/business-units/:id', async (req: Request, res: Response, next) => {
    try {
      const expectedUpdatedAt = (req.header('If-Match') || req.body.expectedUpdatedAt) as string | undefined;
      const unit = await contactService.updateBusinessUnit(req.params.id, req.body, expectedUpdatedAt);
      res.json(unit);
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/v1/business-units/:id', async (req: Request, res: Response, next) => {
    try {
      await contactService.deleteBusinessUnit(req.params.id);
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/v1/business-units/:id/properties', async (req: Request, res: Response, next) => {
    try {
      const includeSubunits = req.query.includeSubunits !== 'false';
      const properties = await contactService.getPropertiesForBusinessUnit(req.params.id, includeSubunits);
      res.json(properties);
    } catch (err) {
      next(err);
    }
  });

  // API Routes - Accounting & Billing
  app.use('/api/v1/ledger', createLedgerRouter(accountingService));
  app.use('/api/v1/billing', createBillingRouter(billingService));
  app.use('/api/v1/payments', createPaymentRouter(paymentService));
  app.use('/api/v1/payables', createPayablesRouter(payablesService));

  // API Routes - AI Copilot & Document Intake
  app.use(
    '/api/v1/ai',
    createAiRouter({
      documentIntakeService,
      paymentMatcherService,
      transactionCopilotService,
      yardiIngestionService,
    })
  );

  // Centralized Error Handling Middleware
  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof AppError) {
      res.status(err.statusCode).json({
        error: err.name,
        message: err.message,
        statusCode: err.statusCode,
      });
      return;
    }

    console.error('Unhandled Application Error:', err);
    res.status(500).json({
      error: 'InternalServerError',
      message: err.message || 'An unexpected server error occurred',
      statusCode: 500,
    });
  });

  return app;
}
