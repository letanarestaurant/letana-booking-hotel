import "server-only";

import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { Pool } from "pg";
import { schemaStatements } from "./schema";

export type DatabaseQuery = {
  query<Row extends Record<string, unknown>>(
    sql: string,
    params?: unknown[],
  ): Promise<{ rows: Row[] }>;
};

type Database = DatabaseQuery & {
  close(): Promise<void>;
  transaction<T>(work: (client: DatabaseQuery) => Promise<T>): Promise<T>;
};

const runtime = globalThis as typeof globalThis & {
  letanaDatabase?: Promise<Database>;
};

async function connect(): Promise<Database> {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    if (
      process.env.VERCEL ||
      (process.env.NODE_ENV === "production" &&
        !process.env.LOCAL_DATABASE_PATH)
    ) {
      throw new Error(
        "Set DATABASE_URL to use the production booking database",
      );
    }
    const localPath = process.env.LOCAL_DATABASE_PATH || ".letana-data";
    // The local database is created at runtime and is not part of the deployment.
    return PGlite.create(resolve(/* turbopackIgnore: true */ localPath));
  }

  const pool = new Pool({
    connectionString,
    max: 2,
    connectionTimeoutMillis: 5000,
  });
  pool.on("error", (error) =>
    console.error("Idle database connection failed", error.name),
  );

  return {
    query: (sql, params) => pool.query(sql, params),
    close: () => pool.end(),
    async transaction(work) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const result = await work(client);
        await client.query("COMMIT");
        return result;
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }
    },
  };
}

async function initialize() {
  const database = await connect();
  try {
    await database.transaction(async (client) => {
      await client.query("SELECT pg_advisory_xact_lock(548332441)");
      for (const statement of schemaStatements) {
        await client.query(statement);
      }
      await client.query(
        "INSERT INTO booking_settings (id, is_open) VALUES (1, $1) ON CONFLICT (id) DO NOTHING",
        [
          !process.env.VERCEL &&
            !(
              process.env.DATABASE_URL?.trim() &&
              process.env.NODE_ENV === "production"
            ),
        ],
      );
    });
    return database;
  } catch (error) {
    await database.close().catch(() => undefined);
    throw error;
  }
}

export function getDatabase() {
  runtime.letanaDatabase ??= initialize().catch((error: unknown) => {
    delete runtime.letanaDatabase;
    throw error;
  });
  return runtime.letanaDatabase;
}
