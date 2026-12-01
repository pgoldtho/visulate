import { IDatabasePool } from '../../db';
import { NotFoundError, ValidationError } from '../../errors';
import {
  BusinessUnit,
  BusinessUnitHierarchyNode,
  CreateBusinessUnitInput,
  CreatePersonInput,
  CreateTenantInput,
  Person,
  TenantProfile,
  UpdatePersonInput,
} from './contact.types';

export class ContactService {
  constructor(private pool: IDatabasePool) {}

  /**
   * Creates a person directory record, optionally associating with a business unit.
   */
  async createPerson(input: CreatePersonInput, businessId?: bigint | string | number): Promise<Person> {
    if (!input.firstName || input.firstName.trim().length === 0) {
      throw new ValidationError('firstName is required');
    }
    if (!input.lastName || input.lastName.trim().length === 0) {
      throw new ValidationError('lastName is required');
    }

    return this.pool.transaction(async (client) => {
      const insertSql = `
        INSERT INTO rnt_people (
          first_name, last_name, email, phone1, phone2, ssn, tax_id,
          address1, address2, city, state, zipcode, notes
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
        RETURNING
          people_id, first_name, last_name, email, phone1, phone2, ssn, tax_id,
          address1, address2, city, state, zipcode, notes, created_at, updated_at;
      `;

      const state = input.state ? input.state.toUpperCase().slice(0, 2) : null;
      const params = [
        input.firstName.trim(),
        input.lastName.trim(),
        input.email?.trim() || null,
        input.phone1?.trim() || null,
        input.phone2?.trim() || null,
        input.ssn?.trim() || null,
        input.taxId?.trim() || null,
        input.address1?.trim() || null,
        input.address2?.trim() || null,
        input.city?.trim() || null,
        state,
        input.zipcode?.trim() || null,
        input.notes?.trim() || null,
      ];

      const { rows } = await client.query(insertSql, params);
      const person = this.mapPersonRow(rows[0]);

      if (businessId) {
        await client.query(
          `
          INSERT INTO rnt_people_bu (people_id, business_id)
          VALUES ($1, $2)
          ON CONFLICT (people_id, business_id) DO NOTHING;
          `,
          [person.peopleId, businessId.toString()]
        );
      }

      return person;
    });
  }

  /**
   * Retrieves a person record by ID.
   */
  async getPersonById(id: bigint | string | number): Promise<Person> {
    const sql = `
      SELECT
        people_id, first_name, last_name, email, phone1, phone2, ssn, tax_id,
        address1, address2, city, state, zipcode, notes, created_at, updated_at
      FROM rnt_people
      WHERE people_id = $1;
    `;

    const { rows } = await this.pool.query(sql, [id.toString()]);
    if (rows.length === 0) {
      throw new NotFoundError('Person', id);
    }
    return this.mapPersonRow(rows[0]);
  }

  /**
   * Lists people directory records, optionally filtered by business association or search string.
   */
  async listPeople(businessId?: bigint | string | number, search?: string): Promise<Person[]> {
    let sql = `
      SELECT DISTINCT
        p.people_id, p.first_name, p.last_name, p.email, p.phone1, p.phone2, p.ssn, p.tax_id,
        p.address1, p.address2, p.city, p.state, p.zipcode, p.notes, p.created_at, p.updated_at
      FROM rnt_people p
    `;
    const conditions: string[] = [];
    const params: any[] = [];

    if (businessId) {
      sql += ` JOIN rnt_people_bu pb ON p.people_id = pb.people_id`;
      params.push(businessId.toString());
      conditions.push(`pb.business_id = $${params.length}`);
    }

    if (search && search.trim()) {
      params.push(`%${search.trim().toLowerCase()}%`);
      const idx = params.length;
      conditions.push(`(LOWER(p.first_name || ' ' || p.last_name) LIKE $${idx} OR LOWER(COALESCE(p.email, '')) LIKE $${idx})`);
    }

    if (conditions.length > 0) {
      sql += ` WHERE ` + conditions.join(' AND ');
    }

    sql += ` ORDER BY p.last_name ASC, p.first_name ASC LIMIT 100;`;

    const { rows } = await this.pool.query(sql, params);
    return rows.map((r) => this.mapPersonRow(r));
  }

