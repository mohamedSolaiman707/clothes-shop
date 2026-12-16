"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Heart } from "lucide-react";

import ProductCard from "@/components/ui/product-card";
import Footer from "@/components/footer";
import { Button } from "@/components/ui/button";
import Skeleton from "@/components/ui/skeleton";
import useFavorites from "@/hooks/use-favorites";
import { getAllProducts } from "@/lib/apiCalls";
import { formatProductCount } from "@/lib/format";
import { Product } from "@/types";

// Wishlist phase: «المفضلة» — the pieces a customer saved for later.
// Identical from the customer's view whether the list came from guest
// localStorage or from their account (components/favorites-sync.tsx
// keeps the store mirroring the right source). Only product IDs are
// stored anywhere; details/prices/stock are fetched fresh here, so a
// price change or a sold-out piece shows honestly («نفدت الكمية»
// badge on the card) instead of a stale snapshot. Products deleted
// from the catalog are pruned from the list without errors.
const FavoritesPage = () => {
  const ids = useFavorites((state) => state.ids);
  const prune = useFavorites((state) => state.prune);

  const [catalog, setCatalog] = useState<Product[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  // Smart-recovery phase: «نزل سعره» badges for signed-in customers
  // (price snapshot at save vs current price, computed server-side).
  // Guests get no badge — no snapshot exists for them, never invented.
  const [priceDrops, setPriceDrops] = useState<
    Map<string, { priceAtAdd: number; currentPrice: number }>
  >(new Map());

  useEffect(() => {
    let cancelled = false;
    fetch("/api/favorites")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data || !Array.isArray(data.priceDrops)) return;
        setPriceDrops(
          new Map(
            data.priceDrops.map(
              (drop: {
                productId: string;
                priceAtAdd: number;
                currentPrice: number;
              }) => [
                drop.productId,
                { priceAtAdd: drop.priceAtAdd, currentPrice: drop.currentPrice },
              ]
            )
          )
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    getAllProducts()
      .then((data) => {
        if (cancelled) return;
        const products: Product[] = Array.isArray(data) ? data : [];
        setCatalog(products);
        // Drop saved IDs whose products were deleted from the catalog.
        prune(products.map((product) => product.id));
      })
      .catch(() => {
        if (!cancelled) setLoadFailed(true);
      });
    return () => {
      cancelled = true;
    };
    // Fetch once on mount; ids changes (heart toggles) re-filter locally.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const favorites = useMemo(() => {
    if (!catalog) return [];
    const byId = new Map(catalog.map((product) => [product.id, product]));
    return ids
      .map((id) => byId.get(id))
      .filter((product): product is Product => Boolean(product));
  }, [catalog, ids]);

  return (
    <div>
      <div className="mx-auto min-h-screen max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-5 flex flex-wrap items-end gap-x-4 gap-y-1">
          <h1 className="text-3xl font-black lg:text-4xl">
            المفضلة
            <span className="mt-2 block h-1.5 w-16 bg-brand" />
          </h1>
          {catalog && favorites.length > 0 ? (
            <p className="pb-1 font-bold text-neutral-500">
              {formatProductCount(favorites.length)}
            </p>
          ) : null}
        </div>

        {!catalog && !loadFailed ? (
          <div className="grid grid-cols-2 gap-3 sm:gap-6 md:grid-cols-3 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="aspect-[3/4] rounded-none" />
            ))}
          </div>
        ) : loadFailed ? (
          <div className="flex flex-col items-center gap-4 border-2 border-ink bg-white px-6 py-16 text-center shadow-hard">
            <Heart className="h-14 w-14" />
            <h2 className="text-2xl font-black">
              معرفناش نحمّل المفضلة دلوقتي
            </h2>
            <p className="max-w-md font-semibold text-neutral-600">
              حصلت مشكلة في الاتصال. حدّث الصفحة وحاول مرة أخرى — القطع
              اللي حفظتها لسه محفوظة.
            </p>
            <Button
              onClick={() => window.location.reload()}
              className="h-12 border-2 border-ink bg-ink px-8 font-black text-paper shadow-hard hover:bg-brand hover:text-white"
            >
              حدّث الصفحة
            </Button>
          </div>
        ) : favorites.length === 0 ? (
          <div className="flex flex-col items-center gap-4 border-2 border-ink bg-white px-6 py-16 text-center shadow-hard">
            <Heart className="h-14 w-14" />
            <h2 className="text-2xl font-black">لسه محفظتش أي قطعة</h2>
            <p className="max-w-md font-semibold text-neutral-600">
              دوس على القلب في أي قطعة تعجبك وهتلاقيها مستنياك هنا لما
              تبقى جاهز تشتري.
            </p>
            <Button
              asChild
              className="h-12 border-2 border-ink bg-ink px-8 font-black text-paper shadow-hard hover:bg-brand hover:text-white"
            >
              <Link href="/shop">تسوّق الآن</Link>
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:gap-6 md:grid-cols-3 lg:grid-cols-4">
            {favorites.map((product) => {
              const drop = priceDrops.get(product.id);
              return (
                <div key={product.id} className="relative">
                  {drop && (
                    <span className="absolute start-2 top-2 z-10 -rotate-3 border-2 border-ink bg-brand px-2 py-0.5 text-xs font-black text-white shadow-hard">
                      نزل سعره 🎉
                    </span>
                  )}
                  <ProductCard data={product} />
                </div>
              );
            })}
          </div>
        )}
      </div>
      <Footer />
    </div>
  );
};

export default FavoritesPage;
