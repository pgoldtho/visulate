/// <reference path="./test_runner.d.ts" />
import assert from 'assert';
import { ContactService } from '../src/domains/contacts/contact.service';
import { ValidationError } from '../src/errors';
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
});
