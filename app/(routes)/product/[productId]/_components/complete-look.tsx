"use client";

// Creative product-display phase (Part 2): «كمّل اللوك» section.
// Owner-picked products are presented as a curated look; the
// same-category fallback is labeled honestly «منتجات مشابهة» — never
// dressed up as a curated look. Cards reuse ProductCard; the action
// under each card adds directly ONLY when no variant choice exists
// (quickAddDecision), otherwise it links to that product page with
// «اختر المقاس» so a wrong size/color is never added silently.

import Link from "next/link";
import { ShoppingCart } from "lucide-react";

import ProductCard from "@/components/ui/product-card";
import useCart from "@/hooks/use-cart";
import { effectivePrice } from "@/lib/variants";
import { quickAddDecision } from "@/lib/storefront-display";
import type { CompleteLook as CompleteLookData, Product } from "@/types";

const CompleteLookCard = ({ product }: { product: Product }) => {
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
    "mt-auto flex h-11 w-full items-center justify-center gap-2 border-2 border-ink text-sm font-black transition";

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

const CompleteLook = ({ completeLook }: { completeLook?: CompleteLookData }) => {
  const products = completeLook?.products ?? [];
  if (products.length === 0) return null;
  const isFallback = completeLook?.isFallback ?? false;

  return (
    <section
      aria-label={isFallback ? "منتجات مشابهة" : "كمّل اللوك"}
      className="mt-12 space-y-4 lg:mt-16 lg:space-y-6"
    >
      <div>
        <h2 className="font-black text-2xl lg:text-3xl">
          {isFallback ? "منتجات مشابهة" : "كمّل اللوك"}
          <span className="mt-1.5 block h-1.5 w-12 bg-brand lg:mt-2 lg:w-16" />
        </h2>
        {!isFallback && (
          <p className="mt-2 text-sm font-bold text-neutral-500">
            قطع مختارة تكمل إطلالتك مع المنتج ده
          </p>
        )}
      </div>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-6">
        {products.map((product) => (
          <CompleteLookCard key={product.id} product={product} />
        ))}
      </div>
    </section>
  );
};

export default CompleteLook;
