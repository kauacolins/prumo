import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

/**
 * O pg trata sslmode=require/prefer/verify-ca como verify-full e avisa que isso vai mudar na próxima
 * versão (passará a valer a semântica do libpq, mais fraca). Pedimos verify-full explicitamente:
 * mesmo comportamento de hoje, sem o aviso, e sem enfraquecer quando o pg for atualizado.
 */
export function withVerifiedSsl(url: string) {
  return url.replace(/([?&]sslmode=)(require|prefer|verify-ca)\b/, "$1verify-full");
}

// DATABASE_URL is Neon's pooled (-pooler) URL; the app runs as a long-lived
// Node server, so node-postgres (via PrismaPg) is the right driver.
function createPrismaClient() {
  const adapter = new PrismaPg({ connectionString: withVerifiedSsl(process.env.DATABASE_URL!) });
  return new PrismaClient({ adapter });
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