  /**
   * Onboards a tenant for a business unit linked to a person directory entry.
   */
  async createTenant(input: CreateTenantInput): Promise<TenantProfile> {
    if (!input.peopleId) throw new ValidationError('peopleId is required');
    if (!input.businessId) throw new ValidationError('businessId is required');

    return this.pool.transaction(async (client) => {
      // Verify person exists
      const pRes = await client.query(`SELECT people_id FROM rnt_people WHERE people_id = $1;`, [input.peopleId.toString()]);
      if (pRes.rows.length === 0) {
        throw new NotFoundError('Person', input.peopleId);
      }

      // Associate with business unit if not already
      await client.query(
        `INSERT INTO rnt_people_bu (people_id, business_id) VALUES ($1, $2) ON CONFLICT DO NOTHING;`,
        [input.peopleId.toString(), input.businessId.toString()]
      );

      const insertSql = `
        INSERT INTO rnt_tenant (
          people_id, business_id, deposit_balance, emergency_contact,
          emergency_phone, employer_name, monthly_income, status
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        RETURNING
          tenant_id, people_id, business_id, deposit_balance, emergency_contact,
          emergency_phone, employer_name, monthly_income, status, created_at, updated_at;
      `;

      const params = [
        input.peopleId.toString(),
        input.businessId.toString(),
        input.depositBalance || 0.0,
        input.emergencyContact || null,
        input.emergencyPhone || null,
        input.employerName || null,
        input.monthlyIncome || null,
        input.status || 'ACTIVE',
      ];

      const { rows } = await client.query(insertSql, params);
      return this.mapTenantRow(rows[0]);
    });
  }

  /**
   * Retrieves tenant profile with associated person contact details.
   */
  async getTenantById(tenantId: bigint | string | number, businessId?: bigint | string | number): Promise<TenantProfile> {
    let sql = `
      SELECT
        t.tenant_id, t.people_id, t.business_id, t.deposit_balance, t.emergency_contact,
        t.emergency_phone, t.employer_name, t.monthly_income, t.status, t.created_at, t.updated_at,
        p.first_name, p.last_name, p.email, p.phone1, p.phone2, p.address1, p.city, p.state, p.zipcode
      FROM rnt_tenant t
      JOIN rnt_people p ON t.people_id = p.people_id
      WHERE t.tenant_id = $1
    `;
    const params: any[] = [tenantId.toString()];

    if (businessId) {
      params.push(businessId.toString());
      sql += ` AND t.business_id = $2`;
    }

    const { rows } = await this.pool.query(sql, params);
    if (rows.length === 0) {
      throw new NotFoundError('Tenant', tenantId);
    }

    return this.mapTenantRow(rows[0]);
  }

  /**
   * Lists tenants scoped to business unit.
   */
  async listTenants(businessId: bigint | string | number, status?: string): Promise<TenantProfile[]> {
    let sql = `
      SELECT
        t.tenant_id, t.people_id, t.business_id, t.deposit_balance, t.emergency_contact,
        t.emergency_phone, t.employer_name, t.monthly_income, t.status, t.created_at, t.updated_at,
        p.first_name, p.last_name, p.email, p.phone1, p.phone2, p.address1, p.city, p.state, p.zipcode
      FROM rnt_tenant t
      JOIN rnt_people p ON t.people_id = p.people_id
      WHERE t.business_id = $1
    `;
    const params: any[] = [businessId.toString()];

    if (status) {
      params.push(status);
      sql += ` AND t.status = $2`;
    }

    sql += ` ORDER BY p.last_name ASC, p.first_name ASC;`;

    const { rows } = await this.pool.query(sql, params);
    return rows.map((r) => this.mapTenantRow(r));
  }

  private mapPersonRow(row: any): Person {
    return {
      peopleId: row.people_id.toString(),
      firstName: row.first_name,
      lastName: row.last_name,
      fullName: `${row.first_name} ${row.last_name}`.trim(),
      ssn: row.ssn || undefined,
      taxId: row.tax_id || undefined,
      email: row.email || undefined,
      phone1: row.phone1 || undefined,
      phone2: row.phone2 || undefined,
      address1: row.address1 || undefined,
      address2: row.address2 || undefined,
      city: row.city || undefined,
      state: row.state || undefined,
      zipcode: row.zipcode || undefined,
      notes: row.notes || undefined,
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString(),
    };
  }

