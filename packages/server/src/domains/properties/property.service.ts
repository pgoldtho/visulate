import { IDatabasePool } from '../../db';
import { ConflictError, NotFoundError, ValidationError } from '../../errors';
import {
  CreatePropertyInput,
  CreateUnitInput,
  Property,
  PropertyFilter,
  PropertyUnit,
  UpdatePropertyInput,
  UpdateUnitInput,
} from './property.types';

export class PropertyService {
  constructor(private pool: IDatabasePool) {}

  /**
   * Validates property creation inputs.
   */
  private validateCreateInput(input: CreatePropertyInput): void {
    if (!input.businessId) {
      throw new ValidationError('Business ID is required');
    }
    if (!input.address1 || input.address1.trim().length === 0) {
      throw new ValidationError('Property address line 1 is required');
    }
    if (!input.city || input.city.trim().length === 0) {
      throw new ValidationError('City is required');
    }
    if (!input.zipcode || input.zipcode.trim().length === 0) {
      throw new ValidationError('ZIP code is required');
    }
    // US ZIP regex: 5 digits or 5+4 digits
    const zipRegex = /^\d{5}(-\d{4})?$/;
    if (!zipRegex.test(input.zipcode.trim())) {
      throw new ValidationError(`Invalid ZIP code format '${input.zipcode}'. Expected 5 digits (e.g. 32901) or ZIP+4`);
    }
    if (input.units === undefined || input.units === null || input.units < 1) {
      throw new ValidationError('Property must have at least 1 unit (units >= 1)');
    }
    if (input.latitude !== undefined && (input.latitude < -90 || input.latitude > 90)) {
      throw new ValidationError('Latitude must be between -90 and 90');
    }
    if (input.longitude !== undefined && (input.longitude < -180 || input.longitude > 180)) {
      throw new ValidationError('Longitude must be between -180 and 180');
    }
  }

  /**
   * Creates a property and generates default unit record if units == 1.
   */
  async createProperty(input: CreatePropertyInput): Promise<Property> {
    this.validateCreateInput(input);

    return this.pool.transaction(async (client) => {
      const state = (input.state || 'FL').trim().toUpperCase().slice(0, 2);
      const units = Number(input.units);
      const name = input.name?.trim() || input.address1.trim();
      const depreciationTerm = input.depreciationTerm ?? 27.5;

      let geomSql = 'NULL';
      const params: any[] = [
        input.businessId.toString(),
        name,
        input.address1.trim(),
        input.address2?.trim() || null,
        input.city.trim(),
        state,
        input.zipcode.trim(),
        units,
        input.datePurchased || null,
        input.purchasePrice ?? null,
        input.landValue ?? null,
        depreciationTerm,
        input.yearBuilt ?? null,
        input.buildingSize ?? null,
        input.lotSize ?? null,
        input.description || null,
        input.propId ? input.propId.toString() : null,
      ];

      if (input.latitude !== undefined && input.longitude !== undefined) {
        params.push(input.longitude, input.latitude);
        geomSql = `ST_SetSRID(ST_MakePoint($${params.length - 1}, $${params.length}), 4326)`;
      }

      const insertSql = `
        INSERT INTO rnt_properties (
          business_id, name, address1, address2, city, state, zipcode, units,
          date_purchased, purchase_price, land_value, depreciation_term,
          year_built, building_size, lot_size, description, prop_id, geom
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8,
          $9, $10, $11, $12,
          $13, $14, $15, $16, $17, ${geomSql}
        )
        RETURNING
          property_id, business_id, name, address1, address2, city, state, zipcode,
          units, date_purchased, purchase_price, land_value, depreciation_term,
          year_built, building_size, lot_size, date_sold, sale_amount, note_yn,
          status, description, prop_id,
          ST_AsGeoJSON(geom)::json AS geojson,
          created_at, updated_at;
      `;

      const { rows } = await client.query(insertSql, params);
      const created = this.mapPropertyRow(rows[0]);

      // If single-unit property (units == 1), auto-generate default unit record
      if (units === 1) {
        await client.query(
          `
          INSERT INTO rnt_property_units (
            property_id, unit_name, status, target_rent
          ) VALUES ($1, $2, 'VACANT', $3)
          ON CONFLICT (property_id, unit_name) DO NOTHING;
          `,
          [created.propertyId, '1', input.purchasePrice ? null : null]
        );
      }

      return created;
    });
  }

