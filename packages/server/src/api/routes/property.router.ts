import { Request, Response, Router } from 'express';
import { PropertyService } from '../../domains/properties/property.service';
import { ValidationError } from '../../errors';

export function createPropertyRouter(propertyService: PropertyService): Router {
  const router = Router();

  /**
   * GET /api/v1/properties
   * Query properties by business ID (or all business units) with pagination and optional coordinate bounding box.
   */
  router.get('/', async (req: Request, res: Response, next) => {
    try {
      const businessId = req.query.businessId as string | undefined;

      const minLng = req.query.minLng !== undefined ? parseFloat(req.query.minLng as string) : undefined;
      const minLat = req.query.minLat !== undefined ? parseFloat(req.query.minLat as string) : undefined;
      const maxLng = req.query.maxLng !== undefined ? parseFloat(req.query.maxLng as string) : undefined;
      const maxLat = req.query.maxLat !== undefined ? parseFloat(req.query.maxLat as string) : undefined;
      const status = req.query.status as string | undefined;
      const limit = req.query.limit !== undefined ? parseInt(req.query.limit as string, 10) : 50;
      const offset = req.query.offset !== undefined ? parseInt(req.query.offset as string, 10) : 0;

      const result = await propertyService.listProperties(businessId, {
        minLng,
        minLat,
        maxLng,
        maxLat,
        status,
        limit,
        offset,
      });

      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  /**
   * POST /api/v1/properties
   * Creates a new property. Automatically creates default unit record if units == 1.
   */
  router.post('/', async (req: Request, res: Response, next) => {
    try {
      const property = await propertyService.createProperty(req.body);
      res.status(201).json(property);
    } catch (err) {
      next(err);
    }
  });

  /**
   * GET /api/v1/properties/:id
   * Returns a property by ID.
   */
  router.get('/:id', async (req: Request, res: Response, next) => {
    try {
      const businessId = req.query.businessId as string | undefined;
      const property = await propertyService.getPropertyById(req.params.id, businessId);
      res.json(property);
    } catch (err) {
      next(err);
    }
  });

  /**
   * PUT /api/v1/properties/:id
   * Updates property metadata. Enforces optimistic concurrency via If-Match header or expectedUpdatedAt.
   */
  router.put('/:id', async (req: Request, res: Response, next) => {
    try {
      const businessId = (req.body.businessId || req.query.businessId) as string;
      if (!businessId) {
        throw new ValidationError('businessId is required for updating property');
      }

      const expectedUpdatedAt = (req.header('If-Match') || req.body.expectedUpdatedAt) as string;
      if (!expectedUpdatedAt) {
        throw new ValidationError('If-Match header or body.expectedUpdatedAt is required for optimistic concurrency');
      }

      const updated = await propertyService.updateProperty(
        req.params.id,
        businessId,
        req.body,
        expectedUpdatedAt
      );
      res.json(updated);
    } catch (err) {
      next(err);
    }
  });

  /**
   * GET /api/v1/properties/:id/units
   * Returns all units for a given property with occupancy status.
   */
  router.get('/:id/units', async (req: Request, res: Response, next) => {
    try {
      const businessId = req.query.businessId as string | undefined;
      const units = await propertyService.listUnitsByProperty(req.params.id, businessId);
      res.json(units);
    } catch (err) {
      next(err);
    }
  });

  /**
   * POST /api/v1/properties/:id/units
   * Creates a unit attached to the property.
   */
  router.post('/:id/units', async (req: Request, res: Response, next) => {
    try {
      const businessId = (req.body.businessId || req.query.businessId) as string;
      if (!businessId) {
        throw new ValidationError('businessId is required');
      }

      const unit = await propertyService.createUnit(req.params.id, businessId, req.body);
      res.status(201).json(unit);
    } catch (err) {
      next(err);
    }
  });

  /**
   * PUT /api/v1/properties/units/:unitId
   * Updates a unit.
   */
  router.put('/units/:unitId', async (req: Request, res: Response, next) => {
    try {
      const expectedUpdatedAt = req.header('If-Match') || req.body.expectedUpdatedAt;
      const unit = await propertyService.updateUnit(req.params.unitId, req.body, expectedUpdatedAt);
      res.json(unit);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
