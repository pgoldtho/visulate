import { IDatabasePool } from '../../db';
import { ConflictError, DomainError, NotFoundError, ValidationError } from '../../errors';
import {
  AgreementAction,
  CreateAgreementActionInput,
  CreateTenancyAgreementInput,
  TenancyAgreement,
  TenancyAgreementSummary,
} from './tenancy.types';

export class TenancyService {
  constructor(private pool: IDatabasePool) {}

  /**
   * Creates an active lease agreement and transitions the associated unit status to 'OCCUPIED'.
   */
  async createAgreement(input: CreateTenancyAgreementInput): Promise<TenancyAgreement> {
    if (!input.businessId) {
      throw new ValidationError('businessId is required');
    }
    if (!input.unitId) {
      throw new ValidationError('unitId is required');
    }
    if (!input.tenantId) {
      throw new ValidationError('tenantId is required');
    }
    if (!input.startDate) {
      throw new ValidationError('startDate is required');
    }
    if (!input.endDate) {
      throw new ValidationError('endDate is required');
    }
    if (new Date(input.startDate) > new Date(input.endDate)) {
      throw new ValidationError('startDate cannot be after endDate');
    }
    if (input.monthlyRent === undefined || input.monthlyRent < 0) {
      throw new ValidationError('monthlyRent must be a non-negative number');
    }

    return this.pool.transaction(async (client) => {
      // 1. Verify unit exists and belongs to the given business unit via property
      const unitRes = await client.query(
        `
        SELECT u.unit_id, u.property_id, u.status, p.business_id, u.unit_name
        FROM rnt_property_units u
        JOIN rnt_properties p ON u.property_id = p.property_id
        WHERE u.unit_id = $1 FOR UPDATE;
        `,
        [input.unitId.toString()]
      );

      if (unitRes.rows.length === 0) {
        throw new NotFoundError('PropertyUnit', input.unitId);
      }

      const unit = unitRes.rows[0];
      if (unit.business_id.toString() !== input.businessId.toString()) {
        throw new DomainError(`Unit #${input.unitId} does not belong to Business Unit #${input.businessId}`);
      }

      // Check current unit occupancy
      if (unit.status === 'OCCUPIED') {
        throw new ConflictError(`Unit #${input.unitId} (${unit.unit_name}) is already OCCUPIED`);
      }

      // 2. Verify tenant exists and belongs to this business unit
      const tenantRes = await client.query(
        `SELECT tenant_id, business_id, status FROM rnt_tenant WHERE tenant_id = $1;`,
        [input.tenantId.toString()]
      );

      if (tenantRes.rows.length === 0) {
        throw new NotFoundError('Tenant', input.tenantId);
      }

      const tenant = tenantRes.rows[0];
      if (tenant.business_id.toString() !== input.businessId.toString()) {
        throw new DomainError(`Tenant #${input.tenantId} does not belong to Business Unit #${input.businessId}`);
      }

      // 3. Insert agreement record
      const insertSql = `
        INSERT INTO rnt_tenancy_agreement (
          unit_id, tenant_id, agreement_date, date_available, start_date, end_date,
          term, amount, amount_period, deposit, last_month, status
        ) VALUES (
          $1, $2, $3, $4, $5, $6,
          $7, $8, 'MONTH', $9, $10, 'ACTIVE'
        )
        RETURNING
          agreement_id, unit_id, tenant_id, agreement_date, date_available,
          start_date, end_date, term, amount, amount_period, deposit, last_month,
          discount_amount, discount_type, discount_period, ad_publish_yn,
          status, created_at, updated_at;
      `;

      const agreementDate = input.agreementDate || input.startDate;
      const termMonths = Math.max(
        1,
        Math.round((new Date(input.endDate).getTime() - new Date(input.startDate).getTime()) / (1000 * 60 * 60 * 24 * 30))
      );

      const params = [
        input.unitId.toString(),
        input.tenantId.toString(),
        agreementDate,
        input.startDate, // date_available
        input.startDate,
        input.endDate,
        termMonths,
        input.monthlyRent,
        input.deposit || 0.0,
        input.lastMonth || 0.0,
      ];

      const { rows } = await client.query(insertSql, params);
      const createdAgreement = this.mapAgreementRow(rows[0]);

      // 4. Transition unit status to OCCUPIED
      await client.query(
        `
        UPDATE rnt_property_units
        SET status = 'OCCUPIED', updated_at = clock_timestamp()
        WHERE unit_id = $1;
        `,
        [input.unitId.toString()]
      );

      // 5. If notes provided, log as agreement action
      if (input.notes) {
        await client.query(
          `
          INSERT INTO rnt_agreement_actions (
            agreement_id, action_type, cost, recoverable_yn, description
          ) VALUES ($1, 'LEASE_CREATED', 0.00, 'N', $2);
          `,
          [createdAgreement.agreementId, input.notes]
        );
      }

      return createdAgreement;
    });
  }

