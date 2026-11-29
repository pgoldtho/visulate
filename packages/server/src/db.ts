import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';
import { AppConfig, loadConfig } from './config';

export interface IDatabasePool {
  query<T extends QueryResultRow = any>(sql: string, params?: any[]): Promise<QueryResult<T>>;
  getClient(): Promise<PoolClient>;
  transaction<T>(callback: (client: PoolClient) => Promise<T>): Promise<T>;
  end(): Promise<void>;
}

export type QueryExecutor = {
  query<T extends QueryResultRow = any>(sql: string, params?: any[]): Promise<QueryResult<T>>;
};

export async function queryOne<T extends QueryResultRow = any>(client: QueryExecutor, sql: string, params: any[] = []): Promise<T> {
  const res = await client.query<T>(sql, params);
  if (!res.rows || res.rows.length === 0) {
    throw new Error(`Expected at least one row, received 0: ${sql}`);
  }
  return res.rows[0];
}

export async function queryOneOrNone<T extends QueryResultRow = any>(client: QueryExecutor, sql: string, params: any[] = []): Promise<T | null> {
  const res = await client.query<T>(sql, params);
  return res.rows && res.rows.length > 0 ? res.rows[0] : null;
}

export async function queryMany<T extends QueryResultRow = any>(client: QueryExecutor, sql: string, params: any[] = []): Promise<T[]> {
  const res = await client.query<T>(sql, params);
  return res.rows || [];
}

class PgDatabasePoolWrapper implements IDatabasePool {
  constructor(private pool: Pool) {}

  async query<T extends QueryResultRow = any>(sql: string, params?: any[]): Promise<QueryResult<T>> {
    return this.pool.query<T>(sql, params);
  }

  async getClient(): Promise<PoolClient> {
    return this.pool.connect();
  }

  async transaction<T>(callback: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await callback(client);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async end(): Promise<void> {
    await this.pool.end();
  }
}

let activePool: IDatabasePool | null = null;

export function createPool(config?: AppConfig): IDatabasePool {
  const cfg = config || loadConfig();

  let pgPool: Pool;
  if (cfg.databaseUrl) {
    pgPool = new Pool({
      connectionString: cfg.databaseUrl,
      min: cfg.dbPoolMin,
      max: cfg.dbPoolMax,
    });
  } else {
    pgPool = new Pool({
      host: cfg.dbHost,
      port: cfg.dbPort,
      database: cfg.dbName,
      user: cfg.dbUser,
      password: cfg.dbPassword,
      min: cfg.dbPoolMin,
      max: cfg.dbPoolMax,
    });
  }

  return new PgDatabasePoolWrapper(pgPool);
}

export function getPool(): IDatabasePool {
  if (!activePool) {
    activePool = createPool();
  }
  return activePool;
}
