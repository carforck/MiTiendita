import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as { pg?: ReturnType<typeof postgres> };
// Reutiliza la conexión entre recargas en caliente de `next dev`
const url = process.env.DATABASE_URL!;
// Pooler en modo transacción (Supabase :6543) no admite prepared statements; DB_PREPARE=false lo fuerza.
// Ojo: ese modo además se cuelga cuando postgres-js encola varias consultas en una conexión (pipelining),
// por eso en Vercel se usa el session pooler (:5432) con pocas conexiones que se liberan al quedar ociosas.
const txPooler = /:6543\//.test(url) || process.env.DB_PREPARE === "false";
const prod = process.env.NODE_ENV === "production";
const client =
  globalForDb.pg ??
  postgres(url, { max: prod ? 3 : 10, prepare: !txPooler, ...(prod && { idle_timeout: 20 }) });
if (process.env.NODE_ENV !== "production") globalForDb.pg = client;

export const db = drizzle(client, { schema });
export { client }; // para cerrar la conexión en scripts
export type Db = typeof db;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
export { schema };
