import { PrismaClient } from "@/generated/prisma/client";
import { PrismaLibSql } from "@prisma/adapter-libsql";

// libSQL works with both a local SQLite file (DATABASE_URL="file:./dev.db") and a hosted
// Turso database (DATABASE_URL="libsql://…", DATABASE_AUTH_TOKEN="…"). The hosted option is
// what makes the Track Record persist on serverless platforms like Vercel.
function createClient() {
  const adapter = new PrismaLibSql({
    // TURSO_* are what the Vercel Marketplace Turso integration injects.
    url: process.env.TURSO_DATABASE_URL || process.env.DATABASE_URL || "file:./dev.db",
    authToken: process.env.TURSO_AUTH_TOKEN || process.env.DATABASE_AUTH_TOKEN || undefined,
  });
  return new PrismaClient({ adapter });
}

// Reuse one client across hot reloads in dev instead of opening a new connection each time.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };
export const prisma = globalForPrisma.prisma ?? createClient();
if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;

