import { Skeleton } from "@/components/ui";
import { ListSkeleton } from "@/components/skeletons";

export default function Loading() {
  return (
    <div className="space-y-6" role="status" aria-label="Carregando">
      <div className="flex items-center justify-between gap-3">
        <div className="space-y-2">
          <Skeleton className="h-6 w-28" />
          <Skeleton className="h-3.5 w-36" />
        </div>
        <Skeleton className="h-11 w-48 rounded-xl" />
      </div>
      <div className="flex gap-6 border-b border-line pb-3">
        <Skeleton className="h-4 w-14" />
        <Skeleton className="h-4 w-20" />
      </div>
      <ListSkeleton />
    </div>
  );
}
