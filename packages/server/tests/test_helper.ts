/// <reference path="./test_runner.d.ts" />
import { IDatabasePool } from '../src/db';
import { PoolClient, QueryResult, QueryResultRow } from 'pg';

declare global {
  function describe(name: string, fn: () => void): void;
  function it(name: string, fn: () => Promise<void> | void): void;
  function beforeEach(fn: () => Promise<void> | void): void;
  function afterEach(fn: () => Promise<void> | void): void;
}

export function mockResult<T extends QueryResultRow = any>(rows: any[], rowCount?: number): QueryResult<T> {
  return {
    command: 'SELECT',
    rowCount: rowCount !== undefined ? rowCount : rows.length,
    oid: 0,
    fields: [],
    rows: rows as T[],
  };
}

/**
 * In-Memory Mock Database Pool for hermetic, fast unit testing without an external PostgreSQL instance.
 * Emulates table state, sequence counters, PostGIS ST_SetSRID/ST_MakePoint, ST_AsGeoJSON,
 * transactions, double-entry ledger journals, and FIFO payment allocations.
 */
export class MockDatabasePool implements IDatabasePool {
  public properties: Map<string, any> = new Map();
  public units: Map<string, any> = new Map();
  public people: Map<string, any> = new Map();
  public peopleBu: Map<string, any> = new Map();
  public tenants: Map<string, any> = new Map();
  public agreements: Map<string, any> = new Map();
  public agreementActions: Map<string, any> = new Map();
  public businessUnits: Map<string, any> = new Map();

  // Navigation & Role Stores
  public userRoles: Map<string, any> = new Map();
  public menuTabs: Map<string, any> = new Map();
  public menuRoles: Map<string, any> = new Map();
  public menus: Map<string, any> = new Map();
  public menuPages: Map<string, any> = new Map();
  public menuLinks: Map<string, any> = new Map();

  // Accounting & Financial Stores
  public accounts: Map<string, any> = new Map();
  public accountPeriods: Map<string, any> = new Map();
  public paymentTypes: Map<string, any> = new Map();
  public ptRules: Map<string, any> = new Map();
  public ledgerEntries: Map<string, any> = new Map();
  public accountsReceivable: Map<string, any> = new Map();
  public payments: Map<string, any> = new Map();
  public paymentAllocations: Map<string, any> = new Map();
  public accountsPayable: Map<string, any> = new Map();
  public suppliers: Map<string, any> = new Map();

  private seq = 1000;

  constructor() {
    this.seedAccountingFixtures();
  }

  nextId(): string {
    return (++this.seq).toString();
  }

  seedAccountingFixtures(): void {
    // Business Unit 1 Accounts
    const defaultAccounts = [
      { account_id: '1', business_id: '1', account_number: '1010', account_name: 'Operating Checking', account_type: 'ASSET' },
      { account_id: '2', business_id: '1', account_number: '1100', account_name: 'Accounts Receivable', account_type: 'ASSET' },
      { account_id: '3', business_id: '1', account_number: '2010', account_name: 'Accounts Payable', account_type: 'LIABILITY' },
      { account_id: '4', business_id: '1', account_number: '2100', account_name: 'Tenant Security Deposits', account_type: 'LIABILITY' },
      { account_id: '5', business_id: '1', account_number: '4010', account_name: 'Rental Income', account_type: 'REVENUE' },
      { account_id: '6', business_id: '1', account_number: '4020', account_name: 'Late Fee Income', account_type: 'REVENUE' },
      { account_id: '7', business_id: '1', account_number: '5010', account_name: 'Repairs & Maintenance', account_type: 'EXPENSE' },
      { account_id: '8', business_id: '1', account_number: '5020', account_name: 'Utilities Expense', account_type: 'EXPENSE' },
    ];
    for (const a of defaultAccounts) this.accounts.set(a.account_id, a);

    // Payment Types
    const defaultPt = [
      { payment_type_id: '1', business_id: '1', payment_type_name: 'Rent', receivable_yn: 'Y', payable_yn: 'N', is_income: true },
      { payment_type_id: '2', business_id: '1', payment_type_name: 'Late Fee', receivable_yn: 'Y', payable_yn: 'N', is_income: true },
      { payment_type_id: '3', business_id: '1', payment_type_name: 'Plumbing & Repairs', receivable_yn: 'N', payable_yn: 'Y', is_income: false },
    ];
    for (const pt of defaultPt) this.paymentTypes.set(pt.payment_type_id, pt);

    // Posting Rules
    const defaultRules = [
      { rule_id: '1', business_id: '1', payment_type_id: '1', transaction_type: 'ARS', debit_account: '2', credit_account: '5' },
      { rule_id: '2', business_id: '1', payment_type_id: '1', transaction_type: 'ARP', debit_account: '1', credit_account: '2' },
      { rule_id: '3', business_id: '1', payment_type_id: '3', transaction_type: 'APS', debit_account: '7', credit_account: '3' },
      { rule_id: '4', business_id: '1', payment_type_id: '3', transaction_type: 'APP', debit_account: '3', credit_account: '1' },
      { rule_id: '5', business_id: '1', payment_type_id: '2', transaction_type: 'ARS', debit_account: '2', credit_account: '6' },
      { rule_id: '6', business_id: '1', payment_type_id: '2', transaction_type: 'ARP', debit_account: '1', credit_account: '2' },
    ];
    for (const r of defaultRules) this.ptRules.set(r.rule_id, r);

    // Account Periods
    this.accountPeriods.set('1', { period_id: '1', business_id: '1', start_date: '2025-01-01', end_date: '2025-12-31', closed_yn: 'Y' });
    this.accountPeriods.set('2', { period_id: '2', business_id: '1', start_date: '2026-01-01', end_date: '2026-12-31', closed_yn: 'N' });

    // Business Units (Root & Child Hierarchy)
    this.businessUnits.set('1', {
      business_id: '1',
      parent_business_id: null,
      business_name: 'Brevard Property Management LLC',
      active_yn: 'Y',
      created_at: new Date('2024-01-01'),
      updated_at: new Date('2024-01-01'),
    });
    this.businessUnits.set('2', {
      business_id: '2',
      parent_business_id: '1',
      business_name: 'Space Coast Rentals Inc',
      active_yn: 'Y',
      created_at: new Date('2024-01-01'),
      updated_at: new Date('2024-01-01'),
    });

    // Navigation & User Roles
    const roles = [
      { role_id: 1, role_name: 'ADMIN', description: 'System Administrator' },
      { role_id: 2, role_name: 'MANAGER', description: 'Property Manager' },
      { role_id: 3, role_name: 'OWNER', description: 'Property Owner' },
      { role_id: 4, role_name: 'MANAGER_OWNER', description: 'Owner Manager' },
      { role_id: 5, role_name: 'BUSINESS_OWNER', description: 'Business Owner' },
      { role_id: 6, role_name: 'BOOKKEEPING', description: 'Bookkeeper' },
      { role_id: 7, role_name: 'BUYER', description: 'Acquisition Specialist' },
    ];
    for (const r of roles) this.userRoles.set(r.role_name, r);

    const tabs = [
      { tab_name: 'home', tab_title: 'Business', parent_tab: null, display_seq: 10, tab_href: '/business/summary' },
      { tab_name: 'property_home_summary', tab_title: 'Snapshot', parent_tab: 'home', display_seq: 10, tab_href: '/business/summary' },
      { tab_name: 'property_business_units', tab_title: 'Business units', parent_tab: 'home', display_seq: 20, tab_href: '/business/units' },
      { tab_name: 'properties', tab_title: 'Properties', parent_tab: null, display_seq: 20, tab_href: '/properties' },
      { tab_name: 'financials', tab_title: 'Financials', parent_tab: null, display_seq: 30, tab_href: '/financials' },
      { tab_name: 'legacy_prop', tab_title: 'Legacy Property', parent_tab: 'home', display_seq: 30, tab_href: 'property_details.php' },
      { tab_name: 'legacy_pay', tab_title: 'Legacy Billing', parent_tab: 'home', display_seq: 40, tab_href: 'payment_receiveable.php' },
      { tab_name: 'mobi', tab_title: 'Mobile Root', parent_tab: null, display_seq: 90, tab_href: null },
      { tab_name: 'mobi_home', tab_title: 'Mobile Home', parent_tab: 'mobi', display_seq: 91, tab_href: '/mobi' },
    ];
    for (const t of tabs) this.menuTabs.set(t.tab_name, t);

    // Mappings: MANAGER gets home, properties; OWNER gets home, financials
    this.menuRoles.set('home:MANAGER', { tab_name: 'home', role_id: 2 });
    this.menuRoles.set('property_home_summary:MANAGER', { tab_name: 'property_home_summary', role_id: 2 });
    this.menuRoles.set('property_business_units:MANAGER', { tab_name: 'property_business_units', role_id: 2 });
    this.menuRoles.set('properties:MANAGER', { tab_name: 'properties', role_id: 2 });
    this.menuRoles.set('legacy_prop:MANAGER', { tab_name: 'legacy_prop', role_id: 2 });
    this.menuRoles.set('legacy_pay:MANAGER', { tab_name: 'legacy_pay', role_id: 2 });
    this.menuRoles.set('mobi:MANAGER', { tab_name: 'mobi', role_id: 2 });
    this.menuRoles.set('mobi_home:MANAGER', { tab_name: 'mobi_home', role_id: 2 });

    this.menuRoles.set('home:OWNER', { tab_name: 'home', role_id: 3 });
    this.menuRoles.set('property_home_summary:OWNER', { tab_name: 'property_home_summary', role_id: 3 });
    this.menuRoles.set('financials:OWNER', { tab_name: 'financials', role_id: 3 });

    // Level 3 Menus
    this.menus.set('home:overview', {
      tab_name: 'home',
      menu_name: 'overview',
      parent_tab: null,
      menu_title: 'Portfolio Overview',
      display_seq: 10,
    });
    this.menuPages.set('home:overview:dashboard:1', {
      tab_name: 'home',
      menu_name: 'overview',
      page_name: 'dashboard',
      sub_page: '1',
      page_title: 'Executive Dashboard',
      display_seq: 10,
      header_content: '<h1>Executive Metrics</h1>',
      body_content: '<p>Consolidated operational summary</p>',
    });
    this.menuLinks.set('home:overview:External Report', {
      tab_name: 'home',
      menu_name: 'overview',
      link_title: 'External Report',
      link_url: 'https://visulate.com/reports',
      display_seq: 10,
    });
  }

