/// <reference path="./test_runner.d.ts" />
import assert from 'assert';
import { ContactService } from '../src/domains/contacts/contact.service';
import { PropertyService } from '../src/domains/properties/property.service';
import { TenancyService } from '../src/domains/tenancy/tenancy.service';
import { ConflictError, ValidationError } from '../src/errors';
import { MockDatabasePool } from './test_helper';

describe('TenancyService & Lease Lifecycle Tests', () => {
  let pool: MockDatabasePool;
  let propertyService: PropertyService;
  let contactService: ContactService;
  let tenancyService: TenancyService;

  beforeEach(() => {
    pool = new MockDatabasePool();
    propertyService = new PropertyService(pool);
    contactService = new ContactService(pool);
    tenancyService = new TenancyService(pool);
  });

  it('1. Creating an active agreement transitions unit status from VACANT to OCCUPIED', async () => {
    // Setup property & unit
    const prop = await propertyService.createProperty({
      businessId: '1',
      name: 'Pine Tree Apartments',
      address1: '1200 Pine St',
      city: 'Melbourne',
      state: 'FL',
      zipcode: '32901',
      units: 1,
    });
    const units = await propertyService.listUnitsByProperty(prop.propertyId);
    assert.strictEqual(units[0].status, 'VACANT');

    // Setup person & tenant
    const person = await contactService.createPerson({
      firstName: 'Alice',
      lastName: 'Smith',
      email: 'alice@example.com',
      phone1: '321-555-0101',
    });
    const tenant = await contactService.createTenant({
      peopleId: person.peopleId,
      businessId: '1',
      depositBalance: 1500,
    });

    // Create agreement
    const agreement = await tenancyService.createAgreement({
      businessId: '1',
      unitId: units[0].unitId,
      tenantId: tenant.tenantId,
      startDate: '2026-01-01',
      endDate: '2026-12-31',
      monthlyRent: 1500,
      deposit: 1500,
      notes: 'Initial 12-month lease',
    });

    assert.ok(agreement.agreementId);
    assert.strictEqual(agreement.status, 'ACTIVE');

    // Verify unit transitioned to OCCUPIED
    const unitState = pool.units.get(units[0].unitId);
    assert.strictEqual(unitState?.status, 'OCCUPIED');
  });

  it('2. Prevents double leasing on already OCCUPIED unit', async () => {
    const prop = await propertyService.createProperty({
      businessId: '1',
      name: 'Sunset Condos',
      address1: '800 Ocean Dr',
      city: 'Satellite Beach',
      zipcode: '32937',
      units: 1,
    });
    const units = await propertyService.listUnitsByProperty(prop.propertyId);

    const person1 = await contactService.createPerson({ firstName: 'Bob', lastName: 'Jones' });
    const tenant1 = await contactService.createTenant({ peopleId: person1.peopleId, businessId: '1' });

    await tenancyService.createAgreement({
      businessId: '1',
      unitId: units[0].unitId,
      tenantId: tenant1.tenantId,
      startDate: '2026-01-01',
      endDate: '2026-12-31',
      monthlyRent: 1800,
      deposit: 1800,
    });

    const person2 = await contactService.createPerson({ firstName: 'Charlie', lastName: 'Brown' });
    const tenant2 = await contactService.createTenant({ peopleId: person2.peopleId, businessId: '1' });

    // Attempting second lease on same unit must throw ConflictError
    await assert.rejects(
      async () => {
        await tenancyService.createAgreement({
          businessId: '1',
          unitId: units[0].unitId,
          tenantId: tenant2.tenantId,
          startDate: '2026-06-01',
          endDate: '2027-05-31',
          monthlyRent: 1900,
          deposit: 1900,
        });
      },
      ConflictError,
      'Should reject creating lease on already OCCUPIED unit'
    );
  });

  it('3. Terminating lease records move-out and transitions unit back to VACANT', async () => {
    const prop = await propertyService.createProperty({
      businessId: '1',
      name: 'Harbor Town',
      address1: '500 Harbor Dr',
      city: 'Palm Bay',
      zipcode: '32905',
      units: 1,
    });
    const units = await propertyService.listUnitsByProperty(prop.propertyId);

    const person = await contactService.createPerson({ firstName: 'David', lastName: 'Miller' });
    const tenant = await contactService.createTenant({ peopleId: person.peopleId, businessId: '1' });

    const agreement = await tenancyService.createAgreement({
      businessId: '1',
      unitId: units[0].unitId,
      tenantId: tenant.tenantId,
      startDate: '2026-01-01',
      endDate: '2026-12-31',
      monthlyRent: 1400,
      deposit: 1400,
    });

    // Terminate agreement
    const terminated = await tenancyService.terminateAgreement(
      agreement.agreementId,
      '1',
      '2026-10-31',
      'Tenant relocated for work'
    );

    assert.strictEqual(terminated.status, 'TERMINATED');
    assert.strictEqual(terminated.endDate, '2026-10-31');

    // Verify unit transitioned back to VACANT
    const unitState = pool.units.get(units[0].unitId);
    assert.strictEqual(unitState?.status, 'VACANT');

    // Verify termination action logged
    const actions = await tenancyService.listAgreementActions(agreement.agreementId);
    assert.ok(actions.some((a) => a.actionType === 'TERMINATION'));
  });
});
