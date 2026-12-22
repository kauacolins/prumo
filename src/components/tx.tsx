import { categoryIcon } from "@/lib/category-icon";
import { shortDate } from "@/lib/money";
import { Money } from "./ui";

/** Ícone da transação: quadrado arredondado cinza claro com o ícone da categoria. */
export function TxTile({ category, isCredit }: { category: string; isCredit: boolean }) {
  const Icon = categoryIcon(category, isCredit);
  return (
    <span className={`icon-tile ${isCredit ? "text-ok" : ""}`} aria-hidden>
      <Icon className="size-5" strokeWidth={1.6} />
    </span>
  );
}

/** Valor (negativo com "-", estorno/pagamento com "+") e data pequena cinza embaixo (sem ela em listas por dia). */
export function TxAmount({ cents, isCredit, date, extra }: { cents: number; isCredit: boolean; date?: Date; extra?: React.ReactNode }) {
  return (
    <div className="shrink-0 text-right">
      <div className={`text-[15px] font-medium ${isCredit ? "text-ok" : ""}`}>
        <Money cents={cents} sign={isCredit ? "+" : "-"} sensitive centsClassName="" />
      </div>
      {date && <div className="num mt-0.5 text-xs text-ink-3">{shortDate(date)}</div>}
      {extra}
    </div>
  );
}
