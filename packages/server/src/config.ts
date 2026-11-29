import * as fs from 'fs';
import * as path from 'path';

/**
 * Deterministically parses a key-value .env formatted file.
 * Handles quoted values and only strips comments when '#' is preceded by whitespace (\s+#),
 * preventing passwords with embedded '#' (e.g. DBcd_0891#99) from being truncated.
 */
export function parseEnvFile(filePath: string): Record<string, string> {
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
      rawVal = rawVal.split(/\s+#/)[0].trim();
    }

    envVars[key] = rawVal;
  }

  return envVars;
}

export interface AppConfig {
  env: string;
  serverPort: number;
  corsOrigin: string;
  dbHost: string;
  dbPort: number;
  dbName: string;
  dbUser: string;
  dbPassword?: string;
  dbPoolMin: number;
  dbPoolMax: number;
  databaseUrl?: string;
}

let cachedConfig: AppConfig | null = null;

export function loadConfig(projectRootDir?: string): AppConfig {
  if (cachedConfig) {
    return cachedConfig;
  }

  const rootDir = projectRootDir || path.resolve(__dirname, '../../..');
  const defaultEnvPath = path.join(rootDir, 'config/default.env');
  const secretEnvPath = path.join(rootDir, '.env');

  const initialKeys = new Set(Object.keys(process.env));
  const defaults = parseEnvFile(defaultEnvPath);
  const secrets = parseEnvFile(secretEnvPath);

  // 1. Non-sensitive defaults
  for (const [key, val] of Object.entries(defaults)) {
    if (!initialKeys.has(key)) {
      process.env[key] = val;
    }
  }

  // 2. Secret overrides from .env
  for (const [key, val] of Object.entries(secrets)) {
    if (!initialKeys.has(key)) {
      process.env[key] = val;
    }
  }

  cachedConfig = {
    env: process.env.NODE_ENV || process.env.MIGRATION_ENV || 'development',
    serverPort: parseInt(process.env.SERVER_PORT || process.env.API_PORT || '4004', 10),
    corsOrigin: process.env.CORS_ORIGIN || process.env.APP_URL || '*',
    dbHost: process.env.PGHOST || process.env.PG_HOST || process.env.DB_HOST || 'localhost',
    dbPort: parseInt(process.env.PGPORT || process.env.PG_PORT || process.env.DB_PORT || '5432', 10),
    dbName: process.env.PGDATABASE || process.env.PG_DATABASE || process.env.DB_NAME || 'property_mgmt',
    dbUser: process.env.PGUSER || process.env.PG_USER || process.env.DB_USER || 'postgres',
    dbPassword: process.env.PGPASSWORD || process.env.PG_PASSWORD || process.env.DB_PASSWORD,
    dbPoolMin: parseInt(process.env.DB_POOL_MIN || '2', 10),
    dbPoolMax: parseInt(process.env.DB_POOL_MAX || '10', 10),
    databaseUrl: process.env.DATABASE_URL,
  };

  return cachedConfig;
}