  async query<T extends QueryResultRow = any>(sql: string, params: any[] = []): Promise<QueryResult<T>> {
    const trimmed = sql.trim().replace(/\s+/g, ' ');

    // 1. SELECT 1 healthcheck
    if (trimmed.startsWith('SELECT 1')) {
      return mockResult<T>([{ '?column?': 1 }], 1);
    }

    // 2. INSERT INTO rnt_properties
    if (trimmed.includes('INSERT INTO rnt_properties')) {
      const id = this.nextId();
      const now = new Date();
      let geojson = null;
      if (trimmed.includes('ST_SetSRID')) {
        const lng = params[params.length - 2];
        const lat = params[params.length - 1];
        geojson = { type: 'Point', coordinates: [lng, lat] };
      }

      const prop = {
        property_id: id,
        business_id: params[0],
        name: params[1],
        address1: params[2],
        address2: params[3],
        city: params[4],
        state: params[5],
        zipcode: params[6],
        units: params[7],
        date_purchased: params[8],
        purchase_price: params[9],
        land_value: params[10],
        depreciation_term: params[11],
        year_built: params[12],
        building_size: params[13],
        lot_size: params[14],
        date_sold: null,
        sale_amount: null,
        note_yn: 'N',
        status: 'ACTIVE',
        description: params[15],
        prop_id: params[16],
        geojson,
        created_at: now,
        updated_at: now,
      };
      this.properties.set(id, prop);
      return mockResult<T>([prop], 1);
    }

    // 3. SELECT FROM rnt_properties WHERE property_id = $1
    if (trimmed.includes('FROM rnt_properties p') && trimmed.includes('p.property_id = $1')) {
      const id = params[0]?.toString();
      const prop = this.properties.get(id);
      if (!prop) {
        return mockResult<T>([]);
      }
      if (params.length > 1 && prop.business_id.toString() !== params[1].toString()) {
        return mockResult<T>([]);
      }
      const pUnits = Array.from(this.units.values()).filter((u) => u.property_id === id);
      const unitCount = pUnits.length;
      const occupiedUnits = pUnits.filter((u) => u.status === 'OCCUPIED').length;
      const monthlyGrossRent = pUnits.reduce((sum, u) => sum + (parseFloat(u.target_rent) || 0), 0);
      const occupancyRate = unitCount > 0 ? Math.round((occupiedUnits / unitCount) * 100) : 0;
      return mockResult<T>([{
        ...prop,
        unit_count: unitCount,
        occupied_units: occupiedUnits,
        monthly_gross_rent: monthlyGrossRent,
        occupancy_rate: occupancyRate,
      }], 1);
    }

    // 4. SELECT FROM rnt_properties (List / Count)
    if (trimmed.includes('FROM rnt_properties p') && (trimmed.includes('SELECT COUNT(*) AS total') || trimmed.includes('GROUP BY p.property_id'))) {
      let matches = Array.from(this.properties.values());
      if (trimmed.includes('p.business_id = $1') && params[0]) {
        const bid = params[0]?.toString();
        matches = matches.filter((p) => p.business_id.toString() === bid);
      }

      if (trimmed.includes('p.status = $')) {
        const statusIdx = params.findIndex((p, i) => i > 0 && typeof p === 'string' && p.length < 20);
        if (statusIdx !== -1) {
          matches = matches.filter((p) => p.status === params[statusIdx]);
        }
      }

      if (trimmed.includes('SELECT COUNT(*) AS total')) {
        return mockResult<T>([{ total: matches.length.toString() }], 1);
      }

      const rows = matches.map((p) => {
        const pUnits = Array.from(this.units.values()).filter((u) => u.property_id === p.property_id);
        const unitCount = pUnits.length;
        const occupiedUnits = pUnits.filter((u) => u.status === 'OCCUPIED').length;
        const monthlyGrossRent = pUnits.reduce((sum, u) => sum + (parseFloat(u.target_rent) || 0), 0);
        const occupancyRate = unitCount > 0 ? Math.round((occupiedUnits / unitCount) * 100) : 0;
        return {
          ...p,
          unit_count: unitCount,
          occupied_units: occupiedUnits,
          monthly_gross_rent: monthlyGrossRent,
          occupancy_rate: occupancyRate,
        };
      });
      return mockResult<T>(rows, rows.length);
    }

    // 5. UPDATE rnt_properties FOR UPDATE / lock check
    if (trimmed.includes('SELECT property_id, updated_at FROM rnt_properties WHERE property_id = $1')) {
      const id = params[0]?.toString();
      const prop = this.properties.get(id);
      if (!prop) return mockResult<T>([]);
      if (params[1] && prop.business_id.toString() !== params[1].toString()) {
        return mockResult<T>([]);
      }
      return mockResult<T>([{ property_id: prop.property_id, updated_at: prop.updated_at }], 1);
    }

    // 6. UPDATE rnt_properties SET ...
    if (trimmed.includes('UPDATE rnt_properties')) {
      const id = params[0]?.toString();
      const prop = this.properties.get(id);
      if (!prop) return mockResult<T>([]);

      const expectedDate = new Date(params[2]).getTime();
      const actualDate = new Date(prop.updated_at).getTime();
      if (Math.abs(expectedDate - actualDate) > 5) {
        return mockResult<T>([]);
      }

      const updatedNow = new Date(Date.now() + 50);
      prop.updated_at = updatedNow;
      if (trimmed.includes('name = $')) prop.name = params[3];
      return mockResult<T>([prop], 1);
    }

    // 7. INSERT INTO rnt_property_units
    if (trimmed.includes('INSERT INTO rnt_property_units')) {
      const id = this.nextId();
      const now = new Date();
      const unit = {
        unit_id: id,
        property_id: params[0]?.toString(),
        unit_name: params[1],
        beds: params[2] ?? null,
        baths: params[3] ?? null,
        square_feet: params[4] ?? null,
        target_rent: params[5] ?? null,
        status: params[6] || 'VACANT',
        created_at: now,
        updated_at: now,
      };
      this.units.set(id, unit);
      return mockResult<T>([unit], 1);
    }

    // 8. SELECT FROM rnt_property_units WHERE property_id = $1
    if (trimmed.includes('FROM rnt_property_units') && trimmed.includes('property_id = $1')) {
      const pid = params[0]?.toString();
      const rows = Array.from(this.units.values()).filter((u) => u.property_id === pid);
      return mockResult<T>(rows, rows.length);
    }

    // 9. SELECT FROM rnt_property_units WHERE unit_id = $1
    if (trimmed.includes('FROM rnt_property_units') && (trimmed.includes('unit_id = $1') || trimmed.includes('u.unit_id = $1'))) {
      const uid = params[0]?.toString();
      const unit = this.units.get(uid);
      if (!unit) return mockResult<T>([]);
      const prop = this.properties.get(unit.property_id);
      return mockResult<T>([{ ...unit, business_id: prop ? prop.business_id : '1' }], 1);
    }

    // 10. UPDATE rnt_property_units
    if (trimmed.includes('UPDATE rnt_property_units')) {
      const uid = params[0]?.toString();
      const unit = this.units.get(uid);
      if (unit) {
        if (trimmed.includes("status = 'OCCUPIED'")) unit.status = 'OCCUPIED';
        if (trimmed.includes("status = 'VACANT'")) unit.status = 'VACANT';
        unit.updated_at = new Date();
      }
      return mockResult<T>(unit ? [unit] : [], unit ? 1 : 0);
    }

    // 11. INSERT INTO rnt_people_bu
    if (trimmed.includes('INSERT INTO rnt_people_bu')) {
      const pbu = {
        people_id: params[0]?.toString(),
        business_id: params[1]?.toString(),
        created_at: new Date(),
      };
      this.peopleBu.set(`${pbu.people_id}_${pbu.business_id}`, pbu);
      this.peopleBu.set(`${pbu.people_id}-${pbu.business_id}`, pbu);
      return mockResult<T>([pbu], 1);
    }

    // 12. INSERT INTO rnt_people
    if (trimmed.includes('INSERT INTO rnt_people')) {
      const id = this.nextId();
      const now = new Date();
      const person = {
        people_id: id,
        first_name: params[0],
        last_name: params[1],
        ssn: params[2] || null,
        tax_id: params[3] || null,
        email: params[4] || null,
        phone1: params[5] || null,
        phone2: params[6] || null,
        address1: params[7] || null,
        city: params[8] || null,
        state: params[9] || null,
        zipcode: params[10] || null,
        notes: params[11] || null,
        created_at: now,
        updated_at: now,
      };
      this.people.set(id, person);
      return mockResult<T>([person], 1);
    }

    // 12b. SELECT FROM rnt_people
    if (trimmed.includes('FROM rnt_people') && (trimmed.includes('people_id = $1') || trimmed.includes('p.people_id = $1'))) {
      const pid = params[0]?.toString();
      const person = this.people.get(pid);
      if (!person) return mockResult<T>([]);
      return mockResult<T>([person], 1);
    }

    // 12b. WITH RECURSIVE accessible_bus
    if (trimmed.includes('WITH RECURSIVE accessible_bus')) {
      const rootId = params[0]?.toString();
      const resolved = new Set<string>();
      if (rootId) {
        resolved.add(rootId);
        let added = true;
        while (added) {
          added = false;
          for (const bu of this.businessUnits.values()) {
            if (bu.parent_business_id && resolved.has(bu.parent_business_id.toString()) && !resolved.has(bu.business_id.toString())) {
              resolved.add(bu.business_id.toString());
              added = true;
            }
          }
        }
      }
      const rows = Array.from(resolved).map((id) => ({ business_id: id }));
      return mockResult<T>(rows, rows.length);
    }

    // 12c. Deletion Guard Checks
    if (trimmed.includes('FROM rnt_business_units') && trimmed.includes('WHERE parent_business_id = $1 LIMIT 1')) {
      const parentId = params[0]?.toString();
      const child = Array.from(this.businessUnits.values()).find((b) => b.parent_business_id === parentId);
      return mockResult<T>(child ? [{ 1: 1 }] : []);
    }
    if (trimmed.includes('FROM rnt_properties') && trimmed.includes('WHERE business_id = $1 LIMIT 1')) {
      const buId = params[0]?.toString();
      const prop = Array.from(this.properties.values()).find((p) => p.business_id === buId);
      return mockResult<T>(prop ? [{ 1: 1 }] : []);
    }
    if (trimmed.includes('FROM rnt_user_assignments') && trimmed.includes('WHERE business_id = $1 LIMIT 1')) {
      return mockResult<T>([]);
    }
    if (trimmed.includes('FROM rnt_ledger_entries') && trimmed.includes('WHERE business_id = $1 LIMIT 1')) {
      const buId = params[0]?.toString();
      const entry = Array.from(this.ledgerEntries.values()).find((l) => l.business_id === buId);
      return mockResult<T>(entry ? [{ 1: 1 }] : []);
    }

    // 12d. SELECT FROM rnt_business_units
    if (trimmed.includes('FROM rnt_business_units bu') && trimmed.includes('LEFT JOIN rnt_properties p') && trimmed.includes('bu.business_id = ANY($1)')) {
      const ids = (params[0] as string[]).map(String);
      const rows: any[] = [];
      for (const id of ids) {
        const bu = this.businessUnits.get(id);
        if (!bu) continue;
        const buProps = Array.from(this.properties.values()).filter((p) => p.business_id === id);
        if (buProps.length === 0) {
          rows.push({
            business_id: bu.business_id,
            business_name: bu.business_name,
            parent_business_id: bu.parent_business_id,
            property_id: null,
            property_name: null,
            address1: null,
          });
        } else {
          for (const p of buProps) {
            rows.push({
              business_id: bu.business_id,
              business_name: bu.business_name,
              parent_business_id: bu.parent_business_id,
              property_id: p.property_id,
              property_name: p.name,
              address1: p.address1,
            });
          }
        }
      }
      return mockResult<T>(rows, rows.length);
    }

    if (trimmed.includes('FROM rnt_business_units') && trimmed.includes('LOWER(business_name) = LOWER(')) {
      const name = params[params.length - 1]?.toString().toLowerCase();
      const parentId = params.length > 1 && trimmed.includes('parent_business_id =') ? params[params.length - 2]?.toString() : null;
      const excludeId = trimmed.includes('business_id <> $1') ? params[0]?.toString() : null;

      const duplicates = Array.from(this.businessUnits.values()).filter((b) => {
        if (excludeId && b.business_id === excludeId) return false;
        if (b.business_name?.toLowerCase() !== name) return false;
        const bParent = b.parent_business_id ? b.parent_business_id.toString() : null;
        return bParent === parentId;
      });
      return mockResult<T>(duplicates.length > 0 ? [{ 1: 1 }] : []);
    }

    if (trimmed.includes('FROM rnt_business_units') && (trimmed.includes('WHERE business_id = $1') || trimmed.includes('WHERE business_id = $1 FOR UPDATE'))) {
      const buId = params[0]?.toString();
      const bu = this.businessUnits.get(buId);
      return mockResult<T>(bu ? [bu] : []);
    }

    if (trimmed.includes('FROM rnt_business_units')) {
      if (trimmed.includes('bu.business_id = $1')) {
        const buId = params[0]?.toString();
        const bu = this.businessUnits.get(buId);
        if (!bu) return mockResult<T>([]);
        let propCount = 0;
        for (const p of this.properties.values()) {
          if (p.business_id === buId) propCount++;
        }
        return mockResult<T>([{ ...bu, property_count: propCount }], 1);
      }
      let list = Array.from(this.businessUnits.values());
      if (trimmed.includes("bu.active_yn = 'Y'")) {
        list = list.filter((b) => b.active_yn === 'Y');
      }
      const results = list.map((bu) => {
        let propCount = 0;
        for (const p of this.properties.values()) {
          if (p.business_id === bu.business_id) propCount++;
        }
        return { ...bu, property_count: propCount };
      });
      return mockResult<T>(results, results.length);
    }

    // 12e. UPDATE rnt_business_units
    if (trimmed.includes('UPDATE rnt_business_units')) {
      const name = params[0];
      const parentId = params[1]?.toString() || null;
      const activeYn = params[2] || 'Y';
      const buId = params[3]?.toString();
      const bu = this.businessUnits.get(buId);
      if (bu) {
        bu.business_name = name;
        bu.parent_business_id = parentId;
        bu.active_yn = activeYn;
        bu.updated_at = new Date();
      }
      return mockResult<T>(bu ? [bu] : []);
    }

    // 12f. DELETE FROM rnt_business_units
    if (trimmed.includes('DELETE FROM rnt_business_units WHERE business_id = $1')) {
      const buId = params[0]?.toString();
      this.businessUnits.delete(buId);
      return mockResult<T>([], 1);
    }

    // 12g. INSERT INTO rnt_business_units
    if (trimmed.includes('INSERT INTO rnt_business_units')) {
      const id = this.nextId();
      const now = new Date();
      const bu = {
        business_id: id,
        parent_business_id: params[0]?.toString() || null,
        business_name: params[1],
        active_yn: params[2] || 'Y',
        created_at: now,
        updated_at: now,
      };
      this.businessUnits.set(id, bu);
      return mockResult<T>([bu], 1);
    }

    // 12h. SELECT FROM v_business_units_hierarchy
    if (trimmed.includes('FROM v_business_units_hierarchy')) {
      const allBus = Array.from(this.businessUnits.values());
      const rows: any[] = [];
      const traverse = (parentId: string | null, path: string[], level: number, rootId: string, rootName: string) => {
        const children = allBus.filter((b) => (b.parent_business_id ? b.parent_business_id.toString() : null) === parentId);
        for (const child of children) {
          const currentPath = [...path, child.business_id.toString()];
          const cRootId = parentId === null ? child.business_id.toString() : rootId;
          const cRootName = parentId === null ? child.business_name : rootName;
          rows.push({
            business_id: child.business_id.toString(),
            parent_business_id: child.parent_business_id ? child.parent_business_id.toString() : null,
            business_name: child.business_name,
            level_business: level,
            hierarchy_path: currentPath,
            root_portfolio_id: cRootId,
            root_portfolio_name: cRootName,
            active_yn: child.active_yn || 'Y',
          });
          traverse(child.business_id.toString(), currentPath, level + 1, cRootId, cRootName);
        }
      };
      traverse(null, [], 1, '', '');
      return mockResult<T>(rows, rows.length);
    }

    // 12f. Navigation: SELECT FROM rnt_user_roles
    if (trimmed.includes('FROM rnt_user_roles')) {
      if (trimmed.includes('UPPER(role_name) = $1') || trimmed.includes('UPPER(role_name) = UPPER($1)')) {
        const queryRole = params[0]?.toString().toUpperCase();
        const role = this.userRoles.get(queryRole);
        return mockResult<T>(role ? [role] : []);
      }
      const roles = Array.from(this.userRoles.values());
      return mockResult<T>(roles, roles.length);
    }

    // 12g. Navigation: SELECT FROM rnt_menu_tabs
    if (trimmed.includes('FROM rnt_menu_tabs')) {
      const isMobileTab = (t: any) => {
        const name = (t.tab_name || '').toLowerCase();
        const parent = (t.parent_tab || '').toLowerCase();
        return name === 'mobi' || name === 'pc' || parent === 'mobi' || name.startsWith('mobi_');
      };
      const cleanTab = (t: any) => ({
        ...t,
        parent_tab: t.parent_tab && t.parent_tab.toLowerCase() === 'pc' ? null : t.parent_tab,
      });

      if (trimmed.includes('rnt_menu_roles') && trimmed.includes('UPPER(ur.role_name) = UPPER($1)')) {
        const roleName = params[0]?.toString().toUpperCase();
        const permittedTabs: any[] = [];
        for (const [key, mr] of this.menuRoles.entries()) {
          if (key.endsWith(`:${roleName}`)) {
            const tab = this.menuTabs.get(mr.tab_name);
            if (tab && !isMobileTab(tab)) permittedTabs.push(cleanTab(tab));
          }
        }
        return mockResult<T>(permittedTabs, permittedTabs.length);
      }
      if (trimmed.includes('LOWER(tab_name) = LOWER($1)')) {
        const target = params[0]?.toString().toLowerCase();
        const found = Array.from(this.menuTabs.values())
          .filter((t) => (t.tab_name || '').toLowerCase() === target && !isMobileTab(t))
          .map(cleanTab);
        return mockResult<T>(found, found.length);
      }
      if (trimmed.includes('tab_name = ANY($1)')) {
        const names = params[0] as string[];
        const matched = names
          .map((n) => this.menuTabs.get(n))
          .filter(Boolean)
          .filter((t) => !isMobileTab(t))
          .map(cleanTab);
        return mockResult<T>(matched, matched.length);
      }
      const allTabs = Array.from(this.menuTabs.values())
        .filter((t) => !isMobileTab(t))
        .map(cleanTab);
      return mockResult<T>(allTabs, allTabs.length);
    }

    // 12h. Navigation: SELECT FROM rnt_menus
    if (trimmed.includes('FROM rnt_menus')) {
      const tabName = (params[0]?.toString() || '').toLowerCase();
      const menus = Array.from(this.menus.values()).filter(
        (m) =>
          (m.tab_name || '').toLowerCase() === tabName ||
          (m.parent_tab || '').toLowerCase() === tabName
      );
      return mockResult<T>(menus, menus.length);
    }

    // 12i. Navigation: SELECT FROM rnt_menu_pages
    if (trimmed.includes('FROM rnt_menu_pages')) {
      if (trimmed.includes('LOWER(page_name) = LOWER($3)') || trimmed.includes('WHERE tab_name = $1 AND menu_name = $2 AND page_name = $3')) {
        const t = (params[0]?.toString() || '').toLowerCase();
        const m = (params[1]?.toString() || '').toLowerCase();
        const p = (params[2]?.toString() || '').toLowerCase();
        const s = params[3] !== undefined ? params[3]?.toString().toLowerCase() : null;
        const pages = Array.from(this.menuPages.values()).filter(
          (row) =>
            row.tab_name.toLowerCase() === t &&
            row.menu_name.toLowerCase() === m &&
            row.page_name.toLowerCase() === p &&
            (s === null || (row.sub_page || '1').toLowerCase() === s)
        );
        return mockResult<T>(pages, pages.length);
      }
      if (Array.isArray(params[0])) {
        const names = new Set((params[0] as string[]).map((n) => n.toLowerCase()));
        const pages = Array.from(this.menuPages.values()).filter((p) =>
          names.has((p.tab_name || '').toLowerCase())
        );
        return mockResult<T>(pages, pages.length);
      }
      const tabName = (params[0]?.toString() || '').toLowerCase();
      const pages = Array.from(this.menuPages.values()).filter(
        (p) => (p.tab_name || '').toLowerCase() === tabName
      );
      return mockResult<T>(pages, pages.length);
    }

    // 12j. Navigation: SELECT FROM rnt_menu_links
    if (trimmed.includes('FROM rnt_menu_links')) {
      if (Array.isArray(params[0])) {
        const names = new Set((params[0] as string[]).map((n) => n.toLowerCase()));
        const links = Array.from(this.menuLinks.values()).filter((l) =>
          names.has((l.tab_name || '').toLowerCase())
        );
        return mockResult<T>(links, links.length);
      }
      const tabName = (params[0]?.toString() || '').toLowerCase();
      const links = Array.from(this.menuLinks.values()).filter(
        (l) => (l.tab_name || '').toLowerCase() === tabName
      );
      return mockResult<T>(links, links.length);
    }

    // 12k. Navigation Mutations
    if (trimmed.includes('INSERT INTO rnt_menu_tabs')) {
      const tab = {
        tab_name: params[0],
        tab_title: params[1],
        parent_tab: params[2] || null,
        display_seq: Number(params[3] || 0),
        tab_href: params[4] || null,
        created_at: new Date(),
        updated_at: new Date(),
      };
      this.menuTabs.set(tab.tab_name, tab);
      return mockResult<T>([tab], 1);
    }
    if (trimmed.includes('DELETE FROM rnt_menu_tabs WHERE tab_name = $1')) {
      const tabName = params[0];
      const existed = this.menuTabs.delete(tabName);
      for (const [k, v] of this.menuRoles.entries()) {
        if (v.tab_name === tabName) this.menuRoles.delete(k);
      }
      for (const [k, v] of this.menus.entries()) {
        if (v.tab_name === tabName) this.menus.delete(k);
      }
      return mockResult<T>([], existed ? 1 : 0);
    }
    if (trimmed.includes('INSERT INTO rnt_menu_roles')) {
      this.menuRoles.set(`${params[0]}:${params[1]}`, { tab_name: params[0], role_id: params[1] });
      return mockResult<T>([], 1);
    }
    if (trimmed.includes('INSERT INTO rnt_menus')) {
      const menu = {
        tab_name: params[0],
        menu_name: params[1],
        parent_tab: params[2] || null,
        menu_title: params[3],
        display_seq: Number(params[4] || 0),
        created_at: new Date(),
        updated_at: new Date(),
      };
      this.menus.set(`${menu.tab_name}:${menu.menu_name}`, menu);
      return mockResult<T>([menu], 1);
    }
    if (trimmed.includes('DELETE FROM rnt_menus WHERE tab_name = $1 AND menu_name = $2')) {
      const key = `${params[0]}:${params[1]}`;
      const existed = this.menus.delete(key);
      return mockResult<T>([], existed ? 1 : 0);
    }
    if (trimmed.includes('INSERT INTO rnt_menu_pages')) {
      const page = {
        tab_name: params[0],
        menu_name: params[1],
        page_name: params[2],
        sub_page: params[3] || '1',
        page_title: params[4],
        display_seq: Number(params[5] || 0),
        header_content: params[6] || null,
        body_content: params[7] || null,
        created_at: new Date(),
        updated_at: new Date(),
      };
      this.menuPages.set(`${page.tab_name}:${page.menu_name}:${page.page_name}:${page.sub_page}`, page);
      return mockResult<T>([page], 1);
    }
    if (trimmed.includes('DELETE FROM rnt_menu_pages WHERE tab_name = $1 AND menu_name = $2 AND page_name = $3')) {
      const key = `${params[0]}:${params[1]}:${params[2]}:${params[3] || '1'}`;
      const existed = this.menuPages.delete(key);
      return mockResult<T>([], existed ? 1 : 0);
    }
    if (trimmed.includes('INSERT INTO rnt_menu_links')) {
      const link = {
        tab_name: params[0],
        menu_name: params[1],
        link_title: params[2],
        link_url: params[3],
        display_seq: Number(params[4] || 0),
        created_at: new Date(),
        updated_at: new Date(),
      };
      this.menuLinks.set(`${link.tab_name}:${link.menu_name}:${link.link_title}`, link);
      return mockResult<T>([link], 1);
    }
    if (trimmed.includes('DELETE FROM rnt_menu_links WHERE tab_name = $1 AND menu_name = $2 AND link_title = $3')) {
      const key = `${params[0]}:${params[1]}:${params[2]}`;
      const existed = this.menuLinks.delete(key);
      return mockResult<T>([], existed ? 1 : 0);
    }

    // 13. INSERT INTO rnt_tenant
    if (trimmed.includes('INSERT INTO rnt_tenant')) {
      const id = this.nextId();
      const now = new Date();
      const tenant = {
        tenant_id: id,
        people_id: params[0]?.toString(),
        business_id: params[1]?.toString(),
        deposit_balance: params[2] ?? 0.0,
        emergency_contact: params[3] ?? null,
        emergency_phone: params[4] ?? null,
        employer_name: params[5] ?? null,
        monthly_income: params[6] ?? null,
        status: params[7] || 'ACTIVE',
        created_at: now,
        updated_at: now,
      };
      this.tenants.set(id, tenant);
      return mockResult<T>([tenant], 1);
    }

    // 14. SELECT FROM rnt_tenant WHERE tenant_id = $1
    if (trimmed.includes('FROM rnt_tenant') && trimmed.includes('tenant_id = $1')) {
      const tid = params[0]?.toString();
      const tenant = this.tenants.get(tid);
      if (!tenant) return mockResult<T>([]);
      const person = this.people.get(tenant.people_id);
      return mockResult<T>([{ ...tenant, first_name: person?.first_name, last_name: person?.last_name }], 1);
    }

    // 15. SELECT FROM rnt_tenant WHERE business_id = $1
    if (trimmed.includes('FROM rnt_tenant') && trimmed.includes('business_id = $1')) {
      const bid = params[0]?.toString();
      const rows = Array.from(this.tenants.values())
        .filter((t) => t.business_id === bid)
        .map((t) => {
          const person = this.people.get(t.people_id);
          return { ...t, first_name: person?.first_name, last_name: person?.last_name };
        });
      return mockResult<T>(rows, rows.length);
    }

    // 16. INSERT INTO rnt_tenancy_agreement
    if (trimmed.includes('INSERT INTO rnt_tenancy_agreement')) {
      const id = this.nextId();
      const now = new Date();
      const agr = {
        agreement_id: id,
        unit_id: params[0]?.toString(),
        tenant_id: params[1]?.toString(),
        agreement_date: params[2],
        date_available: params[3],
        start_date: params[4],
        end_date: params[5] || null,
        term: params[6],
        amount: params[7],
        amount_period: 'MONTH',
        deposit: params[8] || 0.0,
        last_month: params[9] || 0.0,
        discount_amount: null,
        discount_type: null,
        discount_period: null,
        ad_publish_yn: 'N',
        status: 'ACTIVE',
        created_at: now,
        updated_at: now,
      };
      this.agreements.set(id, agr);
      return mockResult<T>([agr], 1);
    }

    // 17. SELECT FROM rnt_tenancy_agreement ta JOIN rnt_property_units pu
    if (
      trimmed.includes('FROM rnt_tenancy_agreement ta') &&
      trimmed.includes('JOIN rnt_property_units pu') &&
      (trimmed.includes('WHERE ta.agreement_id = $1') || trimmed.includes('WHERE agreement_id = $1'))
    ) {
      const aid = params[0]?.toString();
      const agr = this.agreements.get(aid);
      if (!agr) return mockResult<T>([]);
      const unit = this.units.get(agr.unit_id);
      const prop = unit ? this.properties.get(unit.property_id) : null;
      return mockResult<T>([
        {
          agreement_id: agr.agreement_id,
          unit_id: agr.unit_id,
          status: agr.status,
          amount: agr.amount,
          start_date: agr.start_date,
          end_date: agr.end_date,
          business_id: prop ? prop.business_id : '1',
        },
      ], 1);
    }

    // 18. UPDATE rnt_tenancy_agreement
    if (trimmed.includes('UPDATE rnt_tenancy_agreement')) {
      const aid = params[0]?.toString();
      const agr = this.agreements.get(aid);
      if (agr) {
        if (trimmed.includes("status = 'TERMINATED'")) {
          agr.status = 'TERMINATED';
          agr.end_date = params[1];
        }
        agr.updated_at = new Date();
      }
      return mockResult<T>(agr ? [agr] : [], agr ? 1 : 0);
    }

    // 19. rnt_agreement_actions INSERT
    if (trimmed.includes('INSERT INTO rnt_agreement_actions')) {
      const id = this.nextId();
      let actionType = params[1] || 'GENERAL';
      let cost = params[2] || 0.0;
      let recoverableYn = params[3] || 'N';
      let description = params[4] || null;
      let createdBy = params[5] || null;

      if (trimmed.includes("'TERMINATION'")) {
        actionType = 'TERMINATION';
        description = params[1] || null;
        cost = 0.0;
        recoverableYn = 'N';
      } else if (trimmed.includes("'LEASE_CREATED'")) {
        actionType = 'LEASE_CREATED';
        description = params[1] || null;
        cost = 0.0;
        recoverableYn = 'N';
      } else if (trimmed.includes("'RENEWAL'")) {
        actionType = 'RENEWAL';
        description = params[1] || null;
        cost = 0.0;
        recoverableYn = 'N';
      }

      const action = {
        action_id: id,
        agreement_id: params[0]?.toString(),
        action_date: new Date(),
        action_type: actionType,
        cost,
        recoverable_yn: recoverableYn,
        description,
        created_by: createdBy,
        created_at: new Date(),
      };
      this.agreementActions.set(id, action);
      return mockResult<T>([action], 1);
    }

    // 19b. SELECT FROM rnt_agreement_actions
    if (trimmed.includes('FROM rnt_agreement_actions') && trimmed.includes('agreement_id = $1')) {
      const aid = params[0]?.toString();
      const rows = Array.from(this.agreementActions.values()).filter((a) => a.agreement_id === aid);
      return mockResult<T>(rows, rows.length);
    }

    // 20. v_active_tenancy_agreements
    if (trimmed.includes('FROM v_active_tenancy_agreements')) {
      const bid = params[0]?.toString();
      const list = Array.from(this.agreements.values())
        .filter((a) => a.status === 'ACTIVE')
        .map((a) => {
          const unit = this.units.get(a.unit_id);
          const prop = unit ? this.properties.get(unit.property_id) : null;
          const tenant = this.tenants.get(a.tenant_id);
          const person = tenant ? this.people.get(tenant.people_id) : null;
          return {
            agreement_id: a.agreement_id,
            unit_id: a.unit_id,
            full_address: prop ? `${prop.address1} Unit ${unit?.unit_name}` : '',
            start_date: a.start_date,
            end_date: a.end_date,
            monthly_rent: a.amount,
            agreement_status: a.status,
            tenant_name: person ? `${person.first_name} ${person.last_name}` : 'Tenant',
            business_id: prop ? prop.business_id : '1',
          };
        })
        .filter((item) => !bid || item.business_id.toString() === bid);

      return mockResult<T>(list, list.length);
    }

    // -------------------------------------------------------------------------
    // ACCOUNTING & FINANCIAL QUERIES
    // -------------------------------------------------------------------------

    // 21. Check closed period
    if (trimmed.includes('FROM rnt_account_periods')) {
      const bId = params[0]?.toString();
      const date = params[1]?.toString();
      const found = Array.from(this.accountPeriods.values()).find(
        (p) =>
          p.business_id === bId &&
          p.closed_yn === 'Y' &&
          p.start_date <= date &&
          (!p.end_date || p.end_date >= date)
      );
      return mockResult<T>(found ? [found] : [], found ? 1 : 0);
    }

    // 22. Query posting rule
    if (trimmed.includes('FROM rnt_pt_rules')) {
      const bId = params[0]?.toString();
      const ptId = params[1]?.toString();
      const txn = params[2]?.toString();
      const rule = Array.from(this.ptRules.values()).find(
        (r) => r.business_id === bId && r.payment_type_id === ptId && r.transaction_type === txn
      );
      return mockResult<T>(rule ? [rule] : [], rule ? 1 : 0);
    }

    // 23. Insert ledger entry
    if (trimmed.startsWith('INSERT INTO rnt_ledger_entries')) {
      const id = this.nextId();
      const entry = {
        ledger_id: id,
        business_id: params[0]?.toString(),
        entry_date: params[1]?.toString(),
        description: params[2],
        debit_account: params[3]?.toString(),
        credit_account: params[4]?.toString(),
        amount: parseFloat(params[5]),
        payment_type_id: params[6]?.toString() || null,
        property_id: params[7]?.toString() || null,
        ar_id: params[8]?.toString() || null,
        ap_id: params[9]?.toString() || null,
        pay_alloc_id: params[10]?.toString() || null,
      };
      this.ledgerEntries.set(id, entry);
      return mockResult<T>([{ ledger_id: id }], 1);
    }

    // 24. Trial balance query
    if (trimmed.includes('WITH debits AS') && trimmed.includes('FROM rnt_accounts')) {
      const bId = params[0]?.toString();
      const month = params[1];
      const rows = Array.from(this.accounts.values())
        .filter((a) => a.business_id === bId)
        .map((a) => {
          let deb = 0;
          let cred = 0;
          for (const le of Array.from(this.ledgerEntries.values())) {
            if (le.business_id !== bId) continue;
            if (month && !le.entry_date.startsWith(month.slice(0, 7))) continue;
            if (le.debit_account === a.account_id) deb += le.amount;
            if (le.credit_account === a.account_id) cred += le.amount;
          }
          return {
            account_id: a.account_id,
            account_number: a.account_number,
            account_name: a.account_name,
            account_type: a.account_type,
            total_debit: deb.toFixed(2),
            total_credit: cred.toFixed(2),
          };
        });
      return mockResult<T>(rows, rows.length);
    }

    // 25. Rent payment type lookup
    if (trimmed.includes('SELECT payment_type_id') && trimmed.includes('FROM rnt_payment_types')) {
      const bId = params[0]?.toString();
      const pt = Array.from(this.paymentTypes.values()).find((p) => p.business_id === bId && p.receivable_yn === 'Y');
      return mockResult<T>(pt ? [pt] : [], pt ? 1 : 0);
    }

    // 26. Active leases for rent roll
    if (trimmed.includes('FROM rnt_tenancy_agreement ta') && trimmed.includes('JOIN rnt_properties p')) {
      const bId = params[0]?.toString();
      const date = params[1]?.toString();
      const rows = Array.from(this.agreements.values())
        .filter((ta) => {
          const unit = this.units.get(ta.unit_id);
          const prop = unit ? this.properties.get(unit.property_id) : null;
          return (
            prop?.business_id === bId &&
            ta.status === 'ACTIVE' &&
            ta.start_date <= date &&
            (!ta.end_date || ta.end_date >= date)
          );
        })
        .map((ta) => {
          const unit = this.units.get(ta.unit_id);
          const prop = unit ? this.properties.get(unit.property_id) : null;
          return {
            agreement_id: ta.agreement_id,
            tenant_id: ta.tenant_id,
            property_id: prop!.property_id,
            unit_name: unit!.unit_name,
            property_address: prop!.address1,
            monthly_rent: ta.amount,
          };
        });
      return mockResult<T>(rows, rows.length);
    }

    // 27. Find existing AR for rent roll idempotency check
    if (trimmed.includes('SELECT ar_id') && trimmed.includes('FROM rnt_accounts_receivable') && trimmed.includes('agreement_id = $1')) {
      const agreementId = params[0]?.toString();
      const date = params[1]?.toString();
      const found = Array.from(this.accountsReceivable.values()).find(
        (ar) => ar.agreement_id === agreementId && ar.due_date.slice(0, 7) === date.slice(0, 7)
      );
      return mockResult<T>(found ? [found] : [], found ? 1 : 0);
    }

    // 28. Insert AR charge
    if (trimmed.startsWith('INSERT INTO rnt_accounts_receivable')) {
      const id = this.nextId();
      const row = {
        ar_id: id,
        business_id: params[0]?.toString(),
        tenant_id: params[1]?.toString(),
        agreement_id: params[2]?.toString(),
        payment_type_id: params[3]?.toString(),
        due_date: params[4]?.toString(),
        amount: parseFloat(params[5]),
        amount_paid: parseFloat(params[6]),
        description: params[7],
        status: params[8],
      };
      this.accountsReceivable.set(id, row);
      return mockResult<T>([{ ar_id: id }], 1);
    }

    // 29. Lock payment record
    if (trimmed.includes('FROM rnt_payments p') && trimmed.includes('JOIN rnt_tenant t')) {
      const pId = params[0]?.toString();
      const p = this.payments.get(pId);
      if (!p) return mockResult<T>([]);
      const t = this.tenants.get(p.tenant_id);
      return mockResult<T>([
        {
          payment_id: p.payment_id,
          tenant_id: p.tenant_id,
          payment_date: p.payment_date,
          amount: p.amount.toFixed(2),
          allocated_amount: p.allocated_amount.toFixed(2),
          reference_number: p.reference_number,
          business_id: t ? t.business_id : '1',
        },
      ], 1);
    }

    // 30. Lock open AR items for FIFO allocation
    if (trimmed.includes('FROM rnt_accounts_receivable ar') && trimmed.includes("ar.status IN ('OPEN', 'PARTIAL')")) {
      const tenantId = params[0]?.toString();
      const rows = Array.from(this.accountsReceivable.values())
        .filter((ar) => ar.tenant_id === tenantId && (ar.status === 'OPEN' || ar.status === 'PARTIAL'))
        .sort((a, b) => a.due_date.localeCompare(b.due_date))
        .map((ar) => ({
          ar_id: ar.ar_id,
          amount: ar.amount.toFixed(2),
          amount_paid: ar.amount_paid.toFixed(2),
          balance: (ar.amount - ar.amount_paid).toFixed(2),
          business_id: ar.business_id,
          payment_type_id: ar.payment_type_id,
          property_id: '10',
        }));
      return mockResult<T>(rows, rows.length);
    }

    // 31. Insert payment allocation
    if (trimmed.startsWith('INSERT INTO rnt_payment_allocations')) {
      const id = this.nextId();
      const row = {
        pay_alloc_id: id,
        payment_id: params[0]?.toString(),
        ar_id: params[1]?.toString(),
        amount: parseFloat(params[2]),
      };
      this.paymentAllocations.set(id, row);
      return mockResult<T>([{ pay_alloc_id: id }], 1);
    }

    // 32. Update AR amount_paid and status
    if (trimmed.startsWith('UPDATE rnt_accounts_receivable')) {
      const newPaid = parseFloat(params[0]);
      const newStatus = params[1];
      const arId = params[2]?.toString();
      const ar = this.accountsReceivable.get(arId);
      if (ar) {
        ar.amount_paid = newPaid;
        ar.status = newStatus;
      }
      return mockResult<T>([], 1);
    }

    // 33. Update payment allocated_amount
    if (trimmed.startsWith('UPDATE rnt_payments')) {
      const newAlloc = parseFloat(params[0]);
      const pId = params[1]?.toString();
      const p = this.payments.get(pId);
      if (p) {
        p.allocated_amount = newAlloc;
      }
      return mockResult<T>([], 1);
    }

    // 34. Insert payment header
    if (trimmed.startsWith('INSERT INTO rnt_payments')) {
      const id = this.nextId();
      const row = {
        payment_id: id,
        tenant_id: params[0]?.toString(),
        payment_date: params[1]?.toString(),
        amount: parseFloat(params[2]),
        allocated_amount: 0.0,
        payment_method: params[3],
        reference_number: params[4],
        notes: params[5],
      };
      this.payments.set(id, row);
      return mockResult<T>([{ payment_id: id }], 1);
    }

    // 35. Insert AP bill
    if (trimmed.startsWith('INSERT INTO rnt_accounts_payable')) {
      const id = this.nextId();
      const row = {
        ap_id: id,
        business_id: params[0]?.toString(),
        supplier_id: params[1]?.toString(),
        property_id: params[2]?.toString(),
        expense_id: params[3]?.toString(),
        invoice_number: params[4],
        invoice_date: params[5]?.toString(),
        due_date: params[6]?.toString(),
        amount: parseFloat(params[7]),
        amount_paid: 0.0,
        payment_type_id: params[8]?.toString(),
        description: params[9],
        status: params[10],
      };
      this.accountsPayable.set(id, row);
      return mockResult<T>([{ ap_id: id }], 1);
    }

    // 36. Lock AP bill for disbursement
    if (trimmed.includes('FROM rnt_accounts_payable') && trimmed.includes('FOR UPDATE')) {
      const apId = params[0]?.toString();
      const ap = this.accountsPayable.get(apId);
      if (!ap) return mockResult<T>([]);
      return mockResult<T>([
        {
          ap_id: ap.ap_id,
          business_id: ap.business_id,
          amount: ap.amount.toFixed(2),
          amount_paid: ap.amount_paid.toFixed(2),
          payment_type_id: ap.payment_type_id,
          property_id: ap.property_id,
          invoice_number: ap.invoice_number,
          status: ap.status,
        },
      ], 1);
    }

    // 37. Update AP bill amount_paid & status
    if (trimmed.startsWith('UPDATE rnt_accounts_payable')) {
      const newPaid = parseFloat(params[0]);
      const newStatus = params[1];
      const apId = params[2]?.toString();
      const ap = this.accountsPayable.get(apId);
      if (ap) {
        ap.amount_paid = newPaid;
        ap.status = newStatus;
      }
      return mockResult<T>([], 1);
    }

    // 38. Property P&L
    if (trimmed.includes('FROM rnt_ledger_entries le') && trimmed.includes("a.account_type = 'REVENUE'")) {
      const propId = params[0]?.toString();
      const rows: any[] = [];
      let rev = 0;
      let exp = 0;
      for (const le of Array.from(this.ledgerEntries.values())) {
        if (le.property_id === propId) {
          const cred = this.accounts.get(le.credit_account);
          const deb = this.accounts.get(le.debit_account);
          if (cred && cred.account_type === 'REVENUE') {
            rev += le.amount;
          }
          if (deb && deb.account_type === 'EXPENSE') {
            exp += le.amount;
          }
        }
      }
      if (rev > 0) rows.push({ entry_type: 'REVENUE', category: 'Rental Income', amount: rev.toFixed(2) });
      if (exp > 0) rows.push({ entry_type: 'EXPENSE', category: 'Repairs & Maintenance', amount: exp.toFixed(2) });
      return mockResult<T>(rows, rows.length);
    }

    // 39. AR Aging
    if (trimmed.includes('FROM rnt_accounts_receivable ar') && trimmed.includes('aging_bucket')) {
      const bId = params[0]?.toString();
      const rows = Array.from(this.accountsReceivable.values())
        .filter((ar) => ar.business_id === bId && (ar.status === 'OPEN' || ar.status === 'PARTIAL'))
        .map((ar) => ({
          ar_id: ar.ar_id,
          agreement_id: ar.agreement_id,
          property_name: 'Oceanview Manor',
          property_address: '100 Ocean Blvd',
          unit_name: 'Unit 1A',
          tenant_name: 'Alice Walker',
          due_date: ar.due_date,
          total_amount: ar.amount.toFixed(2),
          amount_paid: ar.amount_paid.toFixed(2),
          balance_due: (ar.amount - ar.amount_paid).toFixed(2),
          days_past_due: '10',
          aging_bucket: '1-30 DAYS',
        }));
      return mockResult<T>(rows, rows.length);
    }

    // Default fallback
    return mockResult<T>([]);
  }

  async getClient(): Promise<PoolClient> {
    const self = this;
    return {
      query: (sql: any, params?: any) => self.query(sql, params),
      release: () => {},
    } as unknown as PoolClient;
  }

  async transaction<T>(callback: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.getClient();
    return callback(client);
  }

  async end(): Promise<void> {}
}
