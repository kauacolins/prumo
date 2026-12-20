import { Skeleton } from "@/components/ui";
import { ListSkeleton } from "@/components/skeletons";

/** Carregando a Fatura: header, filtros, barras do gráfico, resumo e lista. */
export default function Loading() {
  const bars = [40, 65, 52, 80, 100, 58, 34];
  return (
    <div className="space-y-6" role="status" aria-label="Carregando">
      <div className="grid grid-cols-[auto_1fr_auto] items-center gap-3">
        <span className="size-11" aria-hidden />
        <Skeleton className="mx-auto h-5 w-16" />
        <Skeleton className="size-11 rounded-[10px]" />
      </div>
      <div className="flex items-center gap-2">
        <Skeleton className="h-11 w-48 rounded-xl" />
        <Skeleton className="ml-auto h-11 w-28 rounded-lg" />
      </div>
      <div className="panel flex h-48 items-end justify-center gap-1 overflow-hidden px-5 pb-3 pt-9">
        {bars.map((h, i) => (
          <div key={i} className="flex w-12 flex-col items-center gap-2">
            <Skeleton className="w-7 rounded-b-none rounded-t-md" style={{ height: `${h}%` }} />
            <Skeleton className="h-3 w-8" />
          </div>
        ))}
      </div>
      <div className="space-y-3">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-10 w-56" />
        <Skeleton className="h-3.5 w-40" />
        <Skeleton className="h-3.5 w-36" />
      </div>
      <div className="flex gap-6 border-b border-line pb-3">
        <Skeleton className="h-4 w-12" />
        <Skeleton className="h-4 w-16" />
      </div>
      <ListSkeleton />
    </div>
  );
}
