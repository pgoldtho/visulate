/// <reference path="./test_runner.d.ts" />
import assert from 'assert';
import { ContactService } from '../src/domains/contacts/contact.service';
import { ConflictError, NotFoundError, ValidationError } from '../src/errors';
import { MockDatabasePool } from './test_helper';

describe('ContactService & Tenant Directory Tests', () => {
  let pool: MockDatabasePool;
  let service: ContactService;

  beforeEach(() => {
    pool = new MockDatabasePool();
    service = new ContactService(pool);
  });

  it('1. Creates person and establishes business unit association', async () => {
    const person = await service.createPerson(
      {
        firstName: 'Elena',
        lastName: 'Rostova',
        email: 'elena@example.com',
        phone1: '321-555-8899',
        city: 'Viera',
        state: 'FL',
        zipcode: '32940',
      },
      '1'
    );

    assert.ok(person.peopleId);
    assert.strictEqual(person.fullName, 'Elena Rostova');
    assert.ok(pool.peopleBu.has(`${person.peopleId}-1`));
  });

  it('2. Enforces required fields (firstName, lastName)', async () => {
    await assert.rejects(
      async () => {
        await service.createPerson({
          firstName: '',
          lastName: 'Smith',
        });
      },
      ValidationError
    );
  });

  it('3. Onboards tenant linked to person profile', async () => {
    const person = await service.createPerson({ firstName: 'Mark', lastName: 'Watney' });
    const tenant = await service.createTenant({
      peopleId: person.peopleId,
      businessId: '1',
      monthlyIncome: 6500,
      emergencyContact: 'Melissa Lewis',
    });

    assert.ok(tenant.tenantId);
    assert.strictEqual(tenant.status, 'ACTIVE');
    assert.strictEqual(tenant.monthlyIncome, 6500);
  });

  it('4. Lists active business units / portfolios from database', async () => {
    const units = await service.listBusinessUnits();
    assert.ok(Array.isArray(units));
    assert.strictEqual(units.length, 2);
    assert.strictEqual(units[0].businessName, 'Brevard Property Management LLC');
    assert.strictEqual(units[0].parentBusinessId, null);
    assert.strictEqual(units[1].parentBusinessId, '1');
  });

  it('5. Retrieves business unit by ID', async () => {
    const unit = await service.getBusinessUnitById('1');
    assert.strictEqual(unit.businessId, '1');
    assert.strictEqual(unit.businessName, 'Brevard Property Management LLC');
  });

  it('6. Creates child business unit and enforces uniqueness within parent', async () => {
    const child = await service.createBusinessUnit({
      businessName: 'Titusville Commercial LLC',
      parentBusinessId: '1',
      activeYn: 'Y',
    });

    assert.ok(child.businessId);
    assert.strictEqual(child.businessName, 'Titusville Commercial LLC');
    assert.strictEqual(child.parentBusinessId, '1');

    // Attempt duplicate name under same parent
    await assert.rejects(
      async () => {
        await service.createBusinessUnit({
          businessName: 'Titusville Commercial LLC',
          parentBusinessId: '1',
        });
      },
      ValidationError
    );
  });

  it('7. Updates business unit and enforces optimistic concurrency control', async () => {
    const unit = await service.getBusinessUnitById('2');
    const staleTime = new Date(Date.now() - 60000).toISOString();

    await assert.rejects(
      async () => {
        await service.updateBusinessUnit('2', { businessName: 'Updated Name' }, staleTime);
      },
      ConflictError
    );

    const updated = await service.updateBusinessUnit('2', { businessName: 'Space Coast Holdings LLC' }, unit.updatedAt);
    assert.strictEqual(updated.businessName, 'Space Coast Holdings LLC');
  });

  it('8. Enforces circular reference prevention on business unit update', async () => {
    // Cannot set self as parent
    await assert.rejects(
      async () => {
        await service.updateBusinessUnit('1', { parentBusinessId: '1' });
      },
      ValidationError
    );

    // Cannot set descendant as parent
    await assert.rejects(
      async () => {
        await service.updateBusinessUnit('1', { parentBusinessId: '2' });
      },
      ValidationError
    );
  });

  it('9. Enforces deletion guards matching RNT_BUSINESS_UNITS_PKG', async () => {
    // Cannot delete unit '1' because child unit '2' exists
    await assert.rejects(
      async () => {
        await service.deleteBusinessUnit('1');
      },
      ConflictError
    );

    // Cannot delete if properties exist
    pool.properties.set('prop-99', { property_id: 'prop-99', business_id: '2', name: 'Test' });
    await assert.rejects(
      async () => {
        await service.deleteBusinessUnit('2');
      },
      ConflictError
    );
    pool.properties.delete('prop-99');

    // Unit 2 can now be deleted safely
    await service.deleteBusinessUnit('2');
    assert.strictEqual(pool.businessUnits.has('2'), false);
  });

  it('10. Resolves recursive business unit hierarchy and accessible IDs', async () => {
    const hierarchy = await service.getBusinessUnitsHierarchy();
    assert.ok(Array.isArray(hierarchy));
    assert.strictEqual(hierarchy.length, 1);
    assert.strictEqual(hierarchy[0].businessId, '1');
    assert.ok(Array.isArray(hierarchy[0].children));
    assert.strictEqual(hierarchy[0].children?.length, 1);

    const accessible = await service.getAccessibleBusinessUnitIds('1');
    assert.ok(accessible.includes('1'));
    assert.ok(accessible.includes('2'));
  });

  it('11. Retrieves properties grouped by business unit matching Menu3 parity', async () => {
    pool.properties.set('p1', {
      property_id: 'p1',
      business_id: '1',
      name: 'Grand Palms',
      address1: '777 Palm Way',
      status: 'ACTIVE',
    });

    const groups = await service.getPropertiesForBusinessUnit('1', true);
    assert.ok(Array.isArray(groups));
    assert.strictEqual(groups.length, 2);
    const g1 = groups.find((g) => g.businessId === '1');
    assert.ok(g1);
    assert.strictEqual(g1.properties.length, 1);
    assert.strictEqual(g1.properties[0].name, 'Grand Palms');
  });
});
