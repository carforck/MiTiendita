import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as { pg?: ReturnType<typeof postgres> };
// Reutiliza la conexión entre recargas en caliente de `next dev`
const url = process.env.DATABASE_URL!;
// Pooler en modo transacción (Supabase :6543) no admite prepared statements; DB_PREPARE=false lo fuerza.
const txPooler = /:6543\//.test(url) || process.env.DB_PREPARE === "false";
const client =
  globalForDb.pg ??
  postgres(url, { max: process.env.NODE_ENV === "production" ? 3 : 10, prepare: !txPooler });
if (process.env.NODE_ENV !== "production") globalForDb.pg = client;

export const db = drizzle(client, { schema });
export { client }; // para cerrar la conexión en scripts
export type Db = typeof db;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
export { schema };
