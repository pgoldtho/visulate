import { Request, Response, Router } from 'express';
import { ContactService } from '../../domains/contacts/contact.service';
import { TenancyService } from '../../domains/tenancy/tenancy.service';
import { ValidationError } from '../../errors';

export function createTenancyRouter(
  tenancyService: TenancyService,
  contactService: ContactService
): Router {
  const router = Router();

  /**
   * GET /api/v1/tenancy/agreements/active
   * Lists active lease agreements for a business unit.
   */
  router.get('/agreements/active', async (req: Request, res: Response, next) => {
    try {
      const businessId = req.query.businessId as string;
      if (!businessId) {
        throw new ValidationError('Query parameter businessId is required');
      }
      const activeAgreements = await tenancyService.listActiveAgreements(businessId);
      res.json(activeAgreements);
    } catch (err) {
      next(err);
    }
  });

  /**
   * GET /api/v1/tenancy/agreements/:id
   * Retrieves an agreement by ID.
   */
  router.get('/agreements/:id', async (req: Request, res: Response, next) => {
    try {
      const agreement = await tenancyService.getAgreementById(req.params.id);
      res.json(agreement);
    } catch (err) {
      next(err);
    }
  });

  /**
   * POST /api/v1/tenancy/agreements
   * Creates an active lease agreement and transitions the unit to OCCUPIED.
   */
  router.post('/agreements', async (req: Request, res: Response, next) => {
    try {
      const agreement = await tenancyService.createAgreement(req.body);
      res.status(201).json(agreement);
    } catch (err) {
      next(err);
    }
  });

  /**
   * POST /api/v1/tenancy/agreements/:id/terminate
   * Terminates a lease, records move-out date, and transitions unit to VACANT.
   */
  router.post('/agreements/:id/terminate', async (req: Request, res: Response, next) => {
    try {
      const businessId = req.body.businessId;
      if (!businessId) {
        throw new ValidationError('businessId is required');
      }
      const moveOutDate = req.body.moveOutDate || new Date().toISOString().split('T')[0];
      const notes = req.body.notes;

      const terminated = await tenancyService.terminateAgreement(
        req.params.id,
        businessId,
        moveOutDate,
        notes
      );
      res.json(terminated);
    } catch (err) {
      next(err);
    }
  });

  /**
   * POST /api/v1/tenancy/agreements/:id/renew
   * Renews an agreement with new end date and optional rent adjustment.
   */
  router.post('/agreements/:id/renew', async (req: Request, res: Response, next) => {
    try {
      const businessId = req.body.businessId;
      const newEndDate = req.body.newEndDate;
      const newRent = req.body.newRent !== undefined ? parseFloat(req.body.newRent) : undefined;

      if (!businessId || !newEndDate) {
        throw new ValidationError('businessId and newEndDate are required for renewal');
      }

      const renewed = await tenancyService.renewAgreement(req.params.id, businessId, newEndDate, newRent);
      res.json(renewed);
    } catch (err) {
      next(err);
    }
  });

  /**
   * GET /api/v1/tenancy/agreements/:id/actions
   * Lists actions logged for an agreement.
   */
  router.get('/agreements/:id/actions', async (req: Request, res: Response, next) => {
    try {
      const actions = await tenancyService.listAgreementActions(req.params.id);
      res.json(actions);
    } catch (err) {
      next(err);
    }
  });

  /**
   * POST /api/v1/tenancy/agreements/:id/actions
   * Logs an action against an agreement.
   */
  router.post('/agreements/:id/actions', async (req: Request, res: Response, next) => {
    try {
      const action = await tenancyService.logAgreementAction(req.params.id, req.body);
      res.status(201).json(action);
    } catch (err) {
      next(err);
    }
  });

  /**
   * GET /api/v1/tenancy/tenants
   * Lists tenants scoped to a business unit.
   */
  router.get('/tenants', async (req: Request, res: Response, next) => {
    try {
      const businessId = req.query.businessId as string;
      if (!businessId) {
        throw new ValidationError('Query parameter businessId is required');
      }
      const status = req.query.status as string | undefined;
      const tenants = await contactService.listTenants(businessId, status);
      res.json(tenants);
    } catch (err) {
      next(err);
    }
  });

  /**
   * POST /api/v1/tenancy/tenants
   * Onboards a tenant for a business unit.
   */
  router.post('/tenants', async (req: Request, res: Response, next) => {
    try {
      const tenant = await contactService.createTenant(req.body);
      res.status(201).json(tenant);
    } catch (err) {
      next(err);
    }
  });

  /**
   * GET /api/v1/tenancy/tenants/:id
   * Returns a tenant profile.
   */
  router.get('/tenants/:id', async (req: Request, res: Response, next) => {
    try {
      const businessId = req.query.businessId as string | undefined;
      const tenant = await contactService.getTenantById(req.params.id, businessId);
      res.json(tenant);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
