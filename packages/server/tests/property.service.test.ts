/// <reference path="./test_runner.d.ts" />
import assert from 'assert';
import { PropertyService } from '../src/domains/properties/property.service';
import { ConflictError, ValidationError } from '../src/errors';
import { MockDatabasePool } from './test_helper';

describe('PropertyService & Unit Domain Tests', () => {
  let pool: MockDatabasePool;
  let service: PropertyService;

  beforeEach(() => {
    pool = new MockDatabasePool();
    service = new PropertyService(pool);
  });

  it('1. Enforces validation rules on property creation (units >= 1, valid ZIP)', async () => {
    // Missing address1
    await assert.rejects(
      async () => {
        await service.createProperty({
          businessId: '1',
          name: 'Test',
          address1: '',
          city: 'Melbourne',
          zipcode: '32901',
          units: 1,
        });
      },
      ValidationError,
      'Should reject missing address1'
    );

    // Invalid ZIP code
    await assert.rejects(
      async () => {
        await service.createProperty({
          businessId: '1',
          name: 'Test',
          address1: '123 Main St',
          city: 'Melbourne',
          zipcode: 'INVALID_ZIP',
          units: 1,
        });
      },
      ValidationError,
      'Should reject invalid ZIP format'
    );

    // units < 1
    await assert.rejects(
      async () => {
        await service.createProperty({
          businessId: '1',
          name: 'Test',
          address1: '123 Main St',
          city: 'Melbourne',
          zipcode: '32901',
          units: 0,
        });
      },
      ValidationError,
      'Should reject units < 1'
    );
  });

  it('2. Automatically creates default unit record when units == 1', async () => {
    const prop = await service.createProperty({
      businessId: '1',
      name: 'Single Family Home',
      address1: '400 Ocean Ave',
      city: 'Melbourne Beach',
      state: 'FL',
      zipcode: '32951',
      units: 1,
      purchasePrice: 450000,
    });

    assert.ok(prop.propertyId, 'Property ID should be generated');
    assert.strictEqual(prop.units, 1);

    // Verify unit was auto-created
    const units = await service.listUnitsByProperty(prop.propertyId);
    assert.strictEqual(units.length, 1);
    assert.strictEqual(units[0].unitName, '1');
    assert.strictEqual(units[0].status, 'VACANT');
  });

  it('3. PostGIS coordinates query correctly and return GeoJSON point', async () => {
    const prop = await service.createProperty({
      businessId: '1',
      name: 'Coastal Duplex',
      address1: '1500 Riverside Dr',
      city: 'Indialantic',
      state: 'FL',
      zipcode: '32903',
      units: 2,
      latitude: 28.0912,
      longitude: -80.5634,
    });

    assert.ok(prop.geom, 'GeoJSON should be generated');
    assert.strictEqual(prop.geom?.type, 'Point');
    assert.deepStrictEqual(prop.geom?.coordinates, [-80.5634, 28.0912]);
  });

  it('4. Optimistic locking throws 409 Conflict if updated_at has changed', async () => {
    const prop = await service.createProperty({
      businessId: '1',
      name: 'Riverfront Villa',
      address1: '100 River Rd',
      city: 'Cocoa',
      state: 'FL',
      zipcode: '32922',
      units: 1,
    });

    const originalUpdatedAt = prop.updatedAt;

    // First update succeeds with matching updatedAt
    const updated = await service.updateProperty(
      prop.propertyId,
      prop.businessId,
      { name: 'Updated Riverfront Villa' },
      originalUpdatedAt
    );
    assert.strictEqual(updated.name, 'Updated Riverfront Villa');

    // Second update with stale original timestamp must throw ConflictError
    await assert.rejects(
      async () => {
        await service.updateProperty(
          prop.propertyId,
          prop.businessId,
          { name: 'Conflicting Update' },
          originalUpdatedAt // STALE TIMESTAMP
        );
      },
      ConflictError,
      'Expected 409 Conflict when updated_at is stale'
    );
  });
});