  /**
   * Terminates a tenancy agreement, records move-out date, and transitions the unit to 'VACANT'.
   */
  async terminateAgreement(
    agreementId: bigint | string | number,
    businessId: bigint | string | number,
    moveOutDate: string,
    notes?: string
  ): Promise<TenancyAgreement> {
    if (!moveOutDate) {
      throw new ValidationError('moveOutDate is required for lease termination');
    }

    return this.pool.transaction(async (client) => {
      // 1. Fetch agreement and verify business scoping
      const agrRes = await client.query(
        `
        SELECT ta.agreement_id, ta.unit_id, ta.status, p.business_id
        FROM rnt_tenancy_agreement ta
        JOIN rnt_property_units pu ON ta.unit_id = pu.unit_id
        JOIN rnt_properties p ON pu.property_id = p.property_id
        WHERE ta.agreement_id = $1 FOR UPDATE;
        `,
        [agreementId.toString()]
      );

      if (agrRes.rows.length === 0) {
        throw new NotFoundError('TenancyAgreement', agreementId);
      }

      const agr = agrRes.rows[0];
      if (agr.business_id.toString() !== businessId.toString()) {
        throw new DomainError(`Agreement #${agreementId} does not belong to Business Unit #${businessId}`);
      }

      if (agr.status === 'TERMINATED') {
        throw new ConflictError(`Agreement #${agreementId} is already terminated`);
      }

      // 2. Update agreement status to TERMINATED
      const updateSql = `
        UPDATE rnt_tenancy_agreement
        SET status = 'TERMINATED', end_date = $2, updated_at = clock_timestamp()
        WHERE agreement_id = $1
        RETURNING
          agreement_id, unit_id, tenant_id, agreement_date, date_available,
          start_date, end_date, term, amount, amount_period, deposit, last_month,
          discount_amount, discount_type, discount_period, ad_publish_yn,
          status, created_at, updated_at;
      `;

      const { rows } = await client.query(updateSql, [agreementId.toString(), moveOutDate]);
      const terminated = this.mapAgreementRow(rows[0]);

      // 3. Transition unit status back to VACANT
      await client.query(
        `
        UPDATE rnt_property_units
        SET status = 'VACANT', updated_at = clock_timestamp()
        WHERE unit_id = $1;
        `,
        [agr.unit_id.toString()]
      );

      // 4. Log termination event in agreement actions
      await client.query(
        `
        INSERT INTO rnt_agreement_actions (
          agreement_id, action_type, cost, recoverable_yn, description
        ) VALUES ($1, 'TERMINATION', 0.00, 'N', $2);
        `,
        [agreementId.toString(), notes || `Terminated on ${moveOutDate}`]
      );

      return terminated;
    });
  }

  /**
   * Renews an existing lease agreement with a new end date and optional rent adjustment.
   */
  async renewAgreement(
    agreementId: bigint | string | number,
    businessId: bigint | string | number,
    newEndDate: string,
    newRent?: number
  ): Promise<TenancyAgreement> {
    if (!newEndDate) {
      throw new ValidationError('newEndDate is required for renewal');
    }

    return this.pool.transaction(async (client) => {
      const agrRes = await client.query(
        `
        SELECT ta.agreement_id, ta.unit_id, ta.amount, ta.start_date, p.business_id
        FROM rnt_tenancy_agreement ta
        JOIN rnt_property_units pu ON ta.unit_id = pu.unit_id
        JOIN rnt_properties p ON pu.property_id = p.property_id
        WHERE ta.agreement_id = $1 FOR UPDATE;
        `,
        [agreementId.toString()]
      );

      if (agrRes.rows.length === 0) {
        throw new NotFoundError('TenancyAgreement', agreementId);
      }

      const agr = agrRes.rows[0];
      if (agr.business_id.toString() !== businessId.toString()) {
        throw new DomainError(`Agreement #${agreementId} does not belong to Business Unit #${businessId}`);
      }

      const updatedRent = newRent !== undefined ? newRent : parseFloat(agr.amount);
      const updateSql = `
        UPDATE rnt_tenancy_agreement
        SET end_date = $2, amount = $3, status = 'ACTIVE', updated_at = clock_timestamp()
        WHERE agreement_id = $1
        RETURNING
          agreement_id, unit_id, tenant_id, agreement_date, date_available,
          start_date, end_date, term, amount, amount_period, deposit, last_month,
          discount_amount, discount_type, discount_period, ad_publish_yn,
          status, created_at, updated_at;
      `;

      const { rows } = await client.query(updateSql, [agreementId.toString(), newEndDate, updatedRent]);
      const renewed = this.mapAgreementRow(rows[0]);

      // Log action
      await client.query(
        `
        INSERT INTO rnt_agreement_actions (
          agreement_id, action_type, cost, recoverable_yn, description
        ) VALUES ($1, 'RENEWAL', 0.00, 'N', $2);
        `,
        [agreementId.toString(), `Lease renewed through ${newEndDate} at $${updatedRent}/month`]
      );

      return renewed;
    });
  }

