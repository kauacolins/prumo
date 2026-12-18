// Sincroniza todos os itens pela linha de comando: npm run sync
import "dotenv/config";
import { syncAllItems } from "@/lib/sync";

syncAllItems()
  .then((r) => { console.log(JSON.stringify(r, null, 2)); process.exit(0); })
  .catch((e) => { console.error(e); process.exit(1); });
