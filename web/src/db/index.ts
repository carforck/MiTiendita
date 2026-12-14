import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as { pg?: ReturnType<typeof postgres> };
// Reutiliza la conexión entre recargas en caliente de `next dev`
const url = process.env.DATABASE_URL!;
// Pooler de Supabase en modo transacción (:6543, el que usa Vercel; DB_PREPARE=false lo fuerza):
// - no admite prepared statements → prepare: false
// - se cuelga si postgres-js encola varias consultas en una misma conexión (pipelining) → max_pipeline: 1
// (El session pooler :5432 no sirve en serverless: se agota con 15 clientes, EMAXCONNSESSION.)
const txPooler = /:6543\//.test(url) || process.env.DB_PREPARE === "false";
const prod = process.env.NODE_ENV === "production";
const client =
  globalForDb.pg ??
  postgres(url, {
    max: prod ? 5 : 10,
    ...(txPooler && { prepare: false, max_pipeline: 1 }),
    ...(prod && { idle_timeout: 20 }),
  });
if (process.env.NODE_ENV !== "production") globalForDb.pg = client;

export const db = drizzle(client, { schema });
export { client }; // para cerrar la conexión en scripts
export type Db = typeof db;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
export { schema };
