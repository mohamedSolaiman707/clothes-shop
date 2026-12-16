import Skeleton from "@/components/ui/skeleton";

// Fast-nav phase: category pages get the same instant skeleton the
// shop index already had (app/(routes)/shop/loading.tsx), shaped to
// this route's heading + 2/3-column card grid, so tapping a category
// paints immediately instead of freezing on the previous page.
const Loading = () => {
  return (
    <div
      className="w-full h-full"
      role="status"
      aria-busy="true"
      aria-label="جارٍ تحميل المنتجات"
    >
      <span className="sr-only">جارٍ تحميل المنتجات…</span>
      <div aria-hidden>
        <Skeleton className="mb-5 h-9 w-44 rounded-none" />
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="space-y-2">
              <Skeleton className="aspect-[3/4] rounded-none" />
              <Skeleton className="h-4 w-3/4 rounded-none" />
              <Skeleton className="h-4 w-1/3 rounded-none" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default Loading;
