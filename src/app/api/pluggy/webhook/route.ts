import { createHmac, timingSafeEqual } from "node:crypto";
import { after, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { deleteTransactions, refreshTransactionsByIds, syncItem } from "@/lib/sync";

export const runtime = "nodejs";

type WebhookPayload = {
  event: string;
  eventId: string;
  clientId?: string;
  itemId?: string;
  accountId?: string;
  transactionIds?: string[];
};

const MAX_SKEW_SECONDS = 5 * 60;

/** X-Pluggy-Signature: t=<unix>,v1=<hex HMAC-SHA256 de "<t>.<corpo cru>"> */
function verifySignature(header: string | null, rawBody: string, secret: string) {
  if (!header) return false;
  const parts = Object.fromEntries(header.split(",").map((p) => p.trim().split("=", 2)));
  const t = Number(parts.t);
  if (!parts.v1 || !Number.isFinite(t)) return false;
  if (Math.abs(Date.now() / 1000 - t) > MAX_SKEW_SECONDS) return false;

  const expected = createHmac("sha256", secret).update(`${parts.t}.${rawBody}`).digest();
  const received = Buffer.from(parts.v1, "hex");
  return received.length === expected.length && timingSafeEqual(received, expected);
}

export async function POST(req: Request) {
  const secret = process.env.PLUGGY_WEBHOOK_SECRET;
  if (!secret) {
    console.error("[webhook] PLUGGY_WEBHOOK_SECRET não configurado; recusando.");
    return NextResponse.json({ error: "webhook secret not configured" }, { status: 503 });
  }

  const rawBody = await req.text();
  if (!verifySignature(req.headers.get("x-pluggy-signature"), rawBody, secret)) {
    return NextResponse.json({ error: "invalid signature" }, { status: 401 });
  }

  let payload: WebhookPayload;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }
  if (!payload.eventId || !payload.event) {
    return NextResponse.json({ error: "missing event" }, { status: 400 });
  }
  if (payload.clientId && process.env.PLUGGY_CLIENT_ID && payload.clientId !== process.env.PLUGGY_CLIENT_ID) {
    return NextResponse.json({ ignored: true });
  }

  // Idempotência: a Pluggy pode reenviar o mesmo evento.
  const seen = await prisma.webhookEvent.findUnique({ where: { eventId: payload.eventId } });
  if (seen?.processedAt) return NextResponse.json({ duplicate: true });
  if (!seen) {
    await prisma.webhookEvent.create({
      data: {
        eventId: payload.eventId,
        event: payload.event,
        itemId: payload.itemId ?? null,
        payload: JSON.parse(rawBody),
      },
    });
  }

  // A Pluggy exige 2xx em até 10s: processamos depois de responder.
  after(() => processEvent(payload));
  return NextResponse.json({ received: true });
}

async function processEvent(p: WebhookPayload) {
  try {
    switch (p.event) {
      case "item/created":
      case "item/updated":
      case "item/error":
      case "item/login_succeeded":
        if (p.itemId) await syncItem(p.itemId);
        break;
      case "transactions/created":
        // O payload só diz que há novidades; o sync incremental busca tudo da janela.
        if (p.itemId) await syncItem(p.itemId);
        break;
      case "transactions/updated":
        if (p.accountId && p.transactionIds?.length) {
          await refreshTransactionsByIds(p.accountId, p.transactionIds);
        }
        break;
      case "transactions/deleted":
        if (p.transactionIds?.length) await deleteTransactions(p.transactionIds);
        break;
      case "item/deleted":
        if (p.itemId) await prisma.pluggyItem.deleteMany({ where: { id: p.itemId } });
        break;
      default:
        break;
    }
    await prisma.webhookEvent.update({
      where: { eventId: p.eventId },
      data: { processedAt: new Date(), error: null },
    });
  } catch (err) {
    console.error(`[webhook] falha ao processar ${p.event}`, err);
    await prisma.webhookEvent.update({
      where: { eventId: p.eventId },
      data: { error: err instanceof Error ? err.message : String(err) },
    });
  }
}
