import { DEFAULT_COLOR } from "@/lib/variants";

// Phase 4: the Phase 1 server-side variant validation, extracted from
// POST /api/product so the CSV import (POST /api/products/import) applies
// exactly the same rules instead of a divergent copy. The product edit
// route keeps its own inline variant handling because its payload
// semantics differ (absent fields = leave untouched).

export type CleanVariant = {
  color: string;
  sizeId: string;
  sku?: string;
  price?: number;
  stock: number;
};

export type VariantValidationResult =
  | { ok: true; cleanColors: string[]; cleanVariants: CleanVariant[] }
  | { ok: false; error: string };

/**
 * Validate a product's colors + variant rows on the server (never trust
 * the browser). Every variant must reference one of the selected sizes,
 * use one of the product colors (or the implicit default color when the
 * admin entered none), and carry a non-negative integer stock and a
 * positive price override when one is given. Duplicate (color x size)
 * combinations are rejected.
 */
export function validateVariantsInput(input: {
  colors?: unknown;
  sizeIds: Set<string>;
  variants?: unknown;
}): VariantValidationResult {
  const { colors, sizeIds, variants } = input;

  const cleanColors: string[] = Array.isArray(colors)
    ? colors
        .map((c: any) => String(c).trim())
        .filter((c: string) => c.length > 0)
    : [];
  const allowedColors = cleanColors.length > 0 ? cleanColors : [DEFAULT_COLOR];

  if (variants !== undefined && !Array.isArray(variants)) {
    return { ok: false, error: "Invalid variants." };
  }

  const cleanVariants: CleanVariant[] = [];
  for (const v of Array.isArray(variants) ? variants : []) {
    const stock = Number(v?.stock);
    const variantPrice =
      v?.price === undefined || v?.price === null || v?.price === ""
        ? undefined
        : Number(v.price);
    if (
      !v ||
      !allowedColors.includes(String(v.color)) ||
      !sizeIds.has(String(v.sizeId)) ||
      !Number.isInteger(stock) ||
      stock < 0 ||
      (variantPrice !== undefined &&
        (Number.isNaN(variantPrice) || variantPrice <= 0))
    ) {
      return { ok: false, error: "Invalid variant data." };
    }
    cleanVariants.push({
      color: String(v.color),
      sizeId: String(v.sizeId),
      sku: v.sku ? String(v.sku).trim() || undefined : undefined,
      price: variantPrice,
      stock,
    });
  }

  // One row per (color x size) combination.
  const seenCombos = new Set(
    cleanVariants.map((v) => `${v.color}::${v.sizeId}`)
  );
  if (seenCombos.size !== cleanVariants.length) {
    return { ok: false, error: "Duplicate variant combination." };
  }

  return { ok: true, cleanColors, cleanVariants };
}
