"use client";

// Complete-look phase: «كمّل اللوك» psychological cross-sell module.
//
// The shopper sees the hero piece WITH 2–3 complementary pieces as one
// pictured outfit, each with its own size (fit-engine recommended
// when a profile is saved) and an include/exclude checkbox, a live
// combined total, and one «إضافة الكل للسلة» button — the Zara /
// Amazon pattern, honestly: suggestions are manual owner picks when
// set, otherwise conservative auto complements ranked by real sales
// (lib/complete-look), scarcity text only from real stock, no fake
// countdowns/was-prices/social proof. When nothing complements, the
// same-category fallback keeps its honest «منتجات مشابهة» label and
// the plain card grid.

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ShoppingCart } from "lucide-react";
import { toast } from "react-hot-toast";

import ProductCard from "@/components/ui/product-card";
import LookItemPicker, {
  defaultLookSelection,
  lookSelectionFor,
  lookCartItem,
  recommendedSizeFor,
  type LookSelection,
} from "@/components/look/look-item-picker";
import useCart from "@/hooks/use-cart";
import useFitProfile from "@/hooks/use-fit-profile";
import {
  heroAlreadyInCart,
  lookAgeGenderCompatible,
  initialLookIncluded,
  lookIncludedAfterHeroSizeChosen,
  lookTotal,
} from "@/lib/complete-look";
import { formatPrice } from "@/lib/format";
import { effectivePrice } from "@/lib/variants";
import { quickAddDecision } from "@/lib/storefront-display";
import type { CompleteLook as CompleteLookData, Product } from "@/types";
import { useThemeCopy } from "@/components/store-theme-context";

const SimilarCard = ({ product }: { product: Product }) => {
  const cart = useCart();
  const decision = quickAddDecision(product);

  const onQuickAdd = () => {
    if (decision.action !== "add") return;
    if (decision.variant) {
      cart.addItem(
        {
          ...product,
          price: effectivePrice(product, decision.variant),
          finalPrice: undefined,
          size: decision.sizeName,
          color: decision.variant.color,
          variantId: decision.variant.id,
          stock: decision.variant.stock,
        },
        1
      );
    } else {
      cart.addItem({ ...product, size: decision.sizeName }, 1);
    }
  };

  const actionClass =
    "mt-auto flex h-11 w-full items-center justify-center gap-2 border-2 border-ink text-sm font-extrabold transition";

  return (
    <div className="flex flex-col gap-2">
      <div className="w-full">
        <ProductCard data={product} />
      </div>
      {decision.action === "add" ? (
        <button
          type="button"
          onClick={onQuickAdd}
          aria-label={`أضف ${product.title} إلى السلة`}
          className={`${actionClass} bg-brand text-white shadow-hard hover:bg-ink hover:text-paper`}
        >
          أضف إلى السلة
          <ShoppingCart size={17} aria-hidden />
        </button>
      ) : decision.action === "choose" ? (
        <Link
          href={`/product/${product.id}`}
          prefetch
          aria-label={`اختر مقاس ${product.title}`}
          className={`${actionClass} bg-white text-ink hover:bg-brand hover:text-white`}
        >
          اختر المقاس
        </Link>
      ) : (
        <button
          type="button"
          disabled
          className={`${actionClass} cursor-not-allowed bg-neutral-200 text-neutral-500`}
        >
          نفدت الكمية
        </button>
      )}
    </div>
  );
};

type Props = {
  hero: Product;
  completeLook?: CompleteLookData;
  /** Shopper's color/size chosen above — hero stays in sync. */
  heroColor?: string;
  heroSizeName?: string;
  onHeroSelectionChange?: (color: string, sizeName: string) => void;
};

