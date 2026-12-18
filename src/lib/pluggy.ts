import "server-only";

const BASE_URL = "https://api.pluggy.ai";

// ---------- Tipos (só os campos que o Prumo usa) ----------

export type PluggyItem = {
  id: string;
  status?: string;
  executionStatus?: string;
  connector?: { name?: string; primaryColor?: string | null };
  lastUpdatedAt?: string | null;
  consentExpiresAt?: string | null;
  error?: { code?: string; message?: string } | null;
};

export type PluggyAccount = {
  id: string;
  itemId: string;
  type: "BANK" | "CREDIT";
  subtype?: string;
  name: string;
  marketingName?: string | null;
  number?: string | null;
  balance?: number | null;
  creditData?: {
    level?: string | null;
    brand?: string | null;
    creditLimit?: number | null;
    availableCreditLimit?: number | null;
    balanceCloseDate?: string | null;
    balanceDueDate?: string | null;
  } | null;
};

export type PluggyTransaction = {
  id: string;
  accountId: string;
  date: string;
  description: string;
  amount: number;
  type: "DEBIT" | "CREDIT";
  status: "PENDING" | "POSTED";
  category?: string | null;
  merchant?: { name?: string | null; businessName?: string | null } | null;
  creditCardMetadata?: {
    installmentNumber?: number | null;
    totalInstallments?: number | null;
    cardNumber?: string | null;
    billId?: string | null;
    purchaseDate?: string | null;
  } | null;
};

export type PluggyBill = {
  id: string;
  dueDate: string;
  totalAmount: number;
};

type PageResponse<T> = { results: T[]; total?: number; totalPages?: number; page?: number };
type CursorResponse<T> = { results: T[]; next: string | null };

// ---------- Autenticação (apiKey vale 2h; renovamos com folga) ----------

let cachedKey: { value: string; expiresAt: number } | null = null;

async function getApiKey(): Promise<string> {
  if (cachedKey && cachedKey.expiresAt > Date.now()) return cachedKey.value;

  const clientId = process.env.PLUGGY_CLIENT_ID;
  const clientSecret = process.env.PLUGGY_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error("PLUGGY_CLIENT_ID e PLUGGY_CLIENT_SECRET precisam estar no .env");
  }

  const res = await fetch(`${BASE_URL}/auth`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ clientId, clientSecret }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Pluggy /auth falhou: ${res.status} ${await res.text()}`);

  const { apiKey } = (await res.json()) as { apiKey: string };
  cachedKey = { value: apiKey, expiresAt: Date.now() + 100 * 60 * 1000 };
  return apiKey;
}

async function pluggyGet<T>(pathAndQuery: string, retry = true): Promise<T> {
  const res = await fetch(`${BASE_URL}${pathAndQuery}`, {
    headers: { "X-API-KEY": await getApiKey() },
    cache: "no-store",
  });
  if (res.status === 401 && retry) {
    cachedKey = null;
    return pluggyGet<T>(pathAndQuery, false);
  }
  if (!res.ok) throw new Error(`Pluggy GET ${pathAndQuery.split("?")[0]} falhou: ${res.status} ${await res.text()}`);
  return (await res.json()) as T;
}

async function getAllPages<T>(path: string, params: Record<string, string>): Promise<T[]> {
  const all: T[] = [];
  for (let page = 1; ; page++) {
    const qs = new URLSearchParams({ ...params, pageSize: "500", page: String(page) });
    const data = await pluggyGet<PageResponse<T>>(`${path}?${qs}`);
    all.push(...data.results);
    if (!data.totalPages || page >= data.totalPages) return all;
  }
}

// ---------- Endpoints ----------

export function getItem(itemId: string) {
  return pluggyGet<PluggyItem>(`/items/${encodeURIComponent(itemId)}`);
}

export function listAccounts(itemId: string) {
  return getAllPages<PluggyAccount>("/accounts", { itemId });
}

export function listBills(accountId: string) {
  return getAllPages<PluggyBill>("/bills", { accountId });
}

/** GET /v2/transactions (cursor). O GET /transactions paginado foi descontinuado. */
export async function listTransactions(
  accountId: string,
  opts: { dateFrom?: Date; ids?: string[] } = {},
): Promise<PluggyTransaction[]> {
  const params = new URLSearchParams({ accountId });
  if (opts.dateFrom) params.set("dateFrom", opts.dateFrom.toISOString());
  if (opts.ids?.length) params.set("ids", opts.ids.slice(0, 500).join(","));

  const all: PluggyTransaction[] = [];
  let query: string | null = params.toString();
  while (query) {
    const data: CursorResponse<PluggyTransaction> = await pluggyGet(`/v2/transactions?${query}`);
    all.push(...data.results);
    // `next` já vem pronto como query string; usamos como veio.
    query = data.next ? data.next.replace(/^.*\?/, "") : null;
  }
  return all;
}