  /**
   * Retrieves a property by ID with unit count, occupancy, and GeoJSON geometry.
   */
  async getPropertyById(id: bigint | string | number, businessId?: bigint | string | number): Promise<Property> {
    let sql = `
      SELECT
        p.property_id, p.business_id, p.name, p.address1, p.address2, p.city, p.state, p.zipcode,
        p.units, p.date_purchased, p.purchase_price, p.land_value, p.depreciation_term,
        p.year_built, p.building_size, p.lot_size, p.date_sold, p.sale_amount, p.note_yn,
        p.status, p.description, p.prop_id,
        ST_AsGeoJSON(p.geom)::json AS geojson,
        p.created_at, p.updated_at,
        COUNT(u.unit_id) AS unit_count,
        COUNT(CASE WHEN u.status = 'OCCUPIED' THEN 1 END) AS occupied_units,
        COALESCE(SUM(u.target_rent), 0) AS monthly_gross_rent,
        ROUND(
          CASE
            WHEN COUNT(u.unit_id) > 0 THEN (COUNT(CASE WHEN u.status = 'OCCUPIED' THEN 1 END)::numeric / COUNT(u.unit_id)::numeric) * 100
            ELSE 0.00
          END, 2
        ) AS occupancy_rate
      FROM rnt_properties p
      LEFT JOIN rnt_property_units u ON p.property_id = u.property_id
      WHERE p.property_id = $1
    `;
    const params: any[] = [id.toString()];

    if (businessId !== undefined) {
      params.push(businessId.toString());
      sql += ` AND p.business_id = $2`;
    }

    sql += ` GROUP BY p.property_id;`;

    const { rows } = await this.pool.query(sql, params);
    if (rows.length === 0) {
      throw new NotFoundError('Property', id);
    }

    return this.mapPropertyRow(rows[0]);
  }

  /**
   * Lists properties scoped to business ID (or all business units if omitted), with optional PostGIS bounding box and pagination.
   */
  async listProperties(
    businessId?: bigint | string | number,
    filter: PropertyFilter = {}
  ): Promise<{ properties: Property[]; total: number }> {
    const conditions: string[] = [];
    const params: any[] = [];

    if (businessId !== undefined && businessId !== null && businessId !== '' && businessId !== 'all') {
      params.push(businessId.toString());
      conditions.push(`p.business_id = $${params.length}`);
    }

    if (filter.status) {
      params.push(filter.status);
      conditions.push(`p.status = $${params.length}`);
    }

    // PostGIS Bounding Box Filter
    if (
      filter.minLng !== undefined &&
      filter.minLat !== undefined &&
      filter.maxLng !== undefined &&
      filter.maxLat !== undefined
    ) {
      params.push(filter.minLng, filter.minLat, filter.maxLng, filter.maxLat);
      const idx = params.length - 3;
      conditions.push(`p.geom && ST_MakeEnvelope($${idx}, $${idx + 1}, $${idx + 2}, $${idx + 3}, 4326)`);
    }

    const whereClause = conditions.length > 0 ? conditions.join(' AND ') : '1=1';
    const countSql = `SELECT COUNT(*) AS total FROM rnt_properties p WHERE ${whereClause};`;
    const countRes = await this.pool.query(countSql, params);
    const total = parseInt(countRes.rows[0]?.total || '0', 10);

    const limit = Math.min(filter.limit || 50, 200);
    const offset = filter.offset || 0;

    params.push(limit, offset);
    const dataSql = `
      SELECT
        p.property_id, p.business_id, p.name, p.address1, p.address2, p.city, p.state, p.zipcode,
        p.units, p.date_purchased, p.purchase_price, p.land_value, p.depreciation_term,
        p.year_built, p.building_size, p.lot_size, p.date_sold, p.sale_amount, p.note_yn,
        p.status, p.description, p.prop_id,
        ST_AsGeoJSON(p.geom)::json AS geojson,
        p.created_at, p.updated_at,
        COUNT(u.unit_id) AS unit_count,
        COUNT(CASE WHEN u.status = 'OCCUPIED' THEN 1 END) AS occupied_units,
        COALESCE(SUM(u.target_rent), 0) AS monthly_gross_rent,
        ROUND(
          CASE
            WHEN COUNT(u.unit_id) > 0 THEN (COUNT(CASE WHEN u.status = 'OCCUPIED' THEN 1 END)::numeric / COUNT(u.unit_id)::numeric) * 100
            ELSE 0.00
          END, 2
        ) AS occupancy_rate
      FROM rnt_properties p
      LEFT JOIN rnt_property_units u ON p.property_id = u.property_id
      WHERE ${whereClause}
      GROUP BY p.property_id
      ORDER BY p.property_id DESC
      LIMIT $${params.length - 1} OFFSET $${params.length};
    `;

    const { rows } = await this.pool.query(dataSql, params);
    return {
      properties: rows.map((r) => this.mapPropertyRow(r)),
      total,
    };
  }

