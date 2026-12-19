"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Heart } from "lucide-react";
import { http as axios } from "@/lib/http";
import { toast } from "@/lib/toast";

import ProductCard from "@/components/ui/product-card";
import Footer from "@/components/footer";
import { Button } from "@/components/ui/button";
import Skeleton from "@/components/ui/skeleton";
import useFavorites from "@/hooks/use-favorites";
import { getProductsByIds } from "@/lib/apiCalls";
import { formatProductCount } from "@/lib/format";
import { Product } from "@/types";
import SectionBoundary from "@/components/section-boundary";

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
  // Hardening: price-drop WhatsApp alerts are explicit opt-in per
  // favorite (default off). Guests have no account rows, so no toggle.
  const [alertOptIns, setAlertOptIns] = useState<Record<string, boolean>>(
    {}
  );
  const [optInLoaded, setOptInLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/favorites")
      .then((r) => (r.ok ? r.json().catch(() => null) : null))
      .then((data) => {
        if (cancelled || !data) return;
        if (data.alertOptIns && typeof data.alertOptIns === "object" && !Array.isArray(data.alertOptIns)) {
          setAlertOptIns(data.alertOptIns);
          setOptInLoaded(true);
        }
        if (!Array.isArray(data.priceDrops)) return;
        setPriceDrops(
          new Map(
            data.priceDrops
              .filter(
                (drop: { productId?: unknown; priceAtAdd?: unknown; currentPrice?: unknown }) =>
                  drop &&
                  typeof drop.productId === "string" &&
                  Number.isFinite(Number(drop.priceAtAdd)) &&
                  Number.isFinite(Number(drop.currentPrice))
              )
              .map(
                (drop: {
                  productId: string;
                  priceAtAdd: number;
                  currentPrice: number;
                }) => [
                  drop.productId,
                  { priceAtAdd: Number(drop.priceAtAdd), currentPrice: Number(drop.currentPrice) },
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

  // ZOMA scale: fetch ONLY the saved ids (bounded cards), never the
  // whole catalog. Re-runs when the saved set changes (hydration,
  // heart toggles, account sync); deleted/archived ids are pruned.
  const idsKey = (Array.isArray(ids) ? ids : []).join(",");
  useEffect(() => {
    let cancelled = false;
    const requested = idsKey ? idsKey.split(",") : [];
    if (requested.length === 0) {
      setCatalog([]);
      return;
    }
    getProductsByIds(requested)
      .then((data) => {
        if (cancelled) return;
        const products: Product[] = (Array.isArray(data) ? data : []).filter(
          (product) =>
            product &&
            typeof product.id === "string" &&
            product.id &&
            typeof product.title === "string" &&
            Number.isFinite(Number(product.price))
        );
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idsKey]);

  const toggleAlertOptIn = async (productId: string, next: boolean) => {
    setAlertOptIns((current) => ({ ...current, [productId]: next }));
    try {
      const { data } = await axios.patch("/api/favorites", {
        productId,
        alertOptIn: next,
      });
      if (data?.alertOptIns) setAlertOptIns(data.alertOptIns);
      toast.success(
        next
          ? "هنعلّمك واتساب لو سعرها نزل"
          : "اتوقف تنبيه نزول السعر للقطعة دي"
      );
    } catch {
      setAlertOptIns((current) => ({ ...current, [productId]: !next }));
      toast.error("حصلت مشكلة واحنا بنحدّث التنبيه. حاول مرة أخرى.");
    }
  };

  const favorites = useMemo(() => {
    if (!catalog) return [];
    const byId = new Map(catalog.map((product) => [product.id, product]));
    return (Array.isArray(ids) ? ids : [])
      .map((id) => byId.get(id))
      .filter((product): product is Product => Boolean(product));
  }, [catalog, ids]);

  return (
    <div>
      <div className="mx-auto min-h-screen max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        <div className="mb-5 flex flex-wrap items-end gap-x-4 gap-y-1">
          <h1 className="text-[24px] font-extrabold lg:text-[32px]">
            المفضلة
            <span className="mt-1.5 block h-1 w-12 lg:mt-2 lg:h-1.5 lg:w-16 bg-brand" />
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
          <div className="flex flex-col items-center gap-3 rounded-[1.5rem] border border-[#BFE3D2] bg-white px-5 py-10 sm:gap-4 sm:rounded-[2rem] sm:px-6 sm:py-16 text-center shadow-[0_18px_45px_rgba(39,65,86,0.08)]">
            <Heart className="h-11 w-11 sm:h-14 sm:w-14" />
            <h2 className="text-xl font-extrabold sm:text-2xl">
              معرفناش نحمّل المفضلة دلوقتي
            </h2>
            <p className="max-w-md text-sm font-semibold leading-relaxed text-neutral-600 sm:text-base">
              حصلت مشكلة في الاتصال. حدّث الصفحة وحاول مرة أخرى — القطع
              اللي حفظتها لسه محفوظة.
            </p>
            <Button
              onClick={() => window.location.reload()}
              className="h-12 rounded-full bg-[#2FA37C] px-8 font-extrabold text-white hover:bg-[#1F7A5C]"
            >
              حدّث الصفحة
            </Button>
          </div>
        ) : favorites.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-[1.5rem] border border-[#BFE3D2] bg-white px-5 py-10 sm:gap-4 sm:rounded-[2rem] sm:px-6 sm:py-16 text-center shadow-[0_18px_45px_rgba(39,65,86,0.08)]">
            <Heart className="h-11 w-11 sm:h-14 sm:w-14" />
            <h2 className="text-xl font-extrabold sm:text-2xl">لسه محفظتش أي قطعة</h2>
            <p className="max-w-md text-sm font-semibold leading-relaxed text-neutral-600 sm:text-base">
              دوس على القلب في أي قطعة تعجبك وهتلاقيها مستنياك هنا لما
              تبقى جاهز تشتري.
            </p>
            <Button
              asChild
              className="h-12 rounded-full bg-[#2FA37C] px-8 font-extrabold text-white hover:bg-[#1F7A5C]"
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
                    <span className="absolute start-2 top-2 z-10 -rotate-3 rounded-full bg-[#2FA37C] px-2.5 py-1 text-xs font-black text-white shadow-sm">
                      نزل سعره 🎉
                    </span>
                  )}
                  <SectionBoundary scope="favorite-card"><ProductCard data={product} /></SectionBoundary>
                  {optInLoaded ? (
                    <label className="mt-2 flex cursor-pointer items-start gap-2 text-sm font-bold text-neutral-700">
                      <input
                        type="checkbox"
                        checked={alertOptIns[product.id] === true}
                        onChange={(e) =>
                          toggleAlertOptIn(product.id, e.target.checked)
                        }
                        className="mt-0.5 h-5 w-5 shrink-0 accent-[#2FA37C]"
                      />
                      <span>علّمني واتساب لو سعرها نزل</span>
                    </label>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </div>
      <SectionBoundary scope="footer"><Footer /></SectionBoundary>
    </div>
  );
};

export default FavoritesPage;
