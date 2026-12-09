import "dotenv/config";
import fs from "fs";
import path from "path";
import mysql from "mysql2/promise";

async function runMigrations() {
  const uri = process.env.DATABASE_URL;
  if (!uri) {
    throw new Error("DATABASE_URL não definida no .env");
  }

  const connection = await mysql.createConnection({
    uri,
    multipleStatements: true,
    timezone: "Z",
    allowPublicKeyRetrieval: true,
  });

  try {
    await connection.query(`
      CREATE TABLE IF NOT EXISTS _migrations (
        id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(255) NOT NULL UNIQUE,
        applied_at DATETIME(3) NOT NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    const migrationsDir = path.join(process.cwd(), "src", "db", "migrations");
    const files = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.endsWith(".sql"))
      .sort();

    const [rows] = await connection.query<mysql.RowDataPacket[]>(
      "SELECT name FROM _migrations"
    );
    const applied = new Set(rows.map((r) => String(r.name)));

    for (const file of files) {
      if (applied.has(file)) {
        console.log(`[migrate] já aplicada: ${file}`);
        continue;
      }
      const sqlContent = fs.readFileSync(path.join(migrationsDir, file), "utf8");
      console.log(`[migrate] aplicando: ${file}`);
      await connection.query(sqlContent);
      await connection.query(
        "INSERT INTO _migrations (name, applied_at) VALUES (?, UTC_TIMESTAMP(3))",
        [file]
      );
      console.log(`[migrate] ok: ${file}`);
    }
  } finally {
    await connection.end();
  }
}

runMigrations()
  .then(() => {
    console.log("[migrate] concluído com sucesso.");
    process.exit(0);
  })
  .catch((err) => {
    console.error("[migrate] erro:", err);
    process.exit(1);
  });
