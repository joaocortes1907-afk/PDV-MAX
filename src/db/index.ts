import mysql from "mysql2/promise";
import { drizzle } from "drizzle-orm/mysql2";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as {
  mysqlPool: mysql.Pool | undefined;
};

function getPool(): mysql.Pool {
  if (!globalForDb.mysqlPool) {
    const uri = process.env.DATABASE_URL;
    if (!uri) {
      throw new Error("DATABASE_URL não configurada no ambiente (.env).");
    }
    globalForDb.mysqlPool = mysql.createPool({
      uri,
      waitForConnections: true,
      connectionLimit: 10,
      timezone: "Z",
      allowPublicKeyRetrieval: true,
    });
  }
  return globalForDb.mysqlPool;
}

export const pool = getPool();
export const db = drizzle(pool, { schema, mode: "default" });
export type DbClient = typeof db;
export type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