const CompleteLook = ({
  hero,
  completeLook,
  heroColor,
  heroSizeName,
  onHeroSelectionChange,
}: Props) => {
  const cart = useCart();
  const copy = useThemeCopy();
  const profile = useFitProfile((state) => state.profile);
  const source = completeLook?.source ?? (completeLook?.isFallback ? "similar" : "manual");
  const suggested = useMemo(
    () =>
      // Defense in depth: age/gender-incompatible pieces never show,
      // even if a stale manual pick slipped through.
      (completeLook?.products ?? [])
        .filter((product) => lookAgeGenderCompatible(hero, product))
        .slice(0, source === "manual" ? 4 : 3),
    [completeLook, source, hero]
  );
  const items = useMemo(() => [hero, ...suggested], [hero, suggested]);

  const [selections, setSelections] = useState<Record<string, LookSelection | null>>(
    () =>
      Object.fromEntries(
        items.map((p) => [p.id, defaultLookSelection(p)])
      )
  );
  // Least-confusing defaults (lib/complete-look): nothing checked
  // until the hero size is chosen; then hero + complements check
  // together once. Checkboxes stay disabled until then, with the
  // hint below explaining why — no pre-committed look total.
  const [heroSizeChosen, setHeroSizeChosen] = useState(
    Boolean(heroSizeName)
  );
  const autoCheckedRef = useRef(Boolean(heroSizeName));
  const [included, setIncluded] = useState<Record<string, boolean>>(() =>
    initialLookIncluded(
      items.map((p) => p.id),
      Boolean(heroSizeName)
    )
  );
  const touched = useRef<Set<string>>(new Set());

  const markHeroSizeChosen = () => {
    setHeroSizeChosen(true);
    setIncluded((prev) =>
      lookIncludedAfterHeroSizeChosen(
        items.map((p) => p.id),
        prev,
        true,
        autoCheckedRef.current
      )
    );
    autoCheckedRef.current = true;
  };

  // Once the saved fit profile is available (client-only store),
  // default each untouched item to its recommended size.
  useEffect(() => {
    if (!profile) return;
    setSelections((prev) => {
      const next = { ...prev };
      for (const product of items) {
        if (touched.current.has(product.id)) continue;
        const recommended = recommendedSizeFor(
          product,
          profile,
          hero.fitCalibration ?? null
        );
        const selection = defaultLookSelection(product, recommended);
        if (selection) next[product.id] = selection;
      }
      return next;
    });
    // items identity is stable per product page; profile arrival is
    // the trigger that matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile]);

  // Review-fixes: hero selection mirrors the choice above the module.
  useEffect(() => {
    if (!heroColor && !heroSizeName) return;
    const synced = heroSizeName
      ? lookSelectionFor(hero, heroColor ?? "", heroSizeName)
      : null;
    if (synced) {
      setSelections((prev) => ({ ...prev, [hero.id]: synced }));
      markHeroSizeChosen();
    } else if (heroColor) {
      setSelections((prev) => {
        const current = prev[hero.id];
        if (!current || current.color === heroColor) return prev;
        const next =
          lookSelectionFor(hero, heroColor, current.sizeName) ??
          defaultLookSelection(hero);
        return next ? { ...prev, [hero.id]: next } : prev;
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [heroColor, heroSizeName]);

  if (suggested.length === 0) return null;

  if (source === "similar") {
    return (
      <section aria-label="منتجات مشابهة" className="mt-12 space-y-4 lg:mt-16 lg:space-y-6">
        <h2 className="font-extrabold text-[22px] lg:text-3xl">
          منتجات مشابهة
          <span className="mt-1.5 block h-1.5 w-12 bg-brand lg:mt-2 lg:w-16" />
        </h2>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-6">
          {suggested.map((product) => (
            <SimilarCard key={product.id} product={product} />
          ))}
        </div>
      </section>
    );
  }

  // Total counts CHECKED pieces only.
  const total = lookTotal(
    items.map((p) => ({
      price: selections[p.id]?.price ?? 0,
      included: included[p.id] === true && Boolean(selections[p.id]),
    }))
  );
  const includedCount = items.filter(
    (p) => included[p.id] === true && selections[p.id]
  ).length;

  const addWholeLook = () => {
    let added = 0;
    let skippedHero = false;
    for (const product of items) {
      const selection = selections[product.id];
      if (included[product.id] !== true || !selection) continue;
      if (
        product.id === hero.id &&
        heroAlreadyInCart(cart.items, hero.id, selection)
      ) {
        skippedHero = true;
        continue;
      }
      cart.addItem(lookCartItem(product, selection), 1, {
        showToast: false,
      });
      added += 1;
    }
    if (added > 0) {
      toast.success(
        skippedHero
          ? "اتضاف باقي الطقم — القطعة الأساسية موجودة في سلتك أصلًا."
          : added === 1
            ? "تمت الإضافة إلى السلة."
            : "اتضاف اللوك كله إلى السلة."
      );
    } else if (skippedHero) {
      toast.success("القطعة الأساسية موجودة في سلتك أصلًا بنفس المقاس واللون.");
    }
  };

  // Kids theme: same curated-set engine, mother-first naming.
  // Newborn pieces form «حزمة المولود»; older kids «كمّل الطقم».
  const lookLabel =
    hero.ageMaxMonths != null && hero.ageMaxMonths <= 6
      ? "حزمة المولود"
      : copy.isKids ||
          hero.ageMinMonths != null ||
          hero.ageMaxMonths != null
        ? copy.completeLook === "كمّل اللوك"
          ? "كمّل الطقم"
          : copy.completeLook
        : "كمّل اللوك";
  return (
    <section aria-label={lookLabel} className="mt-12 space-y-4 lg:mt-16 lg:space-y-6">
      <div>
        <h2 className="font-extrabold text-[22px] lg:text-3xl">
          {lookLabel}
          <span className="mt-1.5 block h-1.5 w-12 bg-brand lg:mt-2 lg:w-16" />
        </h2>
        <p className="mt-2 text-sm font-bold text-neutral-600">
          {heroSizeChosen
            ? "اختاري القطع اللي عايزاها في الطقم — القطع المعلّم عليها بس هي اللي هتتضاف للسلة"
            : "اختاري مقاس القطعة الأساسية الأول، وبعدها اختاري القطع اللي عايزاها في الطقم"}
        </p>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        {items.map((product, index) => (
          <LookItemPicker
            key={product.id}
            product={product}
            badge={index === 0 ? "القطعة الأساسية" : undefined}
            selection={selections[product.id] ?? null}
            recommendedSize={recommendedSizeFor(
              product,
              profile,
              hero.fitCalibration ?? null
            )}
            included={included[product.id] === true}
            includedDisabled={!heroSizeChosen}
            onToggleIncluded={(value) =>
              setIncluded((prev) => ({ ...prev, [product.id]: value }))
            }
            onChange={(selection) => {
              touched.current.add(product.id);
              setSelections((prev) => ({ ...prev, [product.id]: selection }));
              if (product.id === hero.id) {
                // Picking the hero size inside the module counts too.
                markHeroSizeChosen();
                onHeroSelectionChange?.(selection.color, selection.sizeName);
              }
            }}
          />
        ))}
      </div>

      <div className="flex flex-col gap-3 border-2 border-ink bg-paper p-4 shadow-hard sm:flex-row sm:items-center sm:justify-between">
        <p className="text-base font-extrabold">
          إجمالي القطع المعلّم عليها قبل الشحن{" "}
          <bdi>
            ({includedCount} {includedCount === 1 ? "قطعة" : "قطع"})
          </bdi>
          :{" "}
          <span className="text-xl text-brand-dark">{formatPrice(total)}</span>
        </p>
        <button
          type="button"
          onClick={addWholeLook}
          disabled={includedCount === 0}
          className="flex h-12 items-center justify-center gap-2 border-2 border-ink bg-brand px-6 text-base font-extrabold text-white shadow-hard transition hover:bg-ink hover:text-paper disabled:cursor-not-allowed disabled:opacity-50"
        >
          إضافة الكل للسلة
          <ShoppingCart size={19} aria-hidden />
        </button>
      </div>
    </section>
  );
};

export default CompleteLook;
