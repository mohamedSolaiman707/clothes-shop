"use client";

// Complete-look phase: shared picker row for one look/cart-suggestion
// item — image, name, price, color + size chips. The size defaults to
// the fit engine's recommendation when the shopper has a saved fit
// profile («مقاسك ✓»), otherwise the first in-stock size; the shopper
// can always change it. Scarcity text comes only from real variant
// stock (lib/complete-look lowStockNote) — never invented.

import Link from "next/link";

import { lowStockNote } from "@/lib/complete-look";
import {
  cleanGarmentMeasurements,
  recommendSize,
  type BrandCalibrationEntry,
  type FitProfile,
} from "@/lib/fit-engine";
import { formatPrice } from "@/lib/format";
import { imageUrlForColor, resolveImageUrl } from "@/lib/images";
import { colorHex } from "@/lib/color-map";
import { DEFAULT_COLOR, colorOptionsFor, effectivePrice } from "@/lib/variants";
import { compareSizeNames } from "@/lib/sizes";
import type { Product, ProductVariant } from "@/types";

export interface LookSelection {
  color: string;
  sizeName: string;
  variantId?: string;
  /** Display price for the chosen combination. */
  price: number;
  /** Real stock cap of the chosen variant (undefined = legacy). */
  stock?: number;
}

/** Size labels this product is sold in, de-duplicated, display order. */
export function lookSizeLabels(product: Product): string[] {
  const variants = product.variants ?? [];
  if (variants.length > 0) {
    return Array.from(
      new Set(
        variants
          .map((v) => (v.size?.name ?? "").trim())
          .filter(Boolean)
      )
    ).sort(compareSizeNames);
  }
  return Array.from(
    new Set(
      (product.productSizes ?? [])
        .map((s) => (s.name ?? "").trim())
        .filter(Boolean)
    )
  ).sort(compareSizeNames);
}

/**
 * Fit-engine recommendation for this product, or null when the
 * shopper has no saved profile / the product has no sizes. Uses the
 * same garment data the product page's fit card uses; per-product
 * learned bias is not attached to look items, so calibration +
 * measurements carry the recommendation honestly.
 */
export function recommendedSizeFor(
  product: Product,
  profile: FitProfile | null,
  calibration?: BrandCalibrationEntry[] | null
): string | null {
  if (!profile) return null;
  const sizes = lookSizeLabels(product);
  if (sizes.length === 0) return null;
  try {
    return recommendSize(profile, {
      // (null-safe below: no recommendation = no default badge)
      sizes,
      measurements: cleanGarmentMeasurements(product.garmentMeasurements),
      fitType: product.fitType ?? null,
      fabricStretch: product.fabricStretch ?? null,
      sizeGuide: product.sizeGuide ?? null,
      deviation: product.fitDeviation ?? null,
      calibration: calibration ?? product.fitCalibration ?? null,
      bias: product.fitBias ?? null,
    })?.size ?? null;
  } catch {
    return null;
  }
}

function variantFor(
  product: Product,
  color: string,
  sizeName: string
): ProductVariant | undefined {
  return (product.variants ?? []).find(
    (v) => v.color === color && (v.size?.name ?? "").trim() === sizeName
  );
}

/**
 * Default purchasable selection: first color with stock, size =
 * fit recommendation when that combination is in stock, else first
 * in-stock size. Null when nothing is purchasable.
 */
export function defaultLookSelection(
  product: Product,
  recommendedSize?: string | null
): LookSelection | null {
  const variants = product.variants ?? [];
  if (variants.length === 0) {
    // Legacy product: sizes only, no stock tracking.
    const sizes = lookSizeLabels(product);
    const sizeName =
      recommendedSize && sizes.includes(recommendedSize)
        ? recommendedSize
        : sizes[0] ?? "";
    return { color: "", sizeName, price: effectivePrice(product) };
  }
  const colors = colorOptionsFor(product).filter((color) =>
    variants.some((v) => v.color === color && (v.stock ?? 0) > 0)
  );
  for (const color of colors) {
    const inStock = variants.filter(
      (v) => v.color === color && (v.stock ?? 0) > 0
    );
    const chosen =
      inStock.find(
        (v) => (v.size?.name ?? "").trim() === recommendedSize
      ) ?? inStock[0];
    if (chosen) {
      return {
        color,
        sizeName: (chosen.size?.name ?? "").trim(),
        variantId: chosen.id,
        price: effectivePrice(product, chosen),
        stock: chosen.stock,
      };
    }
  }
  return null;
}

/** Re-resolve a selection after a color/size change. */
export function lookSelectionFor(
  product: Product,
  color: string,
  sizeName: string
): LookSelection | null {
  const variants = product.variants ?? [];
  if (variants.length === 0) {
    return { color: "", sizeName, price: effectivePrice(product) };
  }
  const variant = variantFor(product, color, sizeName);
  if (!variant || (variant.stock ?? 0) <= 0) return null;
  return {
    color,
    sizeName,
    variantId: variant.id,
    price: effectivePrice(product, variant),
    stock: variant.stock,
  };
}

/** Cart line for a chosen look item — same shape every other add
 *  uses, so stock caps and server-side price recompute apply. */
export function lookCartItem(product: Product, selection: LookSelection) {
  return {
    ...product,
    price: selection.price,
    finalPrice: undefined,
    size: selection.sizeName,
    color: selection.color || undefined,
    variantId: selection.variantId,
    stock: selection.stock,
  };
}

