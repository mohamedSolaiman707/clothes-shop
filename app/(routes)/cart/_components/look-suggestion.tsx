"use client";

// Complete-look phase: ONE complementary suggestion in the cart —
// the moment of commitment, when resistance is lowest. Honest
// rules: never suggest what's already in the cart, the free-shipping
// line shows only when adding the piece mathematically crosses the
// configured threshold, scarcity only from real stock, and the
// shopper can dismiss it for the session (no nagging).

import { useEffect, useMemo, useRef, useState } from "react";
import { http as axios } from "@/lib/http";
import { Plus, X } from "lucide-react";

import LookItemPicker, {
  defaultLookSelection,
  lookCartItem,
  recommendedSizeFor,
  type LookSelection,
} from "@/components/look/look-item-picker";
import useCart from "@/hooks/use-cart";
import useFitProfile from "@/hooks/use-fit-profile";
import {
  cartSuggestionDismissKey,
  crossesFreeShipping,
} from "@/lib/complete-look";
import type { Product } from "@/types";
import { useThemeCopy } from "@/components/store-theme-context";

type SuggestionResponse = {
  suggestion: {
    product: Product;
    freeShippingThreshold: number;
  } | null;
};

const LookSuggestion = () => {
  const copy = useThemeCopy();
  const items = useCart((state) => state.items);
  const addItem = useCart((state) => state.addItem);
  const profile = useFitProfile((state) => state.profile);

  const [suggestion, setSuggestion] = useState<
    SuggestionResponse["suggestion"]
  >(null);
  const [selection, setSelection] = useState<LookSelection | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const fetchedFor = useRef<string>("");

  const cartIds = useMemo(
    () => Array.from(new Set((Array.isArray(items) ? items : []).filter(Boolean).map((item) => item.id).filter(Boolean))),
    [items]
  );
  const cartKey = cartIds.join(",");
  const subtotal = (Array.isArray(items) ? items : []).filter(Boolean).reduce(
    (total, item) => total + Number(item.totalPrice ?? 0),
    0
  );

  useEffect(() => {
    if (cartIds.length === 0 || fetchedFor.current === cartKey) return;
    fetchedFor.current = cartKey;
    let cancelled = false;
    axios
      .post<SuggestionResponse>("/api/look-suggestion", {
        productIds: cartIds,
      })
      .then(({ data }) => {
        if (cancelled) return;
        setSuggestion(data?.suggestion ?? null);
        setDismissed(false);
      })
      .catch(() => {
        if (!cancelled) setSuggestion(null);
      });
    return () => {
      cancelled = true;
    };
    // cartKey captures the id set; cartIds identity changes per render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cartKey]);

  const product = suggestion?.product ?? null;
  const alreadyInCart = product ? cartIds.includes(product.id) : false;

  useEffect(() => {
    if (!product) {
      setSelection(null);
      return;
    }
    try {
      if (
        sessionStorage.getItem(cartSuggestionDismissKey(product.id)) === "1"
      ) {
        setDismissed(true);
      }
    } catch {
      // Session storage unavailable — suggestion simply stays visible.
    }
    setSelection(
      defaultLookSelection(
        product,
        recommendedSizeFor(product, profile, product.fitCalibration ?? null)
      )
    );
    // Re-default only when the suggested product itself changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product?.id]);

  if (!product || alreadyInCart || dismissed || !selection) return null;

  const crosses = crossesFreeShipping(
    subtotal,
    selection.price,
    suggestion?.freeShippingThreshold ?? 0
  );

  const dismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem(cartSuggestionDismissKey(product.id), "1");
    } catch {
      // Ignore — dismissal still applies to this render.
    }
  };

  return (
    <section
      aria-label={copy.completeLook}
      className="mt-5 rounded-3xl bg-[#FFF7E8] p-4 ring-1 ring-[#F3DFB8]"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold">{copy.completeLook}</h2>
          <p className="mt-0.5 text-sm font-bold text-neutral-500">
            قطعة تكمل اللي في سلتك
            {crosses ? (
              <span className="font-extrabold text-green-700">
                {" "}
                — ضيفها ويبقى الشحن مجاني
              </span>
            ) : null}
          </p>
        </div>
        <button
          type="button"
          onClick={dismiss}
          aria-label="إخفاء الاقتراح"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white ring-1 ring-[#E8D9B8] transition"
        >
          <X size={17} aria-hidden />
        </button>
      </div>

      <div className="mt-3">
        <LookItemPicker
          product={product}
          selection={selection}
          recommendedSize={recommendedSizeFor(
            product,
            profile,
            product.fitCalibration ?? null
          )}
          onChange={setSelection}
        />
      </div>

      <button
        type="button"
        onClick={() => addItem(lookCartItem(product, selection), 1)}
        className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-full bg-white text-sm font-extrabold text-[#1F7A5C] ring-1 ring-[#2FA37C] transition hover:bg-[#E3F2E9]"
      >
        <Plus size={19} aria-hidden />
        ضيفها للسلة
      </button>
    </section>
  );
};

export default LookSuggestion;
