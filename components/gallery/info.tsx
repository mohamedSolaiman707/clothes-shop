"use client";
import {
  ShoppingCart,
  Minus,
  Plus,
  Truck,
  Banknote,
  RefreshCcw,
} from "lucide-react";
import Link from "next/link";

import { Product } from "@/types";
import { Button } from "../ui/button";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "../ui/accordion";
import useCart from "@/hooks/use-cart";
import FavoriteButton from "@/components/favorite-button";
import { useEffect, useRef, useState } from "react";
import {
  DEFAULT_COLOR,
  colorOptionsFor,
  effectivePrice,
  findVariant,
} from "@/lib/variants";
import { formatPrice } from "@/lib/format";
import { colorHex } from "@/lib/color-map";

interface InfoProps {
  data: Product;
  // SEO + speed phase: these were always size rows ({ id, name } /
  // product-size links), never Category records — typed honestly now
  // that the product page passes server data with real types.
  categories: { id: string; name: string }[];
  availableSizes: { sizeId: string; name?: string | null }[];
  /** Per-color images: the selected color is lifted to the page wrapper
   *  so the gallery can follow it. Optional — Info manages its own state
   *  when these are not provided. */
  selectedColor?: string;
  onColorChange?: (color: string) => void;
}

/** Design phase: trust badges row (shipping / COD / size exchange). */
const TrustRow = () => (
  <div className="mt-6 grid grid-cols-3 gap-2 lg:mt-8 lg:gap-3">
    {[
      { icon: Truck, label: "شحن سريع لكل المحافظات" },
      { icon: Banknote, label: "دفع عند الاستلام" },
      { icon: RefreshCcw, label: "استبدال مقاس خلال 14 يوم" },
    ].map(({ icon: Icon, label }) => (
      <div
        key={label}
        className="flex flex-col items-center gap-2 border-2 border-ink bg-white px-2 py-2.5 text-center lg:py-3"
      >
        <Icon size={22} strokeWidth={2.4} />
        <span className="text-xs font-bold leading-snug">{label}</span>
      </div>
    ))}
  </div>
);

/** Design phase: description / shipping accordions with bold headers. */
const ProductAccordion = ({ description }: { description?: string }) => (
  <Accordion type="single" collapsible className="mt-6 w-full lg:mt-8">
    <AccordionItem value="desc" className="border-2 border-ink px-4 mb-3 bg-white">
      <AccordionTrigger className="font-black text-sm hover:no-underline lg:text-base">
        الوصف والخامة
      </AccordionTrigger>
      <AccordionContent className="text-sm leading-relaxed text-neutral-700">
        <p>{description}</p>
        <p className="mt-2">
          خامة مريحة بجودة عالية مناسبة للبس اليومي — يُغسل بماء بارد ويُفضّل
          التجفيف في الظل للحفاظ على اللون.
        </p>
      </AccordionContent>
    </AccordionItem>
    <AccordionItem value="shipping" className="border-2 border-ink px-4 bg-white">
      <AccordionTrigger className="font-black text-sm hover:no-underline lg:text-base">
        الشحن والاسترجاع
      </AccordionTrigger>
      <AccordionContent className="text-sm leading-relaxed text-neutral-700">
        <p>
          الشحن متاح لكل المحافظات وتُحسب رسومه حسب المحافظة عند إتمام الطلب.
          يمكنك استبدال المقاس خلال 14 يوم من الاستلام بشرط بقاء المنتج بحالته
          الأصلية.
        </p>
        <p className="mt-2 flex gap-4 font-bold text-ink">
          <Link href="/shipping" className="underline decoration-brand decoration-2 underline-offset-4">
            سياسة الشحن
          </Link>
          <Link href="/returns" className="underline decoration-brand decoration-2 underline-offset-4">
            الاسترجاع والاستبدال
          </Link>
        </p>
      </AccordionContent>
    </AccordionItem>
  </Accordion>
);

/** Correct Arabic plural for a remaining-stock count:
 *  1 قطعة واحدة، 2 قطعتين، 3–10 قطع، 11+ قطعة. */
const stockPhrase = (count: number): string =>
  count === 1
    ? "قطعة واحدة"
    : count === 2
    ? "قطعتين"
    : count <= 10
    ? `${count} قطع`
    : `${count} قطعة`;

/** Design phase: sticky add-to-cart bar, mobile only. Hidden while the
 *  main in-flow CTA is on screen so the button never appears twice;
 *  slides in once the shopper scrolls past it. */
