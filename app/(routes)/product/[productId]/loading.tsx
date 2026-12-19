import Container from "@/components/ui/container";
import Skeleton from "@/components/ui/skeleton";

// Fast-nav phase: instant skeleton for the product page. This is the
// loading boundary Next prefetches for a dynamic route, so a tap on a
// product card paints THIS immediately (same breadcrumb / gallery /
// info geometry as product-item.tsx, RTL inherited from the layout)
// instead of leaving the previous page frozen until every server
// query finishes. aria-busy + an Arabic status label announce the
// load; the blocks themselves are decorative.
const Loading = () => {
  return (
    <Container>
      <div
        className="px-4 py-6 sm:px-6 lg:px-16 lg:py-10"
        role="status"
        aria-busy="true"
        aria-label="جارٍ تحميل المنتج"
      >
        <span className="sr-only">جارٍ تحميل المنتج…</span>
        {/* Breadcrumb */}
        <div className="mb-5 flex items-center gap-2 lg:mb-8" aria-hidden>
          <Skeleton className="h-4 w-16 rounded-2xl" />
          <Skeleton className="h-4 w-12 rounded-2xl" />
          <Skeleton className="h-4 w-20 rounded-2xl" />
          <Skeleton className="h-4 w-28 rounded-2xl" />
        </div>

        <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-12" aria-hidden>
          {/* Gallery: same aspect / height caps as gallery.tsx, plus
              the thumbnail strip under it on mobile. */}
          <div className="flex flex-col gap-3">
            <Skeleton className="aspect-[4/5] max-h-[56svh] w-full rounded-[1.5rem] border border-[#BFE3D2] lg:aspect-auto lg:h-[calc(100vh-11rem)] lg:max-h-[780px] lg:min-h-[460px]" />
            <div className="flex gap-2.5 lg:hidden">
              <Skeleton className="h-16 w-16 shrink-0 rounded-2xl" />
              <Skeleton className="h-16 w-16 shrink-0 rounded-2xl" />
              <Skeleton className="h-16 w-16 shrink-0 rounded-2xl" />
              <Skeleton className="h-16 w-16 shrink-0 rounded-2xl" />
            </div>
          </div>

          {/* Info column: title, price, color, sizes, CTA. */}
          <div className="mt-6 space-y-5 sm:mt-12 lg:mt-0">
            <div className="space-y-2">
              <Skeleton className="h-8 w-3/4 rounded-2xl" />
              <Skeleton className="h-8 w-1/2 rounded-2xl" />
            </div>
            <Skeleton className="h-7 w-32 rounded-2xl" />
            <div className="flex gap-2">
              <Skeleton className="h-11 w-11 rounded-full" />
              <Skeleton className="h-11 w-11 rounded-full" />
              <Skeleton className="h-11 w-11 rounded-full" />
            </div>
            <div className="flex flex-wrap gap-2">
              <Skeleton className="h-11 w-14 rounded-2xl" />
              <Skeleton className="h-11 w-14 rounded-2xl" />
              <Skeleton className="h-11 w-14 rounded-2xl" />
              <Skeleton className="h-11 w-14 rounded-2xl" />
              <Skeleton className="h-11 w-14 rounded-2xl" />
            </div>
            <Skeleton className="h-11 w-full rounded-full lg:h-14" />
            <Skeleton className="h-11 w-full rounded-full lg:h-12" />
            <div className="space-y-2">
              <Skeleton className="h-4 w-full rounded-2xl" />
              <Skeleton className="h-4 w-5/6 rounded-2xl" />
              <Skeleton className="h-4 w-2/3 rounded-2xl" />
            </div>
          </div>
        </div>
      </div>
    </Container>
  );
};

export default Loading;