  /**
   * Logs an action against an agreement (inspection, violation, maintenance, notice).
   */
  async logAgreementAction(
    agreementId: bigint | string | number,
    input: CreateAgreementActionInput
  ): Promise<AgreementAction> {
    if (!input.actionType) {
      throw new ValidationError('actionType is required');
    }

    const insertSql = `
      INSERT INTO rnt_agreement_actions (
        agreement_id, action_type, cost, recoverable_yn, description, created_by
      ) VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING
        action_id, agreement_id, action_date, action_type, cost, recoverable_yn,
        description, created_by, created_at;
    `;

    const params = [
      agreementId.toString(),
      input.actionType,
      input.cost || 0.0,
      input.recoverableYn || 'N',
      input.description || null,
      input.createdBy ? input.createdBy.toString() : null,
    ];

    const { rows } = await this.pool.query(insertSql, params);
    return this.mapActionRow(rows[0]);
  }

  /**
   * Retrieves active agreements for a business unit via the ANSI view v_active_tenancy_agreements.
   */
  async listActiveAgreements(businessId: bigint | string | number): Promise<TenancyAgreementSummary[]> {
    const sql = `
      SELECT
        agreement_id, unit_id, full_address, start_date, end_date,
        monthly_rent, agreement_status, tenant_name
      FROM v_active_tenancy_agreements
      WHERE business_id = $1
      ORDER BY agreement_id DESC;
    `;

    const { rows } = await this.pool.query(sql, [businessId.toString()]);
    return rows.map((r) => ({
      agreementId: r.agreement_id.toString(),
      unitId: r.unit_id.toString(),
      propertyName: r.full_address || '',
      unitName: '',
      tenantName: r.tenant_name || 'Vacant / Unknown',
      startDate: r.start_date.toString(),
      endDate: r.end_date ? r.end_date.toString() : '',
      monthlyRent: parseFloat(r.monthly_rent),
      status: r.agreement_status,
    }));
  }

  /**
   * Retrieves a single agreement by ID.
   */
  async getAgreementById(id: bigint | string | number): Promise<TenancyAgreement> {
    const sql = `
      SELECT
        agreement_id, unit_id, tenant_id, agreement_date, date_available,
        start_date, end_date, term, amount, amount_period, deposit, last_month,
        discount_amount, discount_type, discount_period, ad_publish_yn,
        status, created_at, updated_at
      FROM rnt_tenancy_agreement
      WHERE agreement_id = $1;
    `;

    const { rows } = await this.pool.query(sql, [id.toString()]);
    if (rows.length === 0) {
      throw new NotFoundError('TenancyAgreement', id);
    }
    return this.mapAgreementRow(rows[0]);
  }

  /**
   * Lists actions for a specific agreement.
   */
  async listAgreementActions(agreementId: bigint | string | number): Promise<AgreementAction[]> {
    const sql = `
      SELECT
        action_id, agreement_id, action_date, action_type, cost, recoverable_yn,
        description, created_by, created_at
      FROM rnt_agreement_actions
      WHERE agreement_id = $1
      ORDER BY action_date DESC, action_id DESC;
    `;

    const { rows } = await this.pool.query(sql, [agreementId.toString()]);
    return rows.map((r) => this.mapActionRow(r));
  }

  private mapAgreementRow(row: any): TenancyAgreement {
    return {
      agreementId: row.agreement_id.toString(),
      unitId: row.unit_id.toString(),
      tenantId: row.tenant_id ? row.tenant_id.toString() : undefined,
      agreementDate: row.agreement_date ? row.agreement_date.toString() : undefined,
      dateAvailable: row.date_available.toString(),
      startDate: row.start_date.toString(),
      endDate: row.end_date ? row.end_date.toString() : undefined,
      term: parseInt(row.term, 10),
      monthlyRent: parseFloat(row.amount),
      amountPeriod: row.amount_period,
      deposit: parseFloat(row.deposit || '0'),
      lastMonth: parseFloat(row.last_month || '0'),
      discountAmount: parseFloat(row.discount_amount || '0'),
      discountType: row.discount_type || undefined,
      discountPeriod: parseInt(row.discount_period || '0', 10),
      adPublishYn: row.ad_publish_yn || 'N',
      status: row.status,
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString(),
    };
  }

  private mapActionRow(row: any): AgreementAction {
    return {
      actionId: row.action_id.toString(),
      agreementId: row.agreement_id.toString(),
      actionDate: new Date(row.action_date).toISOString(),
      actionType: row.action_type,
      cost: parseFloat(row.cost || '0'),
      recoverableYn: row.recoverable_yn || 'N',
      description: row.description || undefined,
      createdBy: row.created_by ? row.created_by.toString() : undefined,
      createdAt: new Date(row.created_at).toISOString(),
    };
  }
}