  /**
   * Updates property with optimistic concurrency check against expectedUpdatedAt.
   */
  async updateProperty(
    id: bigint | string | number,
    businessId: bigint | string | number,
    updates: UpdatePropertyInput,
    expectedUpdatedAt: string | Date
  ): Promise<Property> {
    const formattedExpectedTime = expectedUpdatedAt instanceof Date ? expectedUpdatedAt.toISOString() : expectedUpdatedAt;

    return this.pool.transaction(async (client) => {
      // 1. Fetch current record to verify existence and optimistic concurrency lock
      const currentRes = await client.query(
        `SELECT property_id, updated_at FROM rnt_properties WHERE property_id = $1 AND business_id = $2 FOR UPDATE;`,
        [id.toString(), businessId.toString()]
      );

      if (currentRes.rows.length === 0) {
        throw new NotFoundError('Property', id);
      }

      const currentUpdatedAt = new Date(currentRes.rows[0].updated_at).toISOString();
      const expectedDateIso = new Date(formattedExpectedTime).toISOString();

      if (currentUpdatedAt !== expectedDateIso) {
        throw new ConflictError(
          `Optimistic lock failure for Property #${id}. Current timestamp: ${currentUpdatedAt}, expected: ${expectedDateIso}`
        );
      }

      // Build dynamic UPDATE statements
      const setClauses: string[] = ['updated_at = clock_timestamp()'];
      const params: any[] = [id.toString(), businessId.toString(), currentRes.rows[0].updated_at];

      if (updates.name !== undefined) {
        params.push(updates.name);
        setClauses.push(`name = $${params.length}`);
      }
      if (updates.address1 !== undefined) {
        params.push(updates.address1);
        setClauses.push(`address1 = $${params.length}`);
      }
      if (updates.address2 !== undefined) {
        params.push(updates.address2);
        setClauses.push(`address2 = $${params.length}`);
      }
      if (updates.city !== undefined) {
        params.push(updates.city);
        setClauses.push(`city = $${params.length}`);
      }
      if (updates.state !== undefined) {
        params.push(updates.state.toUpperCase().slice(0, 2));
        setClauses.push(`state = $${params.length}`);
      }
      if (updates.zipcode !== undefined) {
        params.push(updates.zipcode);
        setClauses.push(`zipcode = $${params.length}`);
      }
      if (updates.units !== undefined) {
        if (updates.units < 1) throw new ValidationError('units must be >= 1');
        params.push(updates.units);
        setClauses.push(`units = $${params.length}`);
      }
      if (updates.purchasePrice !== undefined) {
        params.push(updates.purchasePrice);
        setClauses.push(`purchase_price = $${params.length}`);
      }
      if (updates.status !== undefined) {
        params.push(updates.status);
        setClauses.push(`status = $${params.length}`);
      }
      if (updates.description !== undefined) {
        params.push(updates.description);
        setClauses.push(`description = $${params.length}`);
      }
      if (updates.latitude !== undefined && updates.longitude !== undefined) {
        params.push(updates.longitude, updates.latitude);
        setClauses.push(`geom = ST_SetSRID(ST_MakePoint($${params.length - 1}, $${params.length}), 4326)`);
      }

      const updateSql = `
        UPDATE rnt_properties
        SET ${setClauses.join(', ')}
        WHERE property_id = $1 AND business_id = $2 AND updated_at = $3
        RETURNING
          property_id, business_id, name, address1, address2, city, state, zipcode,
          units, date_purchased, purchase_price, land_value, depreciation_term,
          year_built, building_size, lot_size, date_sold, sale_amount, note_yn,
          status, description, prop_id,
          ST_AsGeoJSON(geom)::json AS geojson,
          created_at, updated_at;
      `;

      const { rows } = await client.query(updateSql, params);
      if (rows.length === 0) {
        throw new ConflictError(`Concurrent modification detected during update for Property #${id}`);
      }

      return this.mapPropertyRow(rows[0]);
    });
  }

