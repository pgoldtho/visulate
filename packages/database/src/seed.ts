import { Pool } from 'pg';
import * as fs from 'fs';
import * as path from 'path';
import { createDatabasePool } from './migrate';

export interface AccountSeed {
  account_number: string;
  name?: string;
  account_name?: string;
  account_type: 'ASSET' | 'LIABILITY' | 'EQUITY' | 'REVENUE' | 'EXPENSE';
  balance_indicator?: 'D' | 'C';
  current_balance_yn?: 'Y' | 'N';
  description?: string;
}

export interface PostingRuleSeed {
  rule_id?: string;
  transaction_type: 'APS' | 'APP' | 'ARS' | 'ARP' | 'DEP';
  payment_type_name: string;
  transaction_desc?: string;
  debit_account?: string;
  credit_account?: string;
  debit_account_number?: string;
  credit_account_number?: string;
}

export interface PaymentTypeSeed {
  payment_type_name: string;
  description?: string;
  depreciation_term?: number;
  service_life?: number;
  payable_yn: 'Y' | 'N';
  receivable_yn: 'Y' | 'N';
  noi_yn?: 'Y' | 'N';
  is_income?: boolean;
}

export interface UserRoleSeed {
  role_id: number;
  role_name: string;
  description?: string;
}

export interface NavigationMenuSeed {
  tab_name: string;
  tab_title: string;
  parent_tab?: string | null;
  display_seq?: number;
  tab_href?: string | null;
  roles?: string[];
}

