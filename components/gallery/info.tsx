"use client";
import {
  ShoppingCart,
  Minus,
  Plus,
  Truck,
  Banknote,
  RefreshCcw,
  PersonStanding,
  Ruler,
  Check,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";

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
  priceDisplay,
} from "@/lib/variants";
import { compareSizeNames } from "@/lib/sizes";
import { isKidsProduct } from "@/lib/fit-engine";
import { ageRangeLabel, genderLabel } from "@/lib/kids-theme";
import { useThemeCopy } from "@/components/store-theme-context";
import { formatPrice } from "@/lib/format";
import { formatDeliveryEstimate } from "@/lib/shipping";
import { colorHex } from "@/lib/color-map";
import { stockLevel } from "@/lib/storefront-display";
import SizeGuideModal from "./size-guide-modal";
import FitFinderCard from "@/components/fit/fit-finder-card";
import RestockAlert from "@/components/recovery/restock-alert";
import { cleanGarmentMeasurements } from "@/lib/fit-engine";
import type { FitCounts } from "@/lib/reviews";
import { exchangeDaysLabel } from "@/lib/hardening";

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
  /** Review-fixes: size lifted to the page so complete-the-look hero
   *  syncs with the shopper's choice above. */
  selectedSizeName?: string;
  onSizeNameChange?: (sizeName: string) => void;
  /** Creative-display phase: admin-configured free-shipping threshold
   *  (0/absent = no free shipping — the delivery line omits it). */
  freeShippingThreshold?: number;
  /** Shipping-upgrade phase: admin-entered zone delivery estimates
   *  (empty/absent = line hidden, never invented). */
  shippingEstimates?: { zoneName: string; estimate: string }[];
  /** Fit Engine: real approved-review fit counts (null = hidden). */
  fitCounts?: FitCounts | null;
  /** Hardening: exchange window from the admin setting (server prop). */
  exchangeDays?: number;
  /** Hardening: honest shipping coverage label from priced rates. */
  shippingCoverageLabel?: string;
  /** Bosta customer phase: trust line only when admin-enabled. */
  bostaEnabled?: boolean;
}

