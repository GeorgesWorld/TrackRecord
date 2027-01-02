import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import { getDatabaseUrl } from "@/lib/secrets";

import * as schema from "./schema";

type Database = PostgresJsDatabase<typeof schema>;

let client: ReturnType<typeof postgres> | undefined;
let database: Database | undefined;

/**
 * Lazily creates the connection so that importing this module during
 * `next build` does not require a live database.
 */
export function getDb(): Database {
  if (!database) {
    const url = getDatabaseUrl();
    if (!url) {
      throw new Error("DATABASE_URL is not set");
    }
    client = postgres(url, { max: 10 });
    database = drizzle(client, { schema });
  }
  return database;
}

export async function closeDb(): Promise<void> {
  await client?.end();
  client = undefined;
  database = undefined;
}

export { schema };
