import { Pool } from 'pg';
import * as fs from 'fs';
import * as path from 'path';
import * as dotenv from 'dotenv';

dotenv.config();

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

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    console.log('[seed] DATABASE_URL not configured. Completed JSON verification in offline mode.');
    return;
  }

  const pool = new Pool({ connectionString });
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    console.log('[seed] Connected to database, synchronizing seed catalogs...');

    // 1. Seed global user roles
    console.log('[seed] Synchronizing canonical user roles...');
    for (const role of userRoles) {
      await client.query(`
        INSERT INTO rnt_user_roles (role_id, role_name, description)
        VALUES ($1, $2, $3)
        ON CONFLICT (role_name) DO UPDATE
        SET description = EXCLUDED.description;
      `, [role.role_id, role.role_name, role.description || null]);
    }

    // 2. Seed navigation menu tabs and role access mappings
    console.log('[seed] Synchronizing navigation menu hierarchy and role permissions...');
    const sortedTabs = [...navMenus].sort((a, b) => {
      if (!a.parent_tab && b.parent_tab) return -1;
      if (a.parent_tab && !b.parent_tab) return 1;
      return (a.display_seq || 0) - (b.display_seq || 0);
    });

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

      if (tab.roles && tab.roles.length > 0) {
        for (const roleCode of tab.roles) {
          const { rows: roleRows } = await client.query<{ role_id: number }>(
            'SELECT role_id FROM rnt_user_roles WHERE role_name = $1',
            [roleCode]
          );
          if (roleRows.length > 0) {
            await client.query(`
              INSERT INTO rnt_menu_roles (tab_name, role_id)
              VALUES ($1, $2)
              ON CONFLICT (tab_name, role_id) DO NOTHING;
            `, [tab.tab_name, roleRows[0].role_id]);
          }
        }
      }
    }

    // Fetch all business units for per-BU accounting catalogs
    const { rows: bus } = await client.query<{ business_id: number; business_name: string }>(
      'SELECT business_id, business_name FROM rnt_business_units'
    );

    if (bus.length === 0) {
      console.log('[seed] No business units found in target database. Seed templates are verified and ready for deployment.');
      await client.query('COMMIT');
      return;
    }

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
              account_type = EXCLUDED.account_type;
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
              is_income = EXCLUDED.is_income;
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