  /**
   * Lists all units belonging to a property with their occupancy status.
   */
  async listUnitsByProperty(
    propertyId: bigint | string | number,
    businessId?: bigint | string | number
  ): Promise<PropertyUnit[]> {
    if (businessId !== undefined) {
      // Validate property belongs to business
      await this.getPropertyById(propertyId, businessId);
    }

    const sql = `
      SELECT
        unit_id, property_id, unit_name, beds, baths, sq_ft, target_rent,
        status, description, created_at, updated_at
      FROM rnt_property_units
      WHERE property_id = $1
      ORDER BY unit_name ASC;
    `;

    const { rows } = await this.pool.query(sql, [propertyId.toString()]);
    return rows.map((r) => this.mapUnitRow(r));
  }

  /**
   * Adds a rentable unit to a property.
   */
  async createUnit(
    propertyId: bigint | string | number,
    businessId: bigint | string | number,
    input: CreateUnitInput
  ): Promise<PropertyUnit> {
    if (!input.unitName || input.unitName.trim().length === 0) {
      throw new ValidationError('Unit name/number is required');
    }

    // Verify property exists and belongs to business
    await this.getPropertyById(propertyId, businessId);

    const insertSql = `
      INSERT INTO rnt_property_units (
        property_id, unit_name, beds, baths, sq_ft, target_rent, status, description
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING
        unit_id, property_id, unit_name, beds, baths, sq_ft, target_rent,
        status, description, created_at, updated_at;
    `;

    const params = [
      propertyId.toString(),
      input.unitName.trim(),
      input.beds ?? null,
      input.baths ?? null,
      input.sqFt ?? null,
      input.targetRent ?? null,
      input.status || 'VACANT',
      input.description || null,
    ];

    const { rows } = await this.pool.query(insertSql, params);
    return this.mapUnitRow(rows[0]);
  }

