import * as fs from 'fs';
import * as path from 'path';

function runSchemaValidationTests(): void {
  console.log('====================================================');
  console.log('Running Schema Validation Test Suite for wp-01-schema & wp-04');
  console.log('====================================================\n');

  let passCount = 0;
  let failCount = 0;

  function assert(condition: boolean, testName: string, detail?: string) {
    if (condition) {
      console.log(`[PASS] ${testName}`);
      passCount++;
    } else {
      console.error(`[FAIL] ${testName}${detail ? ` - ${detail}` : ''}`);
      failCount++;
    }
  }

  const migrationsDir = path.resolve(__dirname, '../migrations');
  const seedsDir = path.resolve(__dirname, '../seeds');

  // Test 1: Verify migration files exist
  const migration001Path = path.join(migrationsDir, '001_initial_schema.sql');
  const migration002Path = path.join(migrationsDir, '002_views.sql');
  const migration003Path = path.join(migrationsDir, '003_ar_ap_amount_check.sql');
  const migration004Path = path.join(migrationsDir, '004_accounting_optimizations.sql');
  const migration005Path = path.join(migrationsDir, '005_navigation_menus.sql');
  const migration006Path = path.join(migrationsDir, '006_business_units_schema_cleanup.sql');
  const migration007Path = path.join(migrationsDir, '007_navigation_cleanup.sql');
  assert(fs.existsSync(migration001Path), '001_initial_schema.sql exists');
  assert(fs.existsSync(migration002Path), '002_views.sql exists');
  assert(fs.existsSync(migration003Path), '003_ar_ap_amount_check.sql exists');
  assert(fs.existsSync(migration004Path), '004_accounting_optimizations.sql exists');
  assert(fs.existsSync(migration005Path), '005_navigation_menus.sql exists');
  assert(fs.existsSync(migration006Path), '006_business_units_schema_cleanup.sql exists');
  assert(fs.existsSync(migration007Path), '007_navigation_cleanup.sql exists');

  const sql001 = fs.readFileSync(migration001Path, 'utf-8');
  const sql002 = fs.readFileSync(migration002Path, 'utf-8');
  const sql003 = fs.readFileSync(migration003Path, 'utf-8');
  const sql004 = fs.readFileSync(migration004Path, 'utf-8');
  const sql005 = fs.readFileSync(migration005Path, 'utf-8');
  const sql006 = fs.readFileSync(migration006Path, 'utf-8');
  const sql007 = fs.readFileSync(migration007Path, 'utf-8');

  // Test 2: Check required extensions
  assert(sql001.includes('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"'), 'Extensions: uuid-ossp defined');
  assert(sql001.includes('CREATE EXTENSION IF NOT EXISTS "postgis"'), 'Extensions: PostGIS defined');
  assert(sql001.includes('CREATE EXTENSION IF NOT EXISTS "pgcrypto"'), 'Extensions: pgcrypto defined');

  // Test 3: Check set_updated_at trigger function
  assert(sql001.includes('CREATE OR REPLACE FUNCTION set_updated_at()'), 'Trigger Function: set_updated_at() defined');

  // Test 4: Verify all 37 active operational and navigation tables are declared
  const expectedTables = [
    'rnt_user_roles',
    'rnt_menu_tabs',
    'rnt_menu_roles',
    'rnt_menus',
    'rnt_menu_pages',
    'rnt_menu_links',
    'rnt_people',
    'rnt_business_units',
    'rnt_users',
    'rnt_user_assignments',
    'rnt_people_bu',
    'rnt_suppliers_all',
    'rnt_bu_suppliers',
    'rnt_section8_offices',
    'rnt_section8_offices_bu',
    'rnt_doc_templates',
    'rnt_properties',
    'rnt_property_units',
    'rnt_property_photos',
    'rnt_property_value',
    'rnt_property_expenses',
    'rnt_expense_items',
    'rnt_loans',
    'rnt_tenant',
    'rnt_tenancy_agreement',
    'rnt_agreement_actions',
    'rnt_leads',
    'rnt_lead_actions',
    'rnt_accounts',
    'rnt_account_periods',
    'rnt_payment_types',
    'rnt_pt_rules',
    'rnt_accounts_receivable',
    'rnt_payments',
    'rnt_payment_allocations',
    'rnt_accounts_payable',
    'rnt_ledger_entries'
  ];
  assert(expectedTables.length === 37, 'Table Registry: Exactly 37 operational and navigation tables expected');

  for (const table of expectedTables) {
    const tablePattern = new RegExp(`CREATE TABLE ${table}\\s*\\(`, 'i');
    assert(tablePattern.test(sql001), `Operational Table Declared: ${table}`);
  }

  // Test 5: Verify PostGIS spatial column and GiST index on rnt_properties
  assert(sql001.includes('geom geometry(Point, 4326)'), 'PostGIS: geom Point column with SRID 4326 declared');
  assert(sql001.includes('USING GIST(geom)'), 'PostGIS: GiST spatial index defined on rnt_properties(geom)');

  // Test 6: Verify complete decoupling from legacy external schemas (PR_* and MLS_*)
  assert(!sql001.includes('REFERENCES pr_'), 'Decoupling: No foreign keys to legacy PR_* county public records tables');
  assert(!sql001.includes('REFERENCES mls_'), 'Decoupling: No foreign keys to legacy MLS_* feeds tables');
  assert(sql001.includes('prop_id BIGINT'), 'Decoupling: rnt_properties includes unconstrained prop_id loose link');

  // Test 7: Verify Views in 002_views.sql
  const expectedViews = [
    'v_active_tenancy_agreements',
    'v_ar_aging',
    'v_account_period_balances',
    'v_ledger_transactions',
    'v_properties_summary',
    'v_business_units_hierarchy'
  ];
  assert(expectedViews.length === 6, 'View Registry: Exactly 6 operational views expected');

  for (const viewName of expectedViews) {
    const viewPattern = new RegExp(`CREATE OR REPLACE VIEW ${viewName}\\s+AS`, 'i');
    assert(viewPattern.test(sql002), `ANSI SQL View Declared: ${viewName}`);
  }

  // Test 8: Security & Integrity constraints assertions
  assert(sql001.includes('requires_password_reset BOOLEAN NOT NULL DEFAULT FALSE'), 'Security: rnt_users has requires_password_reset column');
  assert(sql001.includes('CONSTRAINT rnt_ledger_distinct_accounts CHECK (debit_account <> credit_account)'), 'Integrity: rnt_ledger_entries enforces distinct debit and credit accounts');
  assert(sql001.includes('agreement_id BIGINT REFERENCES rnt_tenancy_agreement(agreement_id) ON DELETE SET NULL'), 'Integrity: rnt_accounts_receivable.agreement_id is nullable');
  assert(sql001.includes('business_id BIGINT NOT NULL REFERENCES rnt_business_units(business_id) ON DELETE CASCADE'), 'Integrity: rnt_accounts_receivable has business_id');
  assert(sql001.includes('parent_business_id BIGINT REFERENCES rnt_business_units(business_id) ON DELETE SET NULL'), 'Hierarchy: rnt_business_units.parent_business_id self-referencing FK defined');
  assert(sql001.includes('CREATE INDEX idx_rnt_business_units_parent ON rnt_business_units(parent_business_id)'), 'Hierarchy: idx_rnt_business_units_parent index defined');
  assert(sql002.includes('WHERE NOT (child.business_id = ANY(parent.hierarchy_path))'), 'Hierarchy: v_business_units_hierarchy includes recursive cycle detection guard');
  assert(sql002.includes('COALESCE(ar.business_id, p.business_id, t.business_id) AS business_id'), 'Views: v_ar_aging includes robust business_id');

  // Test 9: Zero-amount charge integrity (Section 8 tenant portion & fee concessions)
  assert(sql001.includes('amount NUMERIC(12, 2) NOT NULL CHECK (amount >= 0)'), 'Integrity: rnt_accounts_receivable allows amount >= 0');
  assert(sql003.includes('CHECK (amount >= 0)'), 'Migration 003: enforces amount >= 0 on AR and AP');

  // Test 10: Performance indexes in migration 004
  assert(sql004.includes('idx_rnt_ar_tenant_status_due'), 'Migration 004: FIFO payment index idx_rnt_ar_tenant_status_due defined');
  assert(sql004.includes('idx_rnt_ar_agreement_due'), 'Migration 004: Rent roll idempotency index idx_rnt_ar_agreement_due defined');
  assert(sql004.includes('idx_rnt_ledger_ar_id'), 'Migration 004: Ledger AR reconciliation index defined');

  // Test 11: Navigation and dynamic menus in migration 005
  assert(sql005.includes('CREATE TABLE IF NOT EXISTS rnt_menu_tabs'), 'Migration 005: rnt_menu_tabs defined');
  assert(sql005.includes('CREATE TABLE IF NOT EXISTS rnt_menu_roles'), 'Migration 005: rnt_menu_roles defined');
  assert(sql005.includes('CREATE TABLE IF NOT EXISTS rnt_menus'), 'Migration 005: rnt_menus defined');
  assert(sql005.includes('CREATE TABLE IF NOT EXISTS rnt_menu_pages'), 'Migration 005: rnt_menu_pages defined');
  assert(sql005.includes('CREATE TABLE IF NOT EXISTS rnt_menu_links'), 'Migration 005: rnt_menu_links defined');
  assert(sql005.includes('ALTER TABLE rnt_menu_tabs ALTER COLUMN display_seq TYPE NUMERIC'), 'Migration 005: rnt_menu_tabs.display_seq NUMERIC migration ensured');
  assert(sql001.includes('display_seq NUMERIC DEFAULT 0'), 'Schema 001: menu display_seq declared as NUMERIC');

  // Test 12: Business units schema cleanup and portfolio hierarchy in migration 006
  assert(sql006.includes('parent_business_id BIGINT REFERENCES rnt_business_units(business_id)'), 'Migration 006: parent_business_id FK column ensured');
  assert(sql006.includes('idx_rnt_business_units_parent'), 'Migration 006: idx_rnt_business_units_parent index defined');
  assert(sql006.includes('DROP COLUMN IF EXISTS tax_id'), 'Migration 006: redundant tax_id dropped');
  assert(sql006.includes('DROP COLUMN IF EXISTS contact_name'), 'Migration 006: redundant contact_name dropped');
  assert(sql006.includes('DROP COLUMN IF EXISTS address1'), 'Migration 006: redundant address1 dropped');
  assert(sql006.includes('CREATE OR REPLACE VIEW v_business_units_hierarchy'), 'Migration 006: v_business_units_hierarchy refreshed');
  assert(sql006.includes('UPDATE rnt_business_units child'), 'Migration 006: hierarchy parent_business_id backfill defined');

  // Test 12b: Navigation cleanup and mobile menu removal in migration 007
  assert(sql007.includes("DELETE FROM rnt_menu_tabs \nWHERE LOWER(tab_name) = 'mobi'"), 'Migration 007: legacy mobi tabs deleted');
  assert(sql007.includes("UPDATE rnt_menu_tabs \nSET parent_tab = NULL \nWHERE LOWER(parent_tab) = 'pc'"), 'Migration 007: pc parent tabs flattened to NULL');
  assert(sql007.includes("DELETE FROM rnt_menu_tabs \nWHERE LOWER(tab_name) = 'pc'"), 'Migration 007: obsolete pc tab deleted');
  assert(sql007.includes("UPDATE rnt_menu_tabs SET tab_href = '/properties'"), 'Migration 007: legacy .php paths mapped to /properties');
  assert(sql007.includes("UPDATE rnt_menu_tabs SET tab_href = '/billing'"), 'Migration 007: legacy .php paths mapped to /billing');

  // Test 13: Verify JSON fixtures parse properly
  const accountsFixture = path.join(seedsDir, 'default_accounts.json');
  const rulesFixture = path.join(seedsDir, 'default_pt_rules.json');
  const paymentTypesFixture = path.join(seedsDir, 'payment_types.json');
  const userRolesFixture = path.join(seedsDir, 'user_roles.json');
  const navMenusFixture = path.join(seedsDir, 'navigation_menus.json');

  assert(fs.existsSync(accountsFixture), 'Fixture: default_accounts.json exists');
  assert(fs.existsSync(rulesFixture), 'Fixture: default_pt_rules.json exists');
  assert(fs.existsSync(paymentTypesFixture), 'Fixture: payment_types.json exists');
  assert(fs.existsSync(userRolesFixture), 'Fixture: user_roles.json exists');
  assert(fs.existsSync(navMenusFixture), 'Fixture: navigation_menus.json exists');

  const accountsData = JSON.parse(fs.readFileSync(accountsFixture, 'utf-8'));
  const rulesData = JSON.parse(fs.readFileSync(rulesFixture, 'utf-8'));
  const paymentTypesData = JSON.parse(fs.readFileSync(paymentTypesFixture, 'utf-8'));
  const userRolesData = JSON.parse(fs.readFileSync(userRolesFixture, 'utf-8'));
  const navMenusData = JSON.parse(fs.readFileSync(navMenusFixture, 'utf-8'));

  assert(Array.isArray(accountsData) && accountsData.length > 20, `Fixture: default_accounts has ${accountsData.length} accounts (>20)`);
  assert(Array.isArray(rulesData) && rulesData.length > 10, `Fixture: default_pt_rules has ${rulesData.length} rules (>10)`);
  assert(Array.isArray(paymentTypesData) && paymentTypesData.length > 10, `Fixture: payment_types has ${paymentTypesData.length} types (>10)`);
  assert(Array.isArray(userRolesData) && userRolesData.length === 10, `Fixture: user_roles has ${userRolesData.length} canonical roles (==10)`);
  assert(Array.isArray(navMenusData) && navMenusData.length >= 25, `Fixture: navigation_menus has ${navMenusData.length} menu items (>=25)`);

  // Test 14: Verify seed script idempotency and sequence synchronization
  const seedScriptPath = path.resolve(__dirname, '../src/seed.ts');
  assert(fs.existsSync(seedScriptPath), 'seed.ts exists');
  const seedCode = fs.readFileSync(seedScriptPath, 'utf-8');
  assert(seedCode.includes('ON CONFLICT (role_id) DO UPDATE'), 'Seed Script: rnt_user_roles uses ON CONFLICT (role_id) DO UPDATE for primary key idempotency');
  assert(seedCode.includes('pg_get_serial_sequence'), 'Seed Script: synchronizes identity and serial sequences');
  assert(seedCode.includes('Brevard Property Management LLC') && seedCode.includes('Space Coast Rentals Inc'), 'Seed Script: seeds baseline portfolio hierarchy');
  assert(seedCode.includes('UPDATE rnt_business_units child'), 'Seed Script: backfills missing parent links on existing business units');




  console.log('\n====================================================');
  console.log(`Summary: ${passCount} PASSED, ${failCount} FAILED`);
  console.log('====================================================');

  if (failCount > 0) {
    process.exit(1);
  }
}

if (require.main === module) {
  runSchemaValidationTests();
}
export { runSchemaValidationTests };