const StickyBar = ({
  price,
  disabled,
  onClick,
  visible = true,
}: {
  price: number;
  disabled: boolean;
  onClick: () => void;
  visible?: boolean;
}) => (
  <div
    aria-hidden={!visible}
    className={`fixed bottom-0 inset-x-0 z-40 lg:hidden bg-paper border-t-2 border-ink px-4 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] flex items-center gap-2.5 transition-[transform,visibility] duration-300 ${
      visible
        ? "visible translate-y-0"
        : "invisible translate-y-full pointer-events-none"
    }`}
  >
    <div className="font-black text-base whitespace-nowrap">
      {formatPrice(price)}
    </div>
    <Button
      disabled={disabled}
      onClick={onClick}
      className="flex-1 h-12 bg-ink text-paper font-black text-sm border-2 border-ink rounded-none hover:bg-brand hover:text-white disabled:opacity-50"
    >
      أضف إلى السلة
      <ShoppingCart size={20} className="ms-2" />
    </Button>
  </div>
);

/** Design phase: quantity stepper bounded by a max (variant stock). */
const QuantitySelector = ({
  value,
  max,
  onChange,
}: {
  value: number;
  max: number;
  onChange: (next: number) => void;
}) => (
  <div>
    <span className="block text-base font-black py-1.5 lg:text-lg lg:py-2">الكمية</span>
    <div className="flex w-[140px] items-center justify-between border-2 border-ink bg-white">
      <button
        type="button"
        aria-label="إنقاص الكمية"
        className="w-11 h-11 shrink-0 flex items-center justify-center font-black disabled:opacity-30"
        disabled={value <= 1}
        onClick={() => onChange(value - 1)}
      >
        <Minus size={18} />
      </button>
      <span className="flex-1 text-center font-black">{value}</span>
      <button
        type="button"
        aria-label="زيادة الكمية"
        className="w-11 h-11 shrink-0 flex items-center justify-center font-black disabled:opacity-30"
        disabled={value >= max}
        onClick={() => onChange(value + 1)}
      >
        <Plus size={18} />
      </button>
    </div>
  </div>
);