  private mapTenantRow(row: any): TenantProfile {
    const tenant: TenantProfile = {
      tenantId: row.tenant_id.toString(),
      peopleId: row.people_id.toString(),
      businessId: row.business_id.toString(),
      depositBalance: parseFloat(row.deposit_balance || '0'),
      emergencyContact: row.emergency_contact || undefined,
      emergencyPhone: row.emergency_phone || undefined,
      employerName: row.employer_name || undefined,
      monthlyIncome: row.monthly_income !== null ? parseFloat(row.monthly_income) : undefined,
      status: row.status,
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString(),
    };

    if (row.first_name) {
      tenant.person = {
        peopleId: row.people_id.toString(),
        firstName: row.first_name,
        lastName: row.last_name,
        fullName: `${row.first_name} ${row.last_name}`.trim(),
        email: row.email || undefined,
        phone1: row.phone1 || undefined,
        phone2: row.phone2 || undefined,
        address1: row.address1 || undefined,
        city: row.city || undefined,
        state: row.state || undefined,
        zipcode: row.zipcode || undefined,
        createdAt: tenant.createdAt,
        updatedAt: tenant.updatedAt,
      };
    }

    return tenant;
  }

  /**
   * Lists operational business units / portfolios.
   */
  async listBusinessUnits(activeOnly = true): Promise<BusinessUnit[]> {
    let sql = `
      SELECT
        bu.business_id,
        bu.parent_business_id,
        bu.business_name,
        bu.tax_id,
        bu.contact_name,
        bu.contact_phone,
        bu.contact_email,
        bu.address1,
        bu.address2,
        bu.city,
        bu.state,
        bu.zipcode,
        bu.active_yn,
        bu.created_at,
        bu.updated_at,
        COUNT(p.property_id)::integer AS property_count
      FROM rnt_business_units bu
      LEFT JOIN rnt_properties p ON bu.business_id = p.business_id
    `;
    if (activeOnly) {
      sql += ` WHERE bu.active_yn = 'Y'`;
    }
    sql += ` GROUP BY bu.business_id, bu.parent_business_id ORDER BY bu.business_name ASC;`;

    const { rows } = await this.pool.query(sql);
    return rows.map((r) => this.mapBusinessUnitRow(r));
  }

  /**
   * Retrieves a business unit by ID.
   */
  async getBusinessUnitById(id: bigint | string | number): Promise<BusinessUnit> {
    const sql = `
      SELECT
        bu.business_id,
        bu.parent_business_id,
        bu.business_name,
        bu.tax_id,
        bu.contact_name,
        bu.contact_phone,
        bu.contact_email,
        bu.address1,
        bu.address2,
        bu.city,
        bu.state,
        bu.zipcode,
        bu.active_yn,
        bu.created_at,
        bu.updated_at,
        COUNT(p.property_id)::integer AS property_count
      FROM rnt_business_units bu
      LEFT JOIN rnt_properties p ON bu.business_id = p.business_id
      WHERE bu.business_id = $1
      GROUP BY bu.business_id, bu.parent_business_id;
    `;
    const { rows } = await this.pool.query(sql, [id.toString()]);
    if (rows.length === 0) {
      throw new NotFoundError('BusinessUnit', id);
    }
    return this.mapBusinessUnitRow(rows[0]);
  }

  /**
   * Creates a new business unit (supporting root portfolio or nested child operating LLC).
   */
  async createBusinessUnit(input: CreateBusinessUnitInput): Promise<BusinessUnit> {
    if (!input.businessName || input.businessName.trim().length === 0) {
      throw new ValidationError('businessName is required');
    }

    const insertSql = `
      INSERT INTO rnt_business_units (
        parent_business_id, business_name, tax_id, contact_name,
        contact_phone, contact_email, address1, address2, city, state, zipcode, active_yn
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
      RETURNING
        business_id, parent_business_id, business_name, tax_id, contact_name,
        contact_phone, contact_email, address1, address2, city, state, zipcode,
        active_yn, created_at, updated_at;
    `;

    const state = input.state ? input.state.toUpperCase().slice(0, 2) : null;
    const parentId = input.parentBusinessId ? input.parentBusinessId.toString() : null;

    const params = [
      parentId,
      input.businessName.trim(),
      input.taxId?.trim() || null,
      input.contactName?.trim() || null,
      input.contactPhone?.trim() || null,
      input.contactEmail?.trim() || null,
      input.address1?.trim() || null,
      input.address2?.trim() || null,
      input.city?.trim() || null,
      state,
      input.zipcode?.trim() || null,
      input.activeYn || 'Y',
    ];

    const { rows } = await this.pool.query(insertSql, params);
    return this.mapBusinessUnitRow({ ...rows[0], property_count: 0 });
  }

