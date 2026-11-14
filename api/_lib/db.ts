import { Pool, type PoolConfig, type PoolClient, type QueryResult, type QueryResultRow } from "pg";

let sharedPool: Pool | undefined;

export function databasePoolOptions(connectionString: string, max: number, env: Record<string, string | undefined> = process.env, overrides: Partial<PoolConfig> = {}): PoolConfig {
  const parsed = new URL(connectionString);
  if (!["postgres:", "postgresql:"].includes(parsed.protocol)) throw new Error("Database connections require PostgreSQL.");
  const production = env.NODE_ENV === "production" || env.VERCEL === "1";
  if (production) {
    if (parsed.searchParams.get("sslmode") === "disable") throw new Error("Production PostgreSQL connections must use TLS.");
    // pg parses URL SSL options after the explicit ssl setting. Remove those
    // overrides so sslmode=require cannot silently disable certificate checks.
    for (const key of ["sslmode", "ssl", "sslcert", "sslkey", "sslrootcert", "uselibpqcompat"]) parsed.searchParams.delete(key);
  }
  return {
    connectionString: production ? parsed.toString() : connectionString,
    max,
    connectionTimeoutMillis: 3_000,
    idleTimeoutMillis: 30_000,
    statement_timeout: 5_000,
    ...(production ? { ssl: { rejectUnauthorized: true } } : {}),
    ...overrides,
  };
}

function configuredDatabaseUrl(): string {
  const testMode = process.env.NODE_ENV === "test";
  const value = testMode ? process.env.TEST_DATABASE_URL : process.env.DATABASE_URL;
  if (!value) throw new Error("DATABASE_URL is required for the Premium runtime.");

  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error("DATABASE_URL must be a PostgreSQL URL.");
  }
  if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") {
    throw new Error("DATABASE_URL must use PostgreSQL.");
  }
  if (process.env.NODE_ENV === "production" || process.env.VERCEL === "1") {
    if (parsed.searchParams.get("sslmode") === "disable") {
      throw new Error("Production PostgreSQL connections must use TLS.");
    }
  }
  return value;
}

export function getDatabasePool(): Pool {
  if (sharedPool) return sharedPool;

  sharedPool = new Pool(databasePoolOptions(configuredDatabaseUrl(), 1));

  sharedPool.on("error", () => {
    // Do not log connection strings, driver messages, or request data.
  });
  return sharedPool;
}

export async function runInTransaction<T>(
  work: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await getDatabasePool().connect();
  try {
    await client.query("BEGIN");
    await client.query("SET LOCAL statement_timeout = '5s'");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

export async function query<Row extends QueryResultRow = QueryResultRow>(
  text: string,
  values: readonly unknown[] = [],
): Promise<QueryResult<Row>> {
  return getDatabasePool().query<Row>(text, [...values]);
}

export async function closeDatabasePool(): Promise<void> {
  const pool = sharedPool;
  sharedPool = undefined;
  if (pool) await pool.end();
}
