// Cadastro interno (o app não tem tela de cadastro):
//   npm run user:create -- voce@email.com "Seu Nome"
// Se o e-mail já existir, só troca a senha.
import "dotenv/config";
import { createInterface } from "node:readline/promises";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";

async function main() {
  const email = process.argv[2]?.trim().toLowerCase();
  const name = process.argv[3]?.trim() || null;
  if (!email || !email.includes("@")) throw new Error('Uso: npm run user:create -- <email> ["Nome"]');

  const password =
    process.env.NEW_USER_PASSWORD ??
    (await (async () => {
      const rl = createInterface({ input: process.stdin, output: process.stdout });
      const answer = await rl.question("Senha (mín. 8 caracteres): ");
      rl.close();
      return answer;
    })());
  if (password.length < 8) throw new Error("Senha muito curta.");

  const passwordHash = await bcrypt.hash(password, 12);
  const user = await prisma.user.upsert({
    where: { email },
    create: { email, name, passwordHash },
    update: { passwordHash, ...(name ? { name } : {}) },
  });
  console.log(`Conta pronta: ${user.email}`);
}

main().then(() => process.exit(0)).catch((e) => { console.error(e.message ?? e); process.exit(1); });