  /**
   * Updates unit details with optimistic locking.
   */
  async updateUnit(
    unitId: bigint | string | number,
    updates: UpdateUnitInput,
    expectedUpdatedAt?: string | Date
  ): Promise<PropertyUnit> {
    return this.pool.transaction(async (client) => {
      const currentRes = await client.query(
        `SELECT unit_id, updated_at FROM rnt_property_units WHERE unit_id = $1 FOR UPDATE;`,
        [unitId.toString()]
      );

      if (currentRes.rows.length === 0) {
        throw new NotFoundError('PropertyUnit', unitId);
      }

      if (expectedUpdatedAt) {
        const curDateIso = new Date(currentRes.rows[0].updated_at).toISOString();
        const expDateIso = new Date(expectedUpdatedAt).toISOString();
        if (curDateIso !== expDateIso) {
          throw new ConflictError(`Optimistic lock failure for Unit #${unitId}. Concurrent update occurred.`);
        }
      }

      const setClauses: string[] = ['updated_at = clock_timestamp()'];
      const params: any[] = [unitId.toString()];

      if (updates.unitName !== undefined) {
        params.push(updates.unitName.trim());
        setClauses.push(`unit_name = $${params.length}`);
      }
      if (updates.beds !== undefined) {
        params.push(updates.beds);
        setClauses.push(`beds = $${params.length}`);
      }
      if (updates.baths !== undefined) {
        params.push(updates.baths);
        setClauses.push(`baths = $${params.length}`);
      }
      if (updates.sqFt !== undefined) {
        params.push(updates.sqFt);
        setClauses.push(`sq_ft = $${params.length}`);
      }
      if (updates.targetRent !== undefined) {
        params.push(updates.targetRent);
        setClauses.push(`target_rent = $${params.length}`);
      }
      if (updates.status !== undefined) {
        params.push(updates.status);
        setClauses.push(`status = $${params.length}`);
      }
      if (updates.description !== undefined) {
        params.push(updates.description);
        setClauses.push(`description = $${params.length}`);
      }

      const sql = `
        UPDATE rnt_property_units
        SET ${setClauses.join(', ')}
        WHERE unit_id = $1
        RETURNING
          unit_id, property_id, unit_name, beds, baths, sq_ft, target_rent,
          status, description, created_at, updated_at;
      `;

      const { rows } = await client.query(sql, params);
      return this.mapUnitRow(rows[0]);
    });
  }

  private mapPropertyRow(row: any): Property {
    return {
      propertyId: row.property_id.toString(),
      businessId: row.business_id.toString(),
      name: row.name || undefined,
      address1: row.address1,
      address2: row.address2 || undefined,
      city: row.city,
      state: row.state,
      zipcode: row.zipcode,
      units: parseInt(row.units, 10),
      datePurchased: row.date_purchased ? row.date_purchased.toString() : undefined,
      purchasePrice: row.purchase_price !== null ? parseFloat(row.purchase_price) : undefined,
      landValue: row.land_value !== null ? parseFloat(row.land_value) : undefined,
      depreciationTerm: parseFloat(row.depreciation_term || '27.5'),
      yearBuilt: row.year_built !== null ? parseInt(row.year_built, 10) : undefined,
      buildingSize: row.building_size !== null ? parseFloat(row.building_size) : undefined,
      lotSize: row.lot_size !== null ? parseFloat(row.lot_size) : undefined,
      dateSold: row.date_sold ? row.date_sold.toString() : undefined,
      saleAmount: row.sale_amount !== null ? parseFloat(row.sale_amount) : undefined,
      noteYn: row.note_yn || 'N',
      status: row.status,
      description: row.description || undefined,
      propId: row.prop_id ? row.prop_id.toString() : undefined,
      geom: row.geojson || null,
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString(),
      unitCount: row.unit_count !== undefined && row.unit_count !== null ? parseInt(row.unit_count, 10) : (row.units ? parseInt(row.units, 10) : undefined),
      occupiedUnits: row.occupied_units !== undefined && row.occupied_units !== null ? parseInt(row.occupied_units, 10) : undefined,
      monthlyGrossRent: row.monthly_gross_rent !== undefined && row.monthly_gross_rent !== null ? parseFloat(row.monthly_gross_rent) : undefined,
      occupancyRate: row.occupancy_rate !== undefined && row.occupancy_rate !== null ? parseFloat(row.occupancy_rate) : undefined,
    };
  }

  private mapUnitRow(row: any): PropertyUnit {
    return {
      unitId: row.unit_id.toString(),
      propertyId: row.property_id.toString(),
      unitName: row.unit_name,
      beds: row.beds !== null ? parseFloat(row.beds) : undefined,
      baths: row.baths !== null ? parseFloat(row.baths) : undefined,
      sqFt: row.sq_ft !== null ? parseFloat(row.sq_ft) : undefined,
      targetRent: row.target_rent !== null ? parseFloat(row.target_rent) : undefined,
      status: row.status,
      description: row.description || undefined,
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString(),
    };
  }
}
