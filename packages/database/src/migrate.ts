import { Pool } from 'pg';
import * as fs from 'fs';
import * as path from 'path';

/**
 * Deterministically parses a key-value .env formatted file.
 * Handles quoted values and only strips comments when '#' is preceded by whitespace (\s+#),
 * preventing passwords with embedded '#' (e.g. DBcd_0891#99) from being truncated.
 */
function parseEnvFile(filePath: string): Record<string, string> {
  if (!fs.existsSync(filePath)) {
    return {};
  }

  const content = fs.readFileSync(filePath, 'utf-8');
  const envVars: Record<string, string> = {};

  for (const line of content.split('\n')) {
    const stripped = line.trim();
    if (!stripped || stripped.startsWith('#')) {
      continue;
    }

    const match = stripped.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!match) {
      continue;
    }

    const key = match[1];
    let rawVal = match[2].trim();

    if ((rawVal.startsWith('"') && rawVal.endsWith('"')) || (rawVal.startsWith("'") && rawVal.endsWith("'"))) {
      rawVal = rawVal.slice(1, -1);
    } else {
      // Remove inline comments only if preceded by whitespace
      rawVal = rawVal.split(/\s+#/)[0].trim();
    }

    envVars[key] = rawVal;
  }

  return envVars;
}

/**
 * Loads configuration following the dual-layer architecture:
 * Precedence: Process Environment Variables > .env secrets > config/default.env defaults
 */
function loadConfiguration(): void {
  const initialKeys = new Set(Object.keys(process.env));

  // Determine repository root (3 levels up from packages/database/src)
  const rootDir = path.resolve(__dirname, '../../..');
  const defaultEnvPath = path.join(rootDir, 'config/default.env');
  const secretEnvPath = path.join(rootDir, '.env');

  const defaults = parseEnvFile(defaultEnvPath);
  const secrets = parseEnvFile(secretEnvPath);

  // 1. Load non-sensitive defaults from config/default.env if not set in process.env
  for (const [key, val] of Object.entries(defaults)) {
    if (!initialKeys.has(key)) {
      process.env[key] = val;
    }
  }

  // 2. Load secrets from .env (overriding default.env, but not process.env)
  for (const [key, val] of Object.entries(secrets)) {
    if (!initialKeys.has(key)) {
      process.env[key] = val;
    }
  }
}

// Initialize configuration
loadConfiguration();

/**
 * Creates a PostgreSQL connection pool dynamically without hardcoded credential fallbacks.
 * Prioritizes DATABASE_URL if provided, then falls back to PG_* and DB_* environment variables.
 */
export function createDatabasePool(): Pool {
  if (process.env.DATABASE_URL) {
    return new Pool({ connectionString: process.env.DATABASE_URL });
  }

  return new Pool({
    host: process.env.PGHOST || process.env.PG_HOST || process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.PGPORT || process.env.PG_PORT || process.env.DB_PORT || '5432', 10),
    database: process.env.PGDATABASE || process.env.PG_DATABASE || process.env.DB_NAME || 'property_mgmt',
    user: process.env.PGUSER || process.env.PG_USER || process.env.DB_USER || 'postgres',
    password: process.env.PGPASSWORD || process.env.PG_PASSWORD || process.env.DB_PASSWORD,
  });
}

export async function runMigrations(targetDir?: string): Promise<string[]> {
  const pool = createDatabasePool();
  const client = await pool.connect();
  const applied: string[] = [];

  try {
    await client.query('BEGIN');

    // Create migrations ledger table if not exists
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (\n        version VARCHAR(255) PRIMARY KEY,\n        applied_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()\n      );
    `);

    const { rows: existingRows } = await client.query<{ version: string }>(
      'SELECT version FROM schema_migrations'
    );
    const existingVersions = new Set(existingRows.map(r => r.version));

    const migrationsDir = targetDir || path.resolve(__dirname, '../migrations');
    const files = fs.readdirSync(migrationsDir)
      .filter(f => f.endsWith('.sql'))
      .sort();

    for (const file of files) {
      if (existingVersions.has(file)) {
        console.log(`[migrate] Skipping already applied migration: ${file}`);
        continue;
      }

      console.log(`[migrate] Applying migration: ${file}`);
      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf-8');
      await client.query(sql);

      await client.query(
        'INSERT INTO schema_migrations (version) VALUES ($1)',
        [file]
      );
      applied.push(file);
      console.log(`[migrate] Successfully applied: ${file}`);
    }

    await client.query('COMMIT');
    console.log(`[migrate] Complete. ${applied.length} new migration(s) applied.`);
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('[migrate] Migration failed, transaction rolled back:', error);
    throw error;
  } finally {
    client.release();
    await pool.end();
  }

  return applied;
}

if (require.main === module) {
  runMigrations().catch(err => {
    if (err && (err.code === '28P01' || err.message?.includes('password authentication failed'))) {
      const activeUser = process.env.PGUSER || process.env.PG_USER || process.env.DB_USER || 'postgres';
      console.error(`\n[migrate] Authentication failed for PostgreSQL user: "${activeUser}".`);
      console.error('[migrate] Troubleshooting steps:');
      console.error('  1. If running as the PostgreSQL administrator (e.g. "postgres"), specify DB_USER=postgres in your .env');
      console.error('     or pass PGUSER=postgres in your environment:');
      console.error('       PGUSER=postgres npm --prefix packages/database run migrate');
      console.error('  2. If passwords contain special characters (especially "#"), wrap them in double quotes in .env:');
      console.error('       DB_PASSWORD="your_password"');
      console.error('  3. If using the dedicated application user "rntmgr_app", verify this user exists in PostgreSQL:');
      console.error("       psql -U postgres -c \"CREATE USER rntmgr_app WITH PASSWORD '<password>';\"");
      console.error('     and verify DB_PASSWORD in .env matches.');
      console.error('  4. Note: Installing PostgreSQL extensions (postgis, uuid-ossp, pgcrypto) requires superuser privileges.\n');
    }
    console.error(err);
    process.exit(1);
  });
}