export async function runSeed(dryRun: boolean = false): Promise<void> {
  const seedsDir = path.resolve(__dirname, '../seeds');
  
  const accountsPath = path.join(seedsDir, 'default_accounts.json');
  const rulesPath = path.join(seedsDir, 'default_pt_rules.json');
  const paymentTypesPath = path.join(seedsDir, 'payment_types.json');
  const userRolesPath = path.join(seedsDir, 'user_roles.json');
  const navMenusPath = path.join(seedsDir, 'navigation_menus.json');

  console.log('[seed] Validating JSON fixtures...');
  const accounts: AccountSeed[] = JSON.parse(fs.readFileSync(accountsPath, 'utf-8'));
  const rules: PostingRuleSeed[] = JSON.parse(fs.readFileSync(rulesPath, 'utf-8'));
  const paymentTypes: PaymentTypeSeed[] = JSON.parse(fs.readFileSync(paymentTypesPath, 'utf-8'));
  const userRoles: UserRoleSeed[] = JSON.parse(fs.readFileSync(userRolesPath, 'utf-8'));
  const navMenus: NavigationMenuSeed[] = JSON.parse(fs.readFileSync(navMenusPath, 'utf-8'));

  console.log(`[seed] Loaded ${accounts.length} default accounts.`);
  console.log(`[seed] Loaded ${paymentTypes.length} standard payment types.`);
  console.log(`[seed] Loaded ${rules.length} posting rules.`);
  console.log(`[seed] Loaded ${userRoles.length} canonical user roles.`);
  console.log(`[seed] Loaded ${navMenus.length} navigation menu tabs.`);

  // Validation assertions
  const validAccountTypes = new Set(['ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE']);
  for (const acc of accounts) {
    if (!validAccountTypes.has(acc.account_type)) {
      throw new Error(`Invalid account_type "${acc.account_type}" for account ${acc.account_number}`);
    }
  }

  const validTxTypes = new Set(['APS', 'APP', 'ARS', 'ARP', 'DEP']);
  for (const rule of rules) {
    if (!validTxTypes.has(rule.transaction_type)) {
      throw new Error(`Invalid transaction_type "${rule.transaction_type}" in rule ${rule.rule_id || rule.payment_type_name}`);
    }
  }

  if (userRoles.length < 10) {
    throw new Error(`Expected at least 10 canonical user roles, found ${userRoles.length}`);
  }

  for (const tab of navMenus) {
    if (!tab.tab_name || !tab.tab_title) {
      throw new Error(`Invalid navigation menu tab entry: missing tab_name or tab_title`);
    }
  }

  if (dryRun) {
    console.log('[seed] DRY RUN MODE: Fixture validation passed successfully. No database writes performed.');
    return;
  }

  const pool = createDatabasePool();
  let client;
  try {
    client = await pool.connect();
  } catch (connErr: any) {
    console.error(`[seed] FATAL: Could not connect to PostgreSQL target database: ${connErr?.message || connErr}`);
    console.error(`[seed] Connection config attempted: host=${process.env.PGHOST || process.env.DB_HOST || 'localhost'}, port=${process.env.PGPORT || process.env.DB_PORT || '5432'}, db=${process.env.PGDATABASE || process.env.DB_NAME || 'property_mgmt'}, user=${process.env.PGUSER || process.env.DB_USER || 'postgres'}`);
    console.error('[seed] Please verify PostgreSQL is running and credentials in .env or environment variables are correct.');
    await pool.end();
    throw connErr;
  }

  try {
    await client.query('BEGIN');
    console.log('[seed] Connected to database, verifying target schema prerequisites...');

    // Verify required tables exist before synchronizing
    const { rows: tableChecks } = await client.query<{ table_name: string }>(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = current_schema() 
        AND table_name IN ('rnt_user_roles', 'rnt_menu_tabs', 'rnt_menu_roles', 'rnt_business_units', 'rnt_accounts', 'rnt_payment_types', 'rnt_pt_rules');
    `);
    const existingTableNames = new Set(tableChecks.map(r => r.table_name));

    if (!existingTableNames.has('rnt_menu_tabs') || !existingTableNames.has('rnt_menu_roles')) {
      throw new Error(
        "Navigation menu tables (rnt_menu_tabs, rnt_menu_roles) do not exist in target database.\n" +
        "Please apply pending forward migrations first:\n" +
        "  PGUSER=postgres npm --prefix packages/database run migrate"
      );
    }

    const { rows: parentColChecks } = await client.query<{ count: string }>(`
      SELECT COUNT(*) as count
      FROM information_schema.columns 
      WHERE table_schema = current_schema() 
        AND table_name = 'rnt_business_units' 
        AND column_name = 'parent_business_id';
    `);
    if (parseInt(parentColChecks[0]?.count || '0', 10) === 0) {
      throw new Error(
        "Column 'parent_business_id' does not exist on table 'rnt_business_units'.\n" +
        "Please apply pending migration 006 first:\n" +
        "  PGUSER=postgres npm --prefix packages/database run migrate"
      );
    }

    // 1. Seed global user roles
    console.log('[seed] Synchronizing canonical user roles...');
    let rolesSynchronized = 0;
    for (const role of userRoles) {
      // Check if a role already exists with this role_name but a different role_id
      const { rows: existingNameRows } = await client.query<{ role_id: number; role_name: string }>(
        'SELECT role_id, role_name FROM rnt_user_roles WHERE UPPER(role_name) = UPPER($1)',
        [role.role_name]
      );

      if (existingNameRows.length > 0 && Number(existingNameRows[0].role_id) !== Number(role.role_id)) {
        const conflictingId = existingNameRows[0].role_id;
        await client.query(
          'UPDATE rnt_user_roles SET role_name = $1 WHERE role_id = $2',
          [`${role.role_name}_legacy_${conflictingId}`, conflictingId]
        );
      }

      await client.query(`
        INSERT INTO rnt_user_roles (role_id, role_name, description)
        VALUES ($1, $2, $3)
        ON CONFLICT (role_id) DO UPDATE
        SET role_name = EXCLUDED.role_name,
            description = EXCLUDED.description;
      `, [role.role_id, role.role_name, role.description || null]);
      rolesSynchronized++;
    }
    console.log(`[seed] Synchronized ${rolesSynchronized} canonical user roles.`);

    // 2. Seed navigation menu tabs and role access mappings
    console.log('[seed] Cleaning obsolete mobile menus and synchronizing navigation hierarchy...');
    await client.query(`
      DELETE FROM rnt_menu_tabs WHERE LOWER(tab_name) = 'mobi' OR LOWER(parent_tab) = 'mobi' OR LOWER(tab_name) LIKE 'mobi_%';
      UPDATE rnt_menu_tabs SET parent_tab = NULL WHERE LOWER(parent_tab) = 'pc';
      DELETE FROM rnt_menu_tabs WHERE LOWER(tab_name) = 'pc';
    `);
    const sortedTabs = [...navMenus].sort((a, b) => {
      if (!a.parent_tab && b.parent_tab) return -1;
      if (a.parent_tab && !b.parent_tab) return 1;
      return (a.display_seq || 0) - (b.display_seq || 0);
    });

    let tabsSynchronized = 0;
    let menuRolesSynchronized = 0;
    for (const tab of sortedTabs) {
      await client.query(`
        INSERT INTO rnt_menu_tabs (tab_name, tab_title, parent_tab, display_seq, tab_href)
        VALUES ($1, $2, $3, $4, $5)
        ON CONFLICT (tab_name) DO UPDATE
        SET tab_title = EXCLUDED.tab_title,
            parent_tab = EXCLUDED.parent_tab,
            display_seq = EXCLUDED.display_seq,
            tab_href = EXCLUDED.tab_href;
      `, [tab.tab_name, tab.tab_title, tab.parent_tab || null, tab.display_seq || 0, tab.tab_href || null]);
      tabsSynchronized++;

      if (tab.roles && tab.roles.length > 0) {
        for (const roleCode of tab.roles) {
          const { rows: roleRows } = await client.query<{ role_id: number }>(
            'SELECT role_id FROM rnt_user_roles WHERE UPPER(role_name) = UPPER($1)',
            [roleCode]
          );
          if (roleRows.length > 0) {
            await client.query(`
              INSERT INTO rnt_menu_roles (tab_name, role_id)
              VALUES ($1, $2)
              ON CONFLICT (tab_name, role_id) DO NOTHING;
            `, [tab.tab_name, roleRows[0].role_id]);
            menuRolesSynchronized++;
          }
        }
      }
    }
    console.log(`[seed] Synchronized ${tabsSynchronized} navigation tabs and ${menuRolesSynchronized} role mappings.`);

    // 2b. Seed contextual Level 3 menus, pages, and links if tables exist
    if (existingTableNames.has('rnt_menus')) {
      console.log('[seed] Synchronizing Level 3 contextual menus, pages, and hyperlinks...');
      const defaultL3Menus = [
        { tab_name: 'home', menu_name: 'overview', menu_title: 'Portfolio Overview', display_seq: 10 },
        { tab_name: 'property', menu_name: 'management', menu_title: 'Property Operations', display_seq: 10 },
        { tab_name: 'tenant', menu_name: 'leasing', menu_title: 'Lease & Tenant Services', display_seq: 10 },
      ];
      for (const m of defaultL3Menus) {
        await client.query(`
          INSERT INTO rnt_menus (tab_name, menu_name, menu_title, display_seq)
          VALUES ($1, $2, $3, $4)
          ON CONFLICT (tab_name, menu_name) DO UPDATE
          SET menu_title = EXCLUDED.menu_title,
              display_seq = EXCLUDED.display_seq;
        `, [m.tab_name, m.menu_name, m.menu_title, m.display_seq]);
      }

      await client.query(`
        INSERT INTO rnt_menu_pages (tab_name, menu_name, page_name, sub_page, page_title, display_seq, header_content, body_content)
        VALUES ('home', 'overview', 'dashboard', '1', 'Executive Dashboard', 10, '<h1>Executive Metrics</h1>', '<p>Consolidated operational summary</p>')
        ON CONFLICT (tab_name, menu_name, page_name, sub_page) DO UPDATE
        SET page_title = EXCLUDED.page_title,
            header_content = EXCLUDED.header_content,
            body_content = EXCLUDED.body_content;
      `);

      await client.query(`
        INSERT INTO rnt_menu_links (tab_name, menu_name, link_title, link_url, display_seq)
        VALUES ('home', 'overview', 'External Report', 'https://visulate.com/reports', 10)
        ON CONFLICT (tab_name, menu_name, link_title) DO UPDATE
        SET link_url = EXCLUDED.link_url,
            display_seq = EXCLUDED.display_seq;
      `);
      console.log('[seed] Synchronized Level 3 contextual menus (rnt_menus, rnt_menu_pages, rnt_menu_links).');
    }

    // 3. Ensure baseline portfolio hierarchy exists for greenfield deployments
    console.log('[seed] Synchronizing business units and portfolio hierarchy...');
    let { rows: bus } = await client.query<{ business_id: number; business_name: string }>(
      'SELECT business_id, business_name FROM rnt_business_units'
    );

    if (bus.length === 0) {
      console.log('[seed] Seeding baseline portfolio hierarchy (root portfolio & child operating LLC)...');
      await client.query(`
        INSERT INTO rnt_business_units (business_id, parent_business_id, business_name, active_yn)
        VALUES 
          (1, NULL, 'Brevard Property Management LLC', 'Y'),
          (2, 1, 'Space Coast Rentals Inc', 'Y')
        ON CONFLICT (business_id) DO UPDATE
        SET parent_business_id = EXCLUDED.parent_business_id,
            business_name = EXCLUDED.business_name,
            active_yn = EXCLUDED.active_yn;
      `);
      const refreshed = await client.query<{ business_id: number; business_name: string }>(
        'SELECT business_id, business_name FROM rnt_business_units'
      );
      bus = refreshed.rows;
    } else {
      // Idempotently backfill parent_business_id on existing child units that have missing parent links
      const backfillResult = await client.query(`
        UPDATE rnt_business_units child
        SET parent_business_id = parent.business_id,
            updated_at = clock_timestamp()
        FROM rnt_business_units parent
        WHERE child.parent_business_id IS NULL
          AND child.business_id <> parent.business_id
      `);
      console.log(`[seed] Backfilled parent_business_id hierarchy on ${backfillResult.rowCount || 0} child business units.`);
    }

    if (bus.length === 0) {
      console.log('[seed] No business units found in target database. Seed templates are verified and ready for deployment.');
    } else {
      for (const bu of bus) {
        console.log(`[seed] Seeding business unit #${bu.business_id} (${bu.business_name})...`);

        // 1. Seed accounts
        for (const acc of accounts) {
          const accountName = acc.account_name || acc.name || `Account ${acc.account_number}`;
          await client.query(`
            INSERT INTO rnt_accounts (business_id, account_number, account_name, account_type, description)
            VALUES ($1, $2, $3, $4, $5)
            ON CONFLICT (business_id, account_number) DO UPDATE
            SET account_name = EXCLUDED.account_name,
                account_type = EXCLUDED.account_type,
                description = EXCLUDED.description;
          `, [bu.business_id, acc.account_number, accountName, acc.account_type, acc.description || null]);
        }

        // 2. Seed payment types
        for (const pt of paymentTypes) {
          const isIncome = pt.is_income !== undefined ? pt.is_income : (pt.receivable_yn === 'Y' || pt.noi_yn === 'Y');
          const depTerm = pt.depreciation_term !== undefined ? pt.depreciation_term : 0.00;
          await client.query(`
            INSERT INTO rnt_payment_types (business_id, payment_type_name, depreciation_term, payable_yn, receivable_yn, is_income, description)
            VALUES ($1, $2, $3, $4, $5, $6, $7)
            ON CONFLICT (business_id, payment_type_name) DO UPDATE
            SET depreciation_term = EXCLUDED.depreciation_term,
                payable_yn = EXCLUDED.payable_yn,
                receivable_yn = EXCLUDED.receivable_yn,
                is_income = EXCLUDED.is_income,
                description = EXCLUDED.description;
          `, [bu.business_id, pt.payment_type_name, depTerm, pt.payable_yn, pt.receivable_yn, isIncome, pt.description || null]);
        }

        // 3. Map posting rules
        for (const rule of rules) {
          const debitNum = rule.debit_account_number || rule.debit_account;
          const creditNum = rule.credit_account_number || rule.credit_account;
          if (!debitNum || !creditNum) {
            continue;
          }

          const { rows: ptRows } = await client.query<{ payment_type_id: number }>(
            'SELECT payment_type_id FROM rnt_payment_types WHERE business_id = $1 AND payment_type_name = $2',
            [bu.business_id, rule.payment_type_name]
          );
          const { rows: debitRows } = await client.query<{ account_id: number }>(
            'SELECT account_id FROM rnt_accounts WHERE business_id = $1 AND account_number = $2',
            [bu.business_id, debitNum]
          );
          const { rows: creditRows } = await client.query<{ account_id: number }>(
            'SELECT account_id FROM rnt_accounts WHERE business_id = $1 AND account_number = $2',
            [bu.business_id, creditNum]
          );

          if (ptRows.length > 0 && debitRows.length > 0 && creditRows.length > 0) {
            await client.query(`
              INSERT INTO rnt_pt_rules (business_id, payment_type_id, transaction_type, debit_account, credit_account)
              VALUES ($1, $2, $3, $4, $5)
              ON CONFLICT (business_id, payment_type_id, transaction_type) DO UPDATE
              SET debit_account = EXCLUDED.debit_account,
                  credit_account = EXCLUDED.credit_account;
            `, [bu.business_id, ptRows[0].payment_type_id, rule.transaction_type, debitRows[0].account_id, creditRows[0].account_id]);
          }
        }
      }
    }

    // Synchronize identity and serial sequence counters across the schema
    console.log('[seed] Synchronizing identity sequences...');
    await client.query(`
      DO $$
      DECLARE
          rec RECORD;
          v_max_id BIGINT;
          v_seq_name TEXT;
          v_target_schema TEXT := current_schema();
      BEGIN
          FOR rec IN 
              SELECT 
                  t.table_name,
                  c.column_name,
                  c.is_identity,
                  c.column_default
              FROM information_schema.tables t
              JOIN information_schema.columns c 
                ON t.table_name = c.table_name 
               AND t.table_schema = c.table_schema
              WHERE t.table_schema = v_target_schema 
                AND t.table_type = 'BASE TABLE'
                AND (c.column_default LIKE 'nextval%' OR c.is_identity = 'YES')
              ORDER BY t.table_name, c.column_name
          LOOP
              v_seq_name := pg_get_serial_sequence(format('%I.%I', v_target_schema, rec.table_name), rec.column_name);

              IF v_seq_name IS NOT NULL THEN
                  EXECUTE format('SELECT COALESCE(MAX(%I), 0) + 1 FROM %I.%I', rec.column_name, v_target_schema, rec.table_name)
                     INTO v_max_id;
                  
                  EXECUTE format('SELECT setval(%L, %s, false)', v_seq_name, v_max_id);
              END IF;
          END LOOP;
      END;
      $$;
    `);

    await client.query('COMMIT');
    console.log('[seed] Successfully synchronized fixtures to all active business units.');
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('[seed] Seed script failed:', error);
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

if (require.main === module) {
  const isDryRun = process.argv.includes('--dry-run');
  runSeed(isDryRun).catch(err => {
    console.error(err);
    process.exit(1);
  });
}
