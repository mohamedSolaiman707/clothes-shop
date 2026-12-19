"use client";

import { useEffect, useMemo, useState } from "react";
import { Sparkles, X } from "lucide-react";

import ProductCard from "@/components/ui/product-card";
import Reveal from "@/components/reveal";
import useTasteProfile from "@/hooks/use-taste-profile";
import useFitProfile from "@/hooks/use-fit-profile";
import { hasEnoughTasteSignal, rankForTaste } from "@/lib/taste-profile";
import type { Product } from "@/types";
import { useThemeCopy } from "@/components/store-theme-context";

// Smart package 2: «على ذوقك» — homepage section that learns from
// what the shopper actually viewed/saved/bought ON THIS DEVICE.
// Cold start (no real signal) renders nothing and the homepage is
// unchanged. Honest label + one-tap clear; no account, no server
// tracking, no fake personalization.
const ForYouSection = ({
  products,
  excludeProductIds = [],
}: {
  products: Product[];
  /** Products already shown in the rail below («وصل حديثًا») — the
   *  taste rail never repeats them. */
  excludeProductIds?: string[];
}) => {
  const copy = useThemeCopy();
  const profile = useTasteProfile((state) => state.profile);
  const clearTaste = useTasteProfile((state) => state.clear);
  const fitProfile = useFitProfile((state) => state.profile);
  const [mounted, setMounted] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => setMounted(true), []);

  const picks = useMemo(() => {
    if (!mounted || dismissed || !hasEnoughTasteSignal(profile)) return [];
    const excluded = new Set(excludeProductIds);
    return rankForTaste(products, profile, {
      fitSize: fitProfile?.usualSize ?? null,
      limit: 12,
    })
      .filter((product) => !excluded.has(product.id))
      .slice(0, 8);
  }, [mounted, dismissed, products, profile, fitProfile, excludeProductIds]);

  if (picks.length < 2) return null;

  return (
    <section className="mx-auto max-w-7xl px-4 py-6 lg:py-14">
      <Reveal>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-[20px] font-extrabold lg:text-3xl">
              <Sparkles className="h-5 w-5 lg:h-7 lg:w-7 text-brand" aria-hidden />
              {copy.forYouTitle}
            </h2>
            <span className="mt-1.5 block h-1.5 w-12 bg-brand lg:mt-2 lg:w-16" />
            <p className="mt-2 text-sm font-bold text-neutral-500">
              {copy.isKids
                ? "بناءً على اللي شفتيه وحفظتيه لطفلك على الجهاز ده — من غير حساب، ومفيش حاجة بتتبعت بره."
                : "بناءً على اللي شفته وحفظته على الجهاز ده — من غير حساب، ومفيش حاجة بتتبعت بره."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              clearTaste();
              setDismissed(true);
            }}
            className="flex min-h-11 items-center gap-1 border-2 border-ink bg-white px-3 py-1.5 text-sm font-extrabold shadow-hard transition hover:bg-paper"
          >
            <X className="h-4 w-4" aria-hidden />
            {copy.isKids ? "مش مهتمة — امسحي ذوقي" : "مش مهتم — امسح ذوقي"}
          </button>
        </div>
      </Reveal>
      <div className="mt-4 grid grid-cols-2 items-start gap-2.5 sm:gap-6 md:grid-cols-3 lg:mt-8 xl:grid-cols-4">
        {picks.map((product, i) => (
          <Reveal key={product.id} delay={(i % 4) * 80} className="min-w-0">
            <ProductCard data={product} />
          </Reveal>
        ))}
      </div>
    </section>
  );
};

export default ForYouSection;