type Props = {
  product: Product;
  selection: LookSelection | null;
  recommendedSize?: string | null;
  onChange: (selection: LookSelection) => void;
  /** Include/exclude checkbox (look module); omit in the cart. */
  included?: boolean;
  /** Checkbox disabled until the hero size is chosen (look module). */
  includedDisabled?: boolean;
  onToggleIncluded?: (included: boolean) => void;
  badge?: string;
};

export default function LookItemPicker({
  product,
  selection,
  recommendedSize,
  onChange,
  included,
  includedDisabled = false,
  onToggleIncluded,
  badge,
}: Props) {
  const variants = product.variants ?? [];
  const colors =
    variants.length > 0
      ? colorOptionsFor(product).filter((color) =>
          variants.some((v) => v.color === color && (v.stock ?? 0) > 0)
        )
      : [];
  const showColors = colors.length > 1 || (colors[0] && colors[0] !== DEFAULT_COLOR);
  const sizes = lookSizeLabels(product);
  // Photo follows the selected color: an image the admin tagged with
  // that color wins; untagged (generic) photos show for every color.
  const image = resolveImageUrl(
    imageUrlForColor(product, selection?.color)
  );
  const scarcity = lowStockNote(selection?.stock);
  const dimmed = onToggleIncluded ? included !== true : false;

  const pickColor = (color: string) => {
    // Keep the size when the new color offers it in stock, else fall
    // back to that color's first in-stock size (recommended first).
    const kept = selection
      ? lookSelectionFor(product, color, selection.sizeName)
      : null;
    if (kept) return onChange(kept);
    const fallback = defaultLookSelection(
      { ...product, colors: [color] },
      recommendedSize
    );
    if (fallback) onChange({ ...fallback, color });
  };

  const pickSize = (sizeName: string) => {
    const next = lookSelectionFor(
      product,
      selection?.color ?? colors[0] ?? "",
      sizeName
    );
    if (next) onChange(next);
  };

  return (
    <div
      className={`flex gap-3 border-2 border-ink bg-white p-3 transition ${
        dimmed ? "opacity-50" : ""
      }`}
    >
      {onToggleIncluded ? (
        <input
          type="checkbox"
          checked={included === true}
          disabled={includedDisabled}
          onChange={(e) => onToggleIncluded(e.target.checked)}
          aria-label={`ضمّن ${product.title} في اللوك`}
          className="mt-1 h-6 w-6 shrink-0 accent-[#B23A00] disabled:cursor-not-allowed disabled:opacity-40"
        />
      ) : null}
      <Link
        href={`/product/${product.id}`}
        prefetch
        className="shrink-0"
        aria-label={product.title}
      >
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={image}
            alt={product.title}
            className="h-24 w-20 border border-ink/20 object-cover"
          />
        ) : (
          <span className="block h-24 w-20 border border-ink/20 bg-paper" />
        )}
      </Link>
      <div className="min-w-0 flex-1">
        {badge ? (
          <span className="mb-1 inline-block bg-ink px-2 py-0.5 text-[11px] font-black text-paper">
            {badge}
          </span>
        ) : null}
        <Link
          href={`/product/${product.id}`}
          prefetch
          className="block truncate text-sm font-extrabold hover:text-brand-dark"
        >
          {product.title}
        </Link>
        <p className="mt-0.5 text-base font-extrabold text-brand-dark">
          {formatPrice(selection?.price ?? effectivePrice(product))}
        </p>
        {scarcity ? (
          <p className="mt-0.5 text-xs font-black text-red-700">{scarcity}</p>
        ) : null}

        {showColors ? (
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {colors.map((color) => (
              <button
                key={color}
                type="button"
                onClick={() => pickColor(color)}
                aria-label={`لون ${color}`}
                aria-pressed={selection?.color === color}
                title={color}
                className={`h-11 w-11 border-2 ${
                  selection?.color === color
                    ? "border-brand ring-2 ring-brand/40"
                    : "border-ink/30"
                }`}
                style={{ backgroundColor: colorHex(color) }}
              />
            ))}
            <span className="text-xs font-bold text-neutral-500">
              {selection?.color}
            </span>
          </div>
        ) : null}

        {sizes.length > 0 ? (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {sizes.map((sizeName) => {
              const variant =
                variants.length > 0
                  ? variantFor(
                      product,
                      selection?.color ?? colors[0] ?? "",
                      sizeName
                    )
                  : undefined;
              const soldOut =
                variants.length > 0 && (!variant || (variant.stock ?? 0) <= 0);
              const active = selection?.sizeName === sizeName;
              return (
                <button
                  key={sizeName}
                  type="button"
                  disabled={soldOut}
                  onClick={() => pickSize(sizeName)}
                  aria-pressed={active}
                  className={`min-h-11 min-w-11 border-2 px-3 text-sm font-extrabold transition ${
                    active
                      ? "border-ink bg-ink text-paper"
                      : "border-ink/30 bg-white text-ink hover:border-ink"
                  } ${soldOut ? "cursor-not-allowed line-through opacity-40" : ""}`}
                >
                  {sizeName}
                  {recommendedSize === sizeName ? (
                    <span className="mr-1 text-[11px] font-black text-brand-dark">مقاسك ✓</span>
                  ) : null}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>
    </div>
  );
}
