import { CreditCardSkeleton } from "@/components/credit-card";
import { Skeleton } from "@/components/ui";
import { ListSkeleton } from "@/components/skeletons";

/** Carregando o Início: mesmos blocos da tela, em cinza suave. */
export default function Loading() {
  return (
    <div className="space-y-8" role="status" aria-label="Carregando">
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <Skeleton className="h-6 w-32" />
          <Skeleton className="h-3.5 w-24" />
        </div>
        <Skeleton className="size-11 rounded-[10px]" />
      </div>
      <div className="space-y-2">
        <Skeleton className="h-3.5 w-40" />
        <Skeleton className="h-9 w-52" />
      </div>
      <div className="-mx-5 flex gap-3 overflow-hidden px-5">
        <CreditCardSkeleton />
        <CreditCardSkeleton />
      </div>
      <div className="grid grid-cols-4 gap-2">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex flex-col items-center gap-2">
            <Skeleton className="size-12 rounded-xl" />
            <Skeleton className="h-3 w-14" />
          </div>
        ))}
      </div>
      <ListSkeleton />
    </div>
  );
}