/** Design phase: trust badges row (shipping / COD / size exchange). */
const TrustRow = ({
  exchangeDays = 14,
  shippingCoverageLabel = "شحن داخل مصر",
}: {
  exchangeDays?: number;
  shippingCoverageLabel?: string;
}) => (
  <div className="mt-4 grid grid-cols-3 gap-2 lg:mt-8 lg:gap-3">
    {[
      { icon: Truck, label: shippingCoverageLabel },
      { icon: Banknote, label: "دفع عند الاستلام" },
      {
        icon: RefreshCcw,
        label: `استبدال مقاس خلال ${exchangeDaysLabel(exchangeDays)}`,
      },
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
const ProductAccordion = ({
  description,
  exchangeDays = 14,
  shippingCoverageLabel = "شحن داخل مصر",
}: {
  description?: string;
  exchangeDays?: number;
  shippingCoverageLabel?: string;
}) => (
  <Accordion type="single" collapsible className="mt-4 w-full lg:mt-8">
    <AccordionItem value="desc" className="border-2 border-ink px-3 mb-2 lg:px-4 lg:mb-3 bg-white">
      <AccordionTrigger className="font-bold text-sm hover:no-underline lg:text-[15px]">
        الوصف والخامة
      </AccordionTrigger>
      <AccordionContent className="text-sm leading-relaxed text-neutral-700">
        <p>{description}</p>
        <p className="mt-2">
          مناسبة للبس اليومي — يُغسل بماء بارد ويُفضّل
          التجفيف في الظل للحفاظ على اللون.
        </p>
      </AccordionContent>
    </AccordionItem>
    <AccordionItem value="shipping" className="border-2 border-ink px-3 bg-white lg:px-4">
      <AccordionTrigger className="font-bold text-sm hover:no-underline lg:text-[15px]">
        الشحن والاسترجاع
      </AccordionTrigger>
      <AccordionContent className="text-sm leading-relaxed text-neutral-700">
        <p>
          {shippingCoverageLabel}، وتُحسب رسوم الشحن حسب المحافظة عند إتمام
          الطلب. يمكنك استبدال المقاس خلال {exchangeDaysLabel(exchangeDays)}{" "}
          من الاستلام بشرط بقاء المنتج بحالته الأصلية.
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
  onBuyNow,
  visible = true,
  label = "أضف إلى السلة",
}: {
  price: number;
  disabled: boolean;
  onClick: () => void;
  onBuyNow?: () => void;
  visible?: boolean;
  label?: string;
}) => (
  <div
    aria-hidden={!visible}
    className={`fixed bottom-14 inset-x-0 z-40 lg:hidden bg-[#FFFBF2] border-t border-[#BFE3D2] px-3 py-2 flex items-center gap-2.5 transition-[transform,visibility] duration-300 ${
      visible
        ? "visible translate-y-0"
        : "invisible translate-y-full pointer-events-none"
    }`}
  >
    <div className="font-extrabold text-[15px] whitespace-nowrap">
      {formatPrice(price)}
    </div>
    <Button
      disabled={disabled}
      onClick={onClick}
      className="h-11 flex-1 rounded-full bg-white font-extrabold text-sm text-[#1F7A5C] ring-1 ring-[#2FA37C] hover:bg-[#E3F2E9] disabled:bg-neutral-200 disabled:text-neutral-500 disabled:opacity-100"
    >
      {label}
    </Button>
    {onBuyNow && !disabled ? (
      <Button
        onClick={onBuyNow}
        className="h-11 flex-1 rounded-full bg-[#2FA37C] font-extrabold text-sm text-white shadow-sm hover:bg-[#278A6A]"
      >
        اشتري الآن
      </Button>
    ) : null}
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
    <span className="block text-sm font-bold py-1 lg:text-base lg:py-2">الكمية</span>
    <div className="flex w-[140px] items-center justify-between border-2 border-ink bg-white">
      <button
        type="button"
        aria-label="إنقاص الكمية"
        className="w-11 h-11 shrink-0 flex items-center justify-center font-extrabold disabled:opacity-30"
        disabled={value <= 1}
        onClick={() => onChange(value - 1)}
      >
        <Minus size={18} />
      </button>
      <span className="flex-1 text-center font-extrabold">{value}</span>
      <button
        type="button"
        aria-label="زيادة الكمية"
        className="w-11 h-11 shrink-0 flex items-center justify-center font-extrabold disabled:opacity-30"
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
  selectedSizeName,
  onSizeNameChange,
  freeShippingThreshold = 0,
  shippingEstimates = [],
  fitCounts = null,
  exchangeDays = 14,
  shippingCoverageLabel = "شحن داخل مصر",
  bostaEnabled = false,
}) => {
  const cart = useCart();
  const router = useRouter();
  const copy = useThemeCopy();
  const [addedSheet, setAddedSheet] = useState<null | { title: string; size?: string; color?: string; quantity: number; lineTotal: number; cartTotal: number }>(null);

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
  const [selectedSizeId, setSelectedSizeIdState] = useState<string>("");
  const setSelectedSizeId = (sizeId: string, sizeName?: string) => {
    setSelectedSizeIdState(sizeId);
    onSizeNameChange?.(
      sizeName ??
        variants.find((v) => v.sizeId === sizeId)?.size?.name?.trim() ??
        ""
    );
  };
  // Sync from the page (complete-the-look hero changed below).
  useEffect(() => {
    if (selectedSizeName === undefined) return;
    if (!selectedSizeName) {
      setSelectedSizeIdState("");
      return;
    }
    const match = variants.find(
      (v) =>
        v.color === selectedColor &&
        (v.size?.name ?? "").trim() === selectedSizeName
    );
    if (match && match.sizeId !== selectedSizeId) {
      setSelectedSizeIdState(match.sizeId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedSizeName, selectedColor]);
  // Design phase: chosen quantity (bounded by stock where applicable).
  const [quantity, setQuantity] = useState(1);

  // Sticky bar vs main CTA: hide the bar while the in-flow button is in
  // the viewport (no duplicate «أضف إلى السلة»). Defaults to bar-visible;
  // the observer corrects it on mount. No JS/observer = current behavior.
  const ctaRef = useRef<HTMLDivElement>(null);
  const [ctaPassed, setCtaPassed] = useState(false);
  const [footerVisible, setFooterVisible] = useState(false);
  useEffect(() => {
    const el = ctaRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => setCtaPassed(entry.boundingClientRect.top < 0),
      { threshold: 0 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  // Hide sticky buy bar once footer enters viewport so it never covers
  // footer links (screenshot bug). Reappears scrolling back up.
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const footer = document.querySelector("[data-site-footer]");
    if (!footer) return;
    const observer = new IntersectionObserver(
      ([entry]) => setFooterVisible(entry.isIntersecting),
      { threshold: 0, rootMargin: "0px 0px -56px 0px" }
    );
    observer.observe(footer);
    return () => observer.disconnect();
  }, []);

  // Creative-display phase: CTA polish. The add button stays primary
  // (brand) and tappable before a size is chosen; tapping it shakes +
  // highlights the size selector and scrolls it into view (sticky-bar
  // taps) instead of sitting dead grey. Only a genuinely out-of-stock
  // state disables it. Shake is disabled under reduced motion in CSS;
  // the highlight ring + hint remain as the cue.
  const sizeSectionRef = useRef<HTMLDivElement>(null);
  const [sizeNudge, setSizeNudge] = useState(0);
  const [sizeHighlighted, setSizeHighlighted] = useState(false);
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);
  // Fit Engine phase: the recommended size label («مقاسك ✓» badge on
  // the size button). Selecting it is a convenience — the shopper can
  // always tap another size; out-of-stock recommendations are badged
  // but never force-selected.
  const [recommendedSize, setRecommendedSize] = useState<string>("");
  const nudgeSizeSelector = () => {
    setSizeNudge((n) => n + 1);
    setSizeHighlighted(true);
    window.setTimeout(() => setSizeHighlighted(false), 1600);
    const el = sizeSectionRef.current;
    if (el) {
      const rect = el.getBoundingClientRect();
      if (rect.top < 0 || rect.bottom > window.innerHeight) {
        const reduced = window.matchMedia(
          "(prefers-reduced-motion: reduce)"
        ).matches;
        el.scrollIntoView({
          behavior: reduced ? "auto" : "smooth",
          block: "center",
        });
      }
    }
  };
  const sizeSectionClass = `mt-3 lg:mt-4 scroll-mt-24 ${
    sizeHighlighted ? "outline outline-2 outline-brand outline-offset-4" : ""
  }`;
  const sizeButtonsClass = sizeNudge > 0 ? "size-shake" : "";

  // Creative-display phase: selling-info fragments shared by the
  // legacy and variant layouts.
  const modelInfoLine = data.modelInfo?.trim() ? (
    <p className="mt-3 flex items-start gap-1.5 text-sm font-bold text-neutral-600 lg:mt-4">
      <PersonStanding
        size={18}
        strokeWidth={2.4}
        className="mt-0.5 shrink-0 text-brand"
        aria-hidden
      />
      <span>{data.modelInfo.trim()}</span>
    </p>
  ) : null;

  const sizeHeader = (
    <div className="flex flex-wrap items-center justify-between gap-2 py-1.5 lg:py-2">
      <span className="text-sm font-bold lg:text-base">المقاس</span>
      {data.sizeGuide && (
        <button
          type="button"
          onClick={() => setSizeGuideOpen(true)}
          className="flex items-center gap-1 text-sm font-extrabold text-brand-dark underline decoration-2 underline-offset-4 hover:text-ink"
        >
          <Ruler size={16} strokeWidth={2.6} aria-hidden />
          دليل المقاسات
        </button>
      )}
    </div>
  );

  // Honest delivery line: real configured threshold only, no invented
  // delivery days (those live on /shipping, written by the owner).
  const deliveryLine = (
    <p className="mt-3 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm font-bold text-neutral-600">
      <Truck size={17} strokeWidth={2.4} className="shrink-0" aria-hidden />
      <span>
        {shippingCoverageLabel}
        {freeShippingThreshold > 0 &&
          ` — ومجاني للطلبات من ${formatPrice(freeShippingThreshold)}`}
      </span>
      <Link
        href="/shipping"
        className="font-extrabold text-ink underline decoration-brand decoration-2 underline-offset-4"
      >
        تفاصيل الشحن
      </Link>
      {bostaEnabled ? (
        <span className="block w-full font-bold text-[#1F7A5C]">
          الشحن والتوصيل عن طريق Bosta
        </span>
      ) : null}
      {shippingEstimates.length > 0 ? (
        <span className="block w-full text-neutral-500">
          {`مدة التوصيل التقديرية: ${shippingEstimates
            .map((item) => `${item.zoneName}: ${formatDeliveryEstimate(item.estimate)}`)
            .join(" • ")}`}
        </span>
      ) : null}
    </p>
  );

  const sizeGuideModal =
    sizeGuideOpen && data.sizeGuide ? (
      <SizeGuideModal
        guide={data.sizeGuide}
        onClose={() => setSizeGuideOpen(false)}
      />
    ) : null;

  // Fit Engine: size labels this product is sold in (variant sizes, or
  // legacy category sizes), in display order, de-duplicated.
  const fitSizeLabels: string[] = (hasVariants
    ? Array.from(
        new Set(
          variants
            .map((v) => v.size?.name ?? "")
            .map((name) => name.trim())
            .filter(Boolean)
        )
      )
    : (categories ?? [])
        .filter((category: any) =>
          availableSizes.some((size: any) => size.sizeId === category.id)
        )
        .map((category: any) => String(category.name))
  ).sort(compareSizeNames);

  const onFitRecommend = (sizeLabel: string) => {
    setRecommendedSize(sizeLabel);
    if (hasVariants) {
      const match = variants.find(
        (v) =>
          v.color === selectedColor &&
          (v.size?.name ?? "").trim() === sizeLabel &&
          v.stock > 0
      );
      if (match) {
        setSelectedSizeId(match.sizeId);
        setQuantity(1);
      }
    } else if (fitSizeLabels.includes(sizeLabel)) {
      setSize(sizeLabel);
    }
  };

  // Brands phase: brand line under the title, linking to the brand
  // page — only when the piece actually has a brand.
  const brandLine = data.brand?.name ? (
    <p className="mt-1 text-sm font-bold text-neutral-500">
      البراند:{" "}
      <Link
        href={`/brands/${encodeURIComponent(data.brand.slug)}`}
        className="font-extrabold text-brand-dark underline-offset-4 hover:underline"
      >
        {data.brand.name}
      </Link>
    </p>
  ) : null;
  const ageLabel = ageRangeLabel(data);
  const genderText = genderLabel(data.gender);
  const ageBadge =
    ageLabel || genderText ? (
      <p className="mt-2 flex flex-wrap gap-2">
        {ageLabel && (
          <span className="inline-flex items-center rounded-full bg-[#E3F2E9] px-2.5 py-0.5 text-xs font-extrabold text-[#1F7A5C]">
            العمر: {ageLabel}
          </span>
        )}
        {genderText && (
          <span
            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
              data.gender === "girls"
                ? "bg-[#FDE8EF] text-[#8A3B57]"
                : data.gender === "boys"
                  ? "bg-[#E1F0FA] text-[#2C5F7C]"
                  : "bg-[#FFF3D6] text-[#8A6414]"
            }`}
          >
            {genderText}
          </span>
        )}
      </p>
    ) : null;

  const fitCard = (
    <FitFinderCard
      garment={{
        sizes: fitSizeLabels,
        measurements: cleanGarmentMeasurements(data.garmentMeasurements),
        fitType: data.fitType ?? null,
        fabricStretch: data.fabricStretch ?? null,
        sizeGuide: data.sizeGuide ?? null,
        deviation: data.fitDeviation ?? null,
        calibration: data.fitCalibration ?? null,
        bias: data.fitBias ?? null,
      }}
      fitCounts={fitCounts}
      onRecommend={onFitRecommend}
      isKids={isKidsProduct(data) || data.ageMinMonths != null || data.ageMaxMonths != null}
      onClearRecommendation={() => setRecommendedSize("")}
    />
  );

  const variantsForColor = variants
    .filter((v) => v.color === selectedColor)
    .sort((a, b) =>
      compareSizeNames(a.size?.name ?? "", b.size?.name ?? "")
    );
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

  const openAddedSheet = (payload: { size?: string; color?: string; quantity: number; unitPrice: number }) => {
    const cartTotal = useCart.getState().items.reduce((sum, item) => sum + Number(item.totalPrice ?? 0), 0);
    setAddedSheet({ title: data.title, ...payload, lineTotal: payload.unitPrice * payload.quantity, cartTotal });
  };
  const addedSheetNode = addedSheet ? (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-[#173F35]/40 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="تمت الإضافة إلى السلة">
      <div className="w-full max-w-md rounded-t-[28px] bg-[#FFFBF2] p-5 shadow-2xl sm:rounded-[28px]">
        <div className="flex items-start justify-between gap-3">
          <p className="flex items-center gap-2 text-lg font-extrabold text-[#173F35]"><span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E3F2E9] text-[#2FA37C]"><Check size={20} /></span>تمت الإضافة إلى سلتك</p>
          <button type="button" onClick={() => setAddedSheet(null)} aria-label="إغلاق" className="flex h-10 w-10 items-center justify-center rounded-full bg-white ring-1 ring-[#BFE3D2]"><X size={18} /></button>
        </div>
        <div className="mt-4 rounded-3xl bg-white p-4 ring-1 ring-[#DDEEE5]">
          <p className="font-extrabold">{addedSheet.title}</p>
          <p className="mt-1 text-sm font-semibold text-neutral-500">{[addedSheet.color && addedSheet.color !== "Default" ? addedSheet.color : null, addedSheet.size ? `مقاس ${addedSheet.size}` : null, `الكمية ${addedSheet.quantity}`].filter(Boolean).join(" / ")}</p>
          <div className="mt-3 flex items-center justify-between border-t border-[#E3F2E9] pt-3 font-extrabold"><span>إجمالي السلة</span><span className="text-[#1F7A5C]">{formatPrice(addedSheet.cartTotal)}</span></div>
          <p className="mt-1 text-xs font-semibold text-neutral-500">الشحن بيتحسب حسب المحافظة عند إتمام الطلب.</p>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <Button onClick={() => router.push("/checkout")} className="h-12 rounded-full bg-[#2FA37C] font-extrabold text-white hover:bg-[#278A6A]">إتمام الطلب</Button>
          <Button onClick={() => setAddedSheet(null)} className="h-12 rounded-full bg-white font-extrabold text-[#1F7A5C] ring-1 ring-[#2FA37C] hover:bg-[#E3F2E9]">كمّلي تسوق</Button>
        </div>
      </div>
    </div>
  ) : null;

  const onAddVariantToCart = (mode: "add" | "buy" = "add") => {
    if (!selectedVariant || selectedVariant.stock <= 0) return;
    const unitPrice = effectivePrice(data, selectedVariant);
    const sizeName = sizeNameFor(selectedVariant.sizeId, selectedVariant.size?.name);
    cart.addItem(
      {
        ...data,
        price: unitPrice,
        finalPrice: undefined,
        size: sizeName,
        color: selectedVariant.color,
        variantId: selectedVariant.id,
        stock: selectedVariant.stock,
      },
      variantQty,
      { showToast: false }
    );
    if (mode === "buy") router.push("/checkout");
    else openAddedSheet({ size: sizeName, color: selectedVariant.color, quantity: variantQty, unitPrice });
  };

  // ---------- Legacy (pre-Phase 1) products: sizes only, no variants ----------
  const [size, setSizeState] = useState("");
  const setSize = (name: string) => {
    setSizeState(name);
    onSizeNameChange?.(name);
  };
  useEffect(() => {
    if (selectedSizeName !== undefined && selectedSizeName !== size) {
      setSizeState(selectedSizeName);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedSizeName]);
  const LEGACY_MAX_QTY = 10;
  const legacyQty = Math.min(quantity, LEGACY_MAX_QTY);

  const isSizeAvailable = (sizeId: string) => {
    return availableSizes.some((size: any) => size.sizeId === sizeId);
  };

  const onAddToCart = (mode: "add" | "buy" = "add") => {
    cart.addItem({ ...data, size }, legacyQty, { showToast: false });
    if (mode === "buy") router.push("/checkout");
    else openAddedSheet({ size, quantity: legacyQty, unitPrice: Number(data.finalPrice ?? data.price ?? 0) });
  };

  // Honest price display (lib/variants): headline = min in-stock
  // variant price — same number as the card — compare-at ONLY when
  // genuinely higher, discount % computed from real prices.
  const display = priceDisplay(data);
  const legacyUnitPrice = display.price;

  const priceBlock = (
    <div className="mt-2 lg:mt-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        {display.isFromPrice && !selectedVariant ? (
          <span className="text-sm font-bold text-neutral-500">يبدأ من</span>
        ) : null}
        <p
          className={`text-lg font-extrabold leading-none lg:text-2xl ${
            display.compareAt ? "text-brand-dark" : ""
          }`}
        >
          {formatPrice(display.price)}
        </p>
        {display.compareAt !== null && (
          <span className="text-sm text-neutral-500 line-through font-bold lg:text-lg">
            {formatPrice(display.compareAt)}
          </span>
        )}
        {display.discountPercent !== null && display.discountPercent > 0 && (
          <span className="bg-brand-dark text-white text-xs font-black px-2 py-0.5 lg:text-sm border-2 border-ink -rotate-3">
            خصم <bdi dir="ltr">{display.discountPercent}%</bdi>
          </span>
        )}
      </div>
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
        <h1 className="text-[20px] font-extrabold leading-snug sm:text-[24px] lg:text-[28px]">
          {data.title}
        </h1>
        {brandLine}
        {ageBadge}
        {priceBlock}
        {modelInfoLine}
        {fitCard}
        <div ref={sizeSectionRef} className={sizeSectionClass}>
          {sizeHeader}
          <div
            key={sizeNudge}
            className={`flex flex-wrap gap-2 ${sizeButtonsClass}`}
          >
            {[...(categories ?? [])]
              .sort((a: any, b: any) =>
                compareSizeNames(String(a.name), String(b.name))
              )
              .map((category: any) => {
              const isSizeAvailableInCategory = isSizeAvailable(category.id);
              return (
                <button
                  type="button"
                  className={`${sizeSquareClass(
                    !isSizeAvailableInCategory
                      ? "disabled"
                      : size === category.name
                      ? "selected"
                      : "idle"
                  )} flex-col gap-0.5 py-1 h-auto min-h-11 lg:min-h-12`}
                  key={category.id}
                  disabled={!isSizeAvailableInCategory}
                  onClick={() => setSize(category.name)}
                >
                  {category.name}
                  {recommendedSize === category.name ? (
                    <span className="bg-brand px-1 text-[10px] font-black leading-tight text-white">
                      مقاسك ✓
                    </span>
                  ) : null}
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

        <div ref={ctaRef} className="mt-4 lg:mt-8">
          <div className="flex flex-wrap items-center gap-3">
            <Button
              onClick={() => (size ? onAddToCart() : nudgeSizeSelector())}
              className="h-11 rounded-full bg-white px-5 font-extrabold text-sm lg:h-12 lg:px-6 lg:text-[15px] text-[#1F7A5C] ring-1 ring-[#2FA37C] hover:bg-[#E3F2E9]"
            >
              أضف إلى السلة
              <ShoppingCart size={19} className="ms-2" />
            </Button>
            <Button
              onClick={() => (size ? onAddToCart("buy") : nudgeSizeSelector())}
              className="h-11 rounded-full bg-[#2FA37C] px-5 font-extrabold text-sm lg:h-12 lg:px-6 lg:text-[15px] text-white shadow-sm hover:bg-[#278A6A]"
            >
              اشتري الآن
            </Button>
            {/* Wishlist phase: save for later, beside the CTA. */}
            <FavoriteButton productId={data.id} variant="page" product={data} />
          </div>
          {!size && (
            <p aria-live="polite" className="mt-2 text-sm font-bold text-brand-dark">
              {copy.chooseSizeFirst}
            </p>
          )}
          {deliveryLine}
        </div>

        <ProductAccordion description={data?.description} exchangeDays={exchangeDays} shippingCoverageLabel={shippingCoverageLabel} />
        <TrustRow exchangeDays={exchangeDays} shippingCoverageLabel={shippingCoverageLabel} />
        <StickyBar
          price={legacyUnitPrice}
          disabled={false}
          onClick={() => (size ? onAddToCart() : nudgeSizeSelector())}
          onBuyNow={() => (size ? onAddToCart("buy") : nudgeSizeSelector())}
          visible={ctaPassed && !footerVisible}
        />
        {addedSheetNode}
        {sizeGuideModal}
      </div>
    );
  }

  // ---------- Phase 1 rendering: color x size with stock ----------
  const stickyPrice = selectedVariant
    ? effectivePrice(data, selectedVariant)
    : legacyUnitPrice;

  // CTA state: out of stock (nothing selectable, or the selected
  // combination ran out) is the only disabled state; no size chosen
  // yet keeps the primary button tappable and nudges the selector.
  const allOutOfStock = variants.every((v) => v.stock <= 0);
  const ctaOutOfStock =
    allOutOfStock || (!!selectedVariant && selectedVariant.stock <= 0);
  const onCtaClick = (mode: "add" | "buy" = "add") => {
    if (ctaOutOfStock) return;
    if (!selectedVariant) nudgeSizeSelector();
    else onAddVariantToCart(mode);
  };

  return (
    <div>
      <h1 className="text-[20px] font-extrabold leading-snug sm:text-[24px] lg:text-[28px]">
        {data.title}
      </h1>
      {brandLine}
      {ageBadge}
      {selectedVariant ? (
        // Selected size: its real price. Compare-at ONLY when the
        // base price is genuinely higher — a variant priced above
        // base must never show a struck-through lower price.
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 lg:mt-3">
          <p
            className={`text-lg font-extrabold leading-none lg:text-2xl ${
              Number(data.price) > stickyPrice ? "text-brand-dark" : ""
            }`}
          >
            {formatPrice(stickyPrice)}
          </p>
          {Number(data.price) > stickyPrice && (
            <span className="text-sm text-neutral-500 line-through font-bold lg:text-lg">
              {formatPrice(data.price)}
            </span>
          )}
        </div>
      ) : (
        priceBlock
      )}

      {showColorPicker && (
        <div className="mt-3 lg:mt-4">
          <span className="block text-sm font-bold py-1 lg:text-base lg:py-2">
            اللون
            <span className="text-sm font-bold text-neutral-500 lg:text-base">
              {" "}
              — {selectedColor}
            </span>
          </span>
          <div className="flex flex-wrap gap-2 lg:gap-3">
            {colorOptions.map((colorName) => (
              <button
                type="button"
                key={colorName}
                title={colorName}
                aria-label={`لون ${colorName}`}
                aria-pressed={selectedColor === colorName}
                onClick={() => onColorChange(colorName)}
                className={`h-10 w-10 rounded-full border-2 border-ink transition lg:h-11 lg:w-11 ${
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

      {modelInfoLine}
      {fitCard}
      <div ref={sizeSectionRef} className={sizeSectionClass}>
        {sizeHeader}
        <div
          key={sizeNudge}
          className={`flex flex-wrap gap-2 ${sizeButtonsClass}`}
        >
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
                className={`${sizeSquareClass(
                  outOfStock
                    ? "disabled"
                    : selectedSizeId === variant.sizeId
                    ? "selected"
                    : "idle"
                )} flex-col gap-0.5 py-1 h-auto min-h-11 lg:min-h-12`}
              >
                {label}
                {recommendedSize === label ? (
                  <span className="bg-brand px-1 text-[10px] font-black leading-tight text-white">
                    مقاسك ✓
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
        {/* Smart-recovery phase: sold-out sizes of this color can
            subscribe to a one-message WhatsApp restock alert. */}
        <RestockAlert
          productId={data.id}
          color={selectedColor}
          soldOutSizes={variantsForColor
            .filter((variant) => variant.stock <= 0)
            .map((variant) => sizeNameFor(variant.sizeId, variant.size?.name))
            .filter(Boolean)}
        />
        {/* Honest stock line from the real selected-variant stock:
            urgency + count only when genuinely low (≤5). */}
        {selectedVariant &&
          (() => {
            const level = stockLevel(selectedVariant.stock);
            if (level === "out")
              return (
                <p className="mt-2 text-sm font-bold text-red-600 lg:mt-3">
                  نفدت الكمية
                </p>
              );
            if (level === "critical")
              return (
                <p className="mt-2 text-sm font-extrabold text-brand-dark lg:mt-3 lg:text-base">
                  {`بسرعة! باقي ${stockPhrase(selectedVariant.stock)} بس`}
                </p>
              );
            if (level === "low")
              return (
                <p className="mt-2 text-sm font-extrabold text-brand-dark lg:mt-3">
                  {`باقي ${stockPhrase(selectedVariant.stock)} بس — اطلب قبل ما يخلص`}
                </p>
              );
            return (
              <p className="mt-2 text-sm font-bold text-green-700 lg:mt-3">
                متوفر
              </p>
            );
          })()}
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

      <div ref={ctaRef} className="mt-4 lg:mt-8">
        <div className="flex flex-wrap items-center gap-3">
          <Button
            disabled={ctaOutOfStock}
            onClick={() => onCtaClick()}
            className="h-11 rounded-full bg-white px-5 font-extrabold text-sm lg:h-12 lg:px-6 lg:text-[15px] text-[#1F7A5C] ring-1 ring-[#2FA37C] hover:bg-[#E3F2E9] disabled:bg-neutral-200 disabled:text-neutral-500 disabled:opacity-100"
          >
            {ctaOutOfStock ? "نفدت الكمية" : "أضف إلى السلة"}
            {!ctaOutOfStock && <ShoppingCart size={19} className="ms-2" />}
          </Button>
          {!ctaOutOfStock ? (
            <Button
              onClick={() => onCtaClick("buy")}
              className="h-11 rounded-full bg-[#2FA37C] px-5 font-extrabold text-sm lg:h-12 lg:px-6 lg:text-[15px] text-white shadow-sm hover:bg-[#278A6A]"
            >
              اشتري الآن
            </Button>
          ) : null}
          {/* Wishlist phase: save for later, beside the CTA. */}
          <FavoriteButton productId={data.id} variant="page" product={data} />
        </div>
        {!selectedVariant && !allOutOfStock && (
          <p aria-live="polite" className="mt-2 text-sm font-bold text-brand-dark">
            {copy.chooseSizeFirst}
          </p>
        )}
        {allOutOfStock && (
          <p className="mt-2 text-sm font-bold text-red-600">
            نفدت كمية كل المقاسات حاليًا
          </p>
        )}
        {deliveryLine}
      </div>

      <ProductAccordion description={data?.description} exchangeDays={exchangeDays} shippingCoverageLabel={shippingCoverageLabel} />
      <TrustRow exchangeDays={exchangeDays} shippingCoverageLabel={shippingCoverageLabel} />
      <StickyBar
        price={stickyPrice}
        disabled={ctaOutOfStock}
        label={ctaOutOfStock ? "نفدت الكمية" : "أضف إلى السلة"}
        onClick={() => onCtaClick()}
        onBuyNow={() => onCtaClick("buy")}
        visible={ctaPassed && !footerVisible}
      />
      {addedSheetNode}
      {sizeGuideModal}
    </div>
  );
};

export default Info;
