import Link from "next/link";
import {
  assignAction,
  setCategoryAction,
  splitEquallyAction,
  toggleIgnoreAction,
  unassignAction,
} from "@/app/actions";
import { formatBRL } from "@/lib/money";
import { TxTile } from "./tx";
import { Money, Notice, PersonDot } from "./ui";

const fullDate = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

type DetailTx = {
  id: string;
  type: string;
  date: Date;
  amountCents: number;
  ignored: boolean;
  categoryOverride: string | null;
  splits: { id: string; personId: string; amountCents: number; person: { name: string; color: string } }[];
};

/** Detalhe da compra na folha de Compras e Fatura: atribuir, dividir, desfazer, não contar e categoria. */
export function TxDetail({
  tx,
  name,
  category,
  installment,
  card,
  note,
  people,
}: {
  tx: DetailTx;
  name: string;
  category: string;
  installment: string | null;
  card: string;
  /** Informação extra em cinza (ex.: "Pendente no banco"). */
  note?: string;
  people: { id: string; name: string; color: string }[];
}) {
  const isCredit = tx.type === "CREDIT";
  return (
    <>
      <div className="flex items-start gap-3 pr-10">
        <TxTile category={category} isCredit={isCredit} />
        <div className="min-w-0">
          <h2 className="text-[17px] font-semibold leading-snug tracking-tight">{name}</h2>
          <p className="mt-0.5 text-[13px] text-ink-2">
            {fullDate.format(tx.date)} · {card}
            {installment && ` · parcela ${installment}`}
          </p>
          {note && <p className="mt-0.5 text-[13px] text-ink-3">{note}</p>}
        </div>
      </div>

      <p className={`text-[28px] font-semibold leading-none tracking-tight ${isCredit ? "text-ok" : ""}`}>
        <Money cents={tx.amountCents} sign={isCredit ? "+" : "-"} sensitive />
      </p>

      {tx.splits.length > 0 && (
        <ul className="space-y-1 text-[13px] text-ink-2">
          {tx.splits.map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5">
                <PersonDot color={s.person.color} /> {s.person.name}
              </span>
              <span className="num">{formatBRL(s.amountCents)}</span>
            </li>
          ))}
        </ul>
      )}

      {isCredit ? (
        <p className="text-[13px] text-ink-2">Pagamentos e estornos não precisam de dono.</p>
      ) : (
        <>
          <form action={setCategoryAction} className="space-y-1.5">
            <input type="hidden" name="txId" value={tx.id} />
            <label className="label" htmlFor={`sheet-cat-${tx.id}`}>Categoria</label>
            <div className="flex gap-2">
              <input
                id={`sheet-cat-${tx.id}`}
                name="category"
                list="categories"
                defaultValue={tx.categoryOverride ?? ""}
                placeholder={category}
                autoComplete="off"
                enterKeyHint="done"
                className="field"
              />
              <button className="btn min-h-12 shrink-0">Salvar</button>
            </div>
          </form>

          {people.length > 0 ? (
            <form action={assignAction} className="space-y-2">
              <input type="hidden" name="txId" value={tx.id} />
              <p className="label mb-0">De quem é</p>
              <div className="flex flex-wrap gap-2">
                {people.map((p) => {
                  const owner = tx.splits.length === 1 && tx.splits[0].personId === p.id;
                  return (
                    <button
                      key={p.id}
                      name="personId"
                      value={p.id}
                      aria-pressed={owner}
                      className={`btn min-h-11 ${owner ? "border-brand bg-brand text-white hover:border-brand" : ""}`}
                    >
                      <PersonDot color={p.color} /> {p.name}
                    </button>
                  );
                })}
              </div>
              <label className="flex min-h-10 items-center gap-2 text-[13px] text-ink-2">
                <input type="checkbox" name="remember" className="size-4 accent-[var(--color-brand)]" />
                Lembrar para as próximas compras iguais
              </label>
            </form>
          ) : (
            <Notice action={<Link href="/configuracoes?aba=pessoas" className="btn-sm">Cadastrar</Link>}>
              Cadastre as pessoas que usam o cartão para dizer de quem é esta compra.
            </Notice>
          )}

          <div className="grid grid-cols-2 gap-2">
            {people.length > 1 && (
              <form action={splitEquallyAction}>
                <input type="hidden" name="txId" value={tx.id} />
                <button className="btn min-h-11 w-full">Dividir igualmente</button>
              </form>
            )}
            {tx.splits.length > 0 && (
              <form action={unassignAction}>
                <input type="hidden" name="txId" value={tx.id} />
                <button className="btn min-h-11 w-full">Desfazer</button>
              </form>
            )}
            <form action={toggleIgnoreAction}>
              <input type="hidden" name="txId" value={tx.id} />
              <button className="btn min-h-11 w-full">{tx.ignored ? "Voltar a contar" : "Não contar"}</button>
            </form>
          </div>
        </>
      )}
    </>
  );
}
