// Applies prisma/migrations/*/migration.sql to the database in DATABASE_URL (local file or
// hosted Turso). `prisma migrate deploy` can't talk to a libsql:// URL, so this does the same
// job: run each migration once, in order, and record it in a _ledger_migrations table.
//
// Usage:  npx tsx scripts/migrate-remote.ts
// Reads DATABASE_URL / DATABASE_AUTH_TOKEN from .env.local (or the environment).

import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });

import { createClient } from "@libsql/client";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

async function main() {
  const url = process.env.TURSO_DATABASE_URL || process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL (or TURSO_DATABASE_URL) is not set");
  const authToken = process.env.TURSO_AUTH_TOKEN || process.env.DATABASE_AUTH_TOKEN || undefined;
  console.log(`Migrating ${url.startsWith("file:") ? url : new URL(url).host}`);

  const db = createClient({ url, authToken });
  await db.execute(
    `CREATE TABLE IF NOT EXISTS "_ledger_migrations" ("name" TEXT PRIMARY KEY, "appliedAt" TEXT NOT NULL)`
  );

  // A database previously set up by `prisma migrate dev` already has its migrations applied;
  // carry those over so they aren't re-run.
  const prismaTable = await db.execute(
    `SELECT name FROM sqlite_master WHERE type='table' AND name='_prisma_migrations'`
  );
  if (prismaTable.rows.length) {
    await db.execute(
      `INSERT OR IGNORE INTO "_ledger_migrations" SELECT migration_name, COALESCE(finished_at, started_at) FROM "_prisma_migrations" WHERE finished_at IS NOT NULL`
    );
  }

  const applied = new Set(
    (await db.execute(`SELECT name FROM "_ledger_migrations"`)).rows.map((r) => String(r.name))
  );

  const dir = join(process.cwd(), "prisma", "migrations");
  const migrations = readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();

  for (const name of migrations) {
    if (applied.has(name)) {
      console.log(`  skip   ${name}`);
      continue;
    }
    const sql = readFileSync(join(dir, name, "migration.sql"), "utf8");
    await db.executeMultiple(sql);
    await db.execute({
      sql: `INSERT INTO "_ledger_migrations" (name, appliedAt) VALUES (?, ?)`,
      args: [name, new Date().toISOString()],
    });
    console.log(`  apply  ${name}`);
  }
  console.log("Database is up to date.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
