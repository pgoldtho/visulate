import { Request, Response, Router } from 'express';
import { ContactService } from '../../domains/contacts/contact.service';
import { ValidationError } from '../../errors';

export function createContactRouter(contactService: ContactService): Router {
  const router = Router();

  /**
   * GET /api/v1/contacts/people
   * Directory listing with optional business unit scoping and name search.
   */
  router.get('/people', async (req: Request, res: Response, next) => {
    try {
      const businessId = req.query.businessId as string | undefined;
      const search = req.query.search as string | undefined;
      const people = await contactService.listPeople(businessId, search);
      res.json(people);
    } catch (err) {
      next(err);
    }
  });

  /**
   * POST /api/v1/contacts/people
   * Creates a person directory entry.
   */
  router.post('/people', async (req: Request, res: Response, next) => {
    try {
      const businessId = (req.body.businessId || req.query.businessId) as string | undefined;
      const person = await contactService.createPerson(req.body, businessId);
      res.status(201).json(person);
    } catch (err) {
      next(err);
    }
  });

  /**
   * GET /api/v1/contacts/people/:id
   * Retrieves person contact details.
   */
  router.get('/people/:id', async (req: Request, res: Response, next) => {
    try {
      const person = await contactService.getPersonById(req.params.id);
      res.json(person);
    } catch (err) {
      next(err);
    }
  });

  /**
   * GET /api/v1/contacts/business-units/hierarchy
   * Retrieves full recursive business units hierarchy tree.
   */
  router.get('/business-units/hierarchy', async (_req: Request, res: Response, next) => {
    try {
      const hierarchy = await contactService.getBusinessUnitsHierarchy();
      res.json(hierarchy);
    } catch (err) {
      next(err);
    }
  });

  /**
   * POST /api/v1/contacts/business-units
   * Creates a business unit (root portfolio or nested child LLC).
   */
  router.post('/business-units', async (req: Request, res: Response, next) => {
    try {
      const unit = await contactService.createBusinessUnit(req.body);
      res.status(201).json(unit);
    } catch (err) {
      next(err);
    }
  });

  /**
   * GET /api/v1/contacts/business-units
   * Retrieves list of business units / portfolios.
   */
  router.get('/business-units', async (req: Request, res: Response, next) => {
    try {
      const activeOnly = req.query.all !== 'true';
      const units = await contactService.listBusinessUnits(activeOnly);
      res.json(units);
    } catch (err) {
      next(err);
    }
  });

  /**
   * GET /api/v1/contacts/business-units/:id
   * Retrieves business unit details by ID.
   */
  router.get('/business-units/:id', async (req: Request, res: Response, next) => {
    try {
      const unit = await contactService.getBusinessUnitById(req.params.id);
      res.json(unit);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