  /**
   * Retrieves full business units hierarchy tree from v_business_units_hierarchy.
   */
  async getBusinessUnitsHierarchy(): Promise<BusinessUnitHierarchyNode[]> {
    const sql = `
      SELECT
        business_id,
        parent_business_id,
        business_name,
        level_business,
        hierarchy_path,
        root_portfolio_id,
        root_portfolio_name,
        active_yn
      FROM v_business_units_hierarchy
      ORDER BY hierarchy_path;
    `;

    const { rows } = await this.pool.query(sql);
    const nodes: BusinessUnitHierarchyNode[] = rows.map((r: any) => ({
      businessId: r.business_id.toString(),
      parentBusinessId: r.parent_business_id ? r.parent_business_id.toString() : null,
      businessName: r.business_name,
      levelBusiness: Number(r.level_business || 1),
      hierarchyPath: Array.isArray(r.hierarchy_path) ? r.hierarchy_path.map(String) : [r.business_id.toString()],
      rootPortfolioId: r.root_portfolio_id ? r.root_portfolio_id.toString() : r.business_id.toString(),
      rootPortfolioName: r.root_portfolio_name || r.business_name,
      activeYn: r.active_yn || 'Y',
    }));

    // Build nested tree structure
    const nodeMap = new Map<string, BusinessUnitHierarchyNode>();
    nodes.forEach((n) => {
      n.children = [];
      nodeMap.set(n.businessId, n);
    });

    const roots: BusinessUnitHierarchyNode[] = [];
    nodes.forEach((n) => {
      if (!n.parentBusinessId || !nodeMap.has(n.parentBusinessId)) {
        roots.push(n);
      } else {
        const parent = nodeMap.get(n.parentBusinessId);
        parent?.children?.push(n);
      }
    });

    return roots;
  }

  /**
   * Resolves all accessible business unit IDs for a given assigned business unit ID
   * (cascading access down to child entities if assigned to a parent portfolio).
   */
  async getAccessibleBusinessUnitIds(assignedBusinessId: bigint | string | number): Promise<string[]> {
    const sql = `
      WITH RECURSIVE accessible_bus AS (
        SELECT business_id, parent_business_id
        FROM rnt_business_units
        WHERE business_id = $1
        UNION ALL
        SELECT c.business_id, c.parent_business_id
        FROM rnt_business_units c
        JOIN accessible_bus p ON c.parent_business_id = p.business_id
      )
      SELECT business_id FROM accessible_bus;
    `;

    const { rows } = await this.pool.query(sql, [assignedBusinessId.toString()]);
    if (rows.length === 0) {
      return [assignedBusinessId.toString()];
    }
    return rows.map((r: any) => r.business_id.toString());
  }

  private mapBusinessUnitRow(row: any): BusinessUnit {
    return {
      businessId: row.business_id.toString(),
      parentBusinessId: row.parent_business_id ? row.parent_business_id.toString() : null,
      businessName: row.business_name,
      taxId: row.tax_id || undefined,
      contactName: row.contact_name || undefined,
      contactPhone: row.contact_phone || undefined,
      contactEmail: row.contact_email || undefined,
      address1: row.address1 || undefined,
      address2: row.address2 || undefined,
      city: row.city || undefined,
      state: row.state || undefined,
      zipcode: row.zipcode || undefined,
      activeYn: row.active_yn || 'Y',
      propertyCount: Number(row.property_count || 0),
      createdAt: row.created_at ? new Date(row.created_at).toISOString() : undefined,
      updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : undefined,
    };
  }
}