const Info: React.FC<InfoProps> = ({
  data,
  categories,
  availableSizes,
  selectedColor: controlledColor,
  onColorChange: onColorChangeProp,
}) => {
  const cart = useCart();

  // ---------- Phase 1: variant-aware state ----------
  const variants = data.variants ?? [];
  const hasVariants = variants.length > 0;

  const colorOptions: string[] = colorOptionsFor(data);
  // A product whose only "color" is the implicit default behaves as a
  // size-only product: no color picker is shown.
  const showColorPicker = !(
    colorOptions.length === 1 && colorOptions[0] === DEFAULT_COLOR
  );

  const [internalColor, setInternalColor] = useState<string>(
    () => colorOptions[0] ?? DEFAULT_COLOR
  );
  const selectedColor = controlledColor ?? internalColor;
  const [selectedSizeId, setSelectedSizeId] = useState<string>("");
  // Design phase: chosen quantity (bounded by stock where applicable).
  const [quantity, setQuantity] = useState(1);

  // Sticky bar vs main CTA: hide the bar while the in-flow button is in
  // the viewport (no duplicate «أضف إلى السلة»). Defaults to bar-visible;
  // the observer corrects it on mount. No JS/observer = current behavior.
  const ctaRef = useRef<HTMLDivElement>(null);
  const [ctaInView, setCtaInView] = useState(false);
  useEffect(() => {
    const el = ctaRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => setCtaInView(entry.isIntersecting),
      { threshold: 0 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const variantsForColor = variants.filter((v) => v.color === selectedColor);
  const selectedVariant = findVariant(variants, selectedColor, selectedSizeId);

  const sizeNameFor = (sizeId: string, fallback?: string) =>
    fallback ??
    (categories as any[])?.find((c: any) => c.id === sizeId)?.name ??
    "";

  const onColorChange = (nextColor: string) => {
    setInternalColor(nextColor);
    onColorChangeProp?.(nextColor);
    setQuantity(1);
    // Keep the chosen size only if the new color offers it too.
    if (selectedSizeId && !findVariant(variants, nextColor, selectedSizeId)) {
      setSelectedSizeId("");
    }
  };

  const variantMaxQty = selectedVariant ? selectedVariant.stock : 1;
  const variantQty = Math.min(quantity, Math.max(1, variantMaxQty));

  const onAddVariantToCart = () => {
    if (!selectedVariant || selectedVariant.stock <= 0) return;
    const unitPrice = effectivePrice(data, selectedVariant);
    cart.addItem(
      {
        ...data,
        price: String(unitPrice),
        finalPrice: undefined,
        size: sizeNameFor(selectedVariant.sizeId, selectedVariant.size?.name),
        color: selectedVariant.color,
        variantId: selectedVariant.id,
        stock: selectedVariant.stock,
      },
      variantQty
    );
  };

  // ---------- Legacy (pre-Phase 1) products: sizes only, no variants ----------
  const [size, setSize] = useState("");
  const LEGACY_MAX_QTY = 10;
  const legacyQty = Math.min(quantity, LEGACY_MAX_QTY);

  const isSizeAvailable = (sizeId: string) => {
    return availableSizes.some((size: any) => size.sizeId === sizeId);
  };

  const onAddToCart = () => {
    const productWithSize = {
      ...data,
      size: size,
    };
    cart.addItem(productWithSize, legacyQty);
  };

  const legacyUnitPrice =
    data.finalPrice && data.finalPrice > 0
      ? Number(data.finalPrice)
      : Number(data.price);

  const priceBlock = (
    <div className="mt-2 lg:mt-3">
      {data.finalPrice && data.finalPrice > 0 ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <p className="text-2xl font-black text-brand leading-none lg:text-3xl">
            {formatPrice(data.finalPrice)}
          </p>
          <span className="text-base text-neutral-400 line-through font-bold lg:text-lg">
            {formatPrice(data?.price)}
          </span>
          <span className="bg-brand text-white text-xs font-black px-2 py-0.5 lg:text-sm border-2 border-ink -rotate-3">
            {`خصم ${data?.discount}%`}
          </span>
        </div>
      ) : (
        <p className="text-2xl font-black lg:text-3xl">{formatPrice(data?.price)}</p>
      )}
    </div>
  );

  const sizeSquareClass = (state: "selected" | "idle" | "disabled") =>
    `flex min-w-[48px] h-11 items-center lg:min-w-[52px] lg:h-12 justify-center border-2 border-ink px-3 text-sm font-extrabold transition ${
      state === "selected"
        ? "bg-ink text-paper shadow-hard"
        : state === "disabled"
        ? "bg-neutral-100 text-neutral-400 line-through cursor-not-allowed"
        : "bg-white hover:bg-paper"
    }`;

  if (!hasVariants) {
    // Legacy rendering (pre-Phase 1 products), restyled in the new language.
    return (
      <div>
        <h1 className="text-2xl sm:text-4xl font-black leading-tight">
          {data.title}
        </h1>
        {priceBlock}
        <div className="mt-3 lg:mt-4">
          <span className="block text-base font-black py-1.5 lg:text-lg lg:py-2">المقاس</span>
          <div className="flex flex-wrap gap-2">
            {categories?.map((category: any) => {
              const isSizeAvailableInCategory = isSizeAvailable(category.id);
              return (
                <button
                  type="button"
                  className={sizeSquareClass(
                    !isSizeAvailableInCategory
                      ? "disabled"
                      : size === category.name
                      ? "selected"
                      : "idle"
                  )}
                  key={category.id}
                  disabled={!isSizeAvailableInCategory}
                  onClick={() => setSize(category.name)}
                >
                  {category.name}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-3 lg:mt-4">
          <QuantitySelector
            value={legacyQty}
            max={LEGACY_MAX_QTY}
            onChange={setQuantity}
          />
        </div>

        <div ref={ctaRef} className="mt-6 lg:mt-8">
          <div className="flex flex-wrap items-center gap-3">
            <Button
              disabled={!size}
              onClick={onAddToCart}
              className="h-12 px-8 bg-ink text-paper font-black text-base border-2 border-ink rounded-none shadow-hard hover:bg-brand hover:text-white disabled:opacity-50"
            >
              أضف إلى السلة
              <ShoppingCart size={20} className="ms-2" />
            </Button>
            {/* Wishlist phase: save for later, beside the CTA. */}
            <FavoriteButton productId={data.id} variant="page" />
          </div>
          {/* Quick-fixes phase: explain the disabled button. */}
          {!size && (
            <p className="mt-2 text-sm font-bold text-brand">اختر المقاس أولًا</p>
          )}
        </div>

        <ProductAccordion description={data?.description} />
        <TrustRow />
        <StickyBar
          price={legacyUnitPrice}
          disabled={!size}
          onClick={onAddToCart}
          visible={!ctaInView}
        />
      </div>
    );
  }

  // ---------- Phase 1 rendering: color x size with stock ----------
  const variantPrice =
    selectedVariant?.price != null ? Number(selectedVariant.price) : null;

  const stickyPrice = selectedVariant
    ? effectivePrice(data, selectedVariant)
    : legacyUnitPrice;

  return (
    <div>
      <h1 className="text-2xl sm:text-4xl font-black leading-tight">
        {data.title}
      </h1>
      {variantPrice !== null ? (
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 lg:mt-3">
          <p className="text-2xl font-black leading-none lg:text-3xl">
            {formatPrice(variantPrice)}
          </p>
          {variantPrice !== Number(data.price) && (
            <span className="text-base text-neutral-400 line-through font-bold lg:text-lg">
              {formatPrice(data.price)}
            </span>
          )}
        </div>
      ) : (
        priceBlock
      )}

      {showColorPicker && (
        <div className="mt-3 lg:mt-4">
          <span className="block text-base font-black py-1.5 lg:text-lg lg:py-2">
            اللون
            <span className="text-sm font-bold text-neutral-500 lg:text-base">
              {" "}
              — {selectedColor}
            </span>
          </span>
          <div className="flex flex-wrap gap-2.5 lg:gap-3">
            {colorOptions.map((colorName) => (
              <button
                type="button"
                key={colorName}
                title={colorName}
                aria-label={colorName}
                onClick={() => onColorChange(colorName)}
                className={`h-10 w-10 rounded-full border-2 border-ink transition ${
                  selectedColor === colorName
                    ? "ring-2 ring-brand ring-offset-2 ring-offset-paper scale-110"
                    : "hover:scale-110"
                }`}
                style={{ backgroundColor: colorHex(colorName) }}
              />
            ))}
          </div>
        </div>
      )}

      <div className="mt-3 lg:mt-4">
        <span className="block text-base font-black py-1.5 lg:text-lg lg:py-2">المقاس</span>
        <div className="flex flex-wrap gap-2">
          {variantsForColor.map((variant) => {
            const outOfStock = variant.stock <= 0;
            const label = sizeNameFor(variant.sizeId, variant.size?.name);
            return (
              <button
                type="button"
                key={variant.sizeId}
                disabled={outOfStock}
                onClick={() => {
                  setSelectedSizeId(variant.sizeId);
                  setQuantity(1);
                }}
                className={sizeSquareClass(
                  outOfStock
                    ? "disabled"
                    : selectedSizeId === variant.sizeId
                    ? "selected"
                    : "idle"
                )}
              >
                {label}
              </button>
            );
          })}
        </div>
        {selectedVariant &&
          (selectedVariant.stock > 2 ? (
            <p className="mt-2 text-sm font-bold text-green-700 lg:mt-3">
              {`متوفر — باقي ${stockPhrase(selectedVariant.stock)}`}
            </p>
          ) : selectedVariant.stock > 0 ? (
            <p className="mt-2 text-sm font-black text-brand lg:mt-3 lg:text-base">
              {`بسرعة! باقي ${stockPhrase(selectedVariant.stock)} بس`}
            </p>
          ) : (
            <p className="mt-2 text-sm font-bold text-red-600 lg:mt-3">نفدت الكمية</p>
          ))}
      </div>

      {selectedVariant && selectedVariant.stock > 0 && (
        <div className="mt-3 lg:mt-4">
          <QuantitySelector
            value={variantQty}
            max={variantMaxQty}
            onChange={setQuantity}
          />
        </div>
      )}

      <div ref={ctaRef} className="mt-6 lg:mt-8">
        <div className="flex flex-wrap items-center gap-3">
          <Button
            disabled={!selectedVariant || selectedVariant.stock <= 0}
            onClick={onAddVariantToCart}
            className="h-12 px-8 bg-ink text-paper font-black text-base border-2 border-ink rounded-none shadow-hard hover:bg-brand hover:text-white disabled:opacity-50"
          >
            أضف إلى السلة
            <ShoppingCart size={20} className="ms-2" />
          </Button>
          {/* Wishlist phase: save for later, beside the CTA. */}
          <FavoriteButton productId={data.id} variant="page" />
        </div>
        {/* Quick-fixes phase: explain the disabled button. */}
        {!selectedVariant && (
          <p className="mt-2 text-sm font-bold text-brand">اختر المقاس أولًا</p>
        )}
      </div>

      <ProductAccordion description={data?.description} />
      <TrustRow />
      <StickyBar
        price={stickyPrice}
        disabled={!selectedVariant || selectedVariant.stock <= 0}
        onClick={onAddVariantToCart}
        visible={!ctaInView}
      />
    </div>
  );
};

export default Info;
