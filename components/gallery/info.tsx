"use client";
import { ShoppingCart } from "lucide-react";

import { Category, Product } from "@/types";
import { Button } from "../ui/button";
import useCart from "@/hooks/use-cart";
import { useState } from "react";
import { DEFAULT_COLOR, effectivePrice, findVariant } from "@/lib/variants";
import { formatPrice } from "@/lib/format";

interface InfoProps {
  data: Product;
  categories: Category[];
  availableSizes: Category[];
}

const Info: React.FC<InfoProps> = ({ data, categories, availableSizes }) => {
  const cart = useCart();

  // ---------- Phase 1: variant-aware state ----------
  const variants = data.variants ?? [];
  const hasVariants = variants.length > 0;

  const colorOptions: string[] = (() => {
    const fromProduct = (data.colors ?? []).filter(
      (c) => typeof c === "string" && c.length > 0
    );
    if (fromProduct.length > 0) return fromProduct;
    return Array.from(new Set(variants.map((v) => v.color)));
  })();
  // A product whose only "color" is the implicit default behaves as a
  // size-only product: no color picker is shown.
  const showColorPicker = !(
    colorOptions.length === 1 && colorOptions[0] === DEFAULT_COLOR
  );

  const [selectedColor, setSelectedColor] = useState<string>(
    () => colorOptions[0] ?? DEFAULT_COLOR
  );
  const [selectedSizeId, setSelectedSizeId] = useState<string>("");

  const variantsForColor = variants.filter((v) => v.color === selectedColor);
  const selectedVariant = findVariant(variants, selectedColor, selectedSizeId);

  const sizeNameFor = (sizeId: string, fallback?: string) =>
    fallback ??
    (categories as any[])?.find((c: any) => c.id === sizeId)?.name ??
    "";

  const onColorChange = (nextColor: string) => {
    setSelectedColor(nextColor);
    // Keep the chosen size only if the new color offers it too.
    if (selectedSizeId && !findVariant(variants, nextColor, selectedSizeId)) {
      setSelectedSizeId("");
    }
  };

  const onAddVariantToCart = () => {
    if (!selectedVariant || selectedVariant.stock <= 0) return;
    const unitPrice = effectivePrice(data, selectedVariant);
    cart.addItem({
      ...data,
      price: String(unitPrice),
      finalPrice: undefined,
      size: sizeNameFor(selectedVariant.sizeId, selectedVariant.size?.name),
      color: selectedVariant.color,
      variantId: selectedVariant.id,
      stock: selectedVariant.stock,
    });
  };

  // ---------- Legacy (pre-Phase 1) products: sizes only, no variants ----------
  const [size, setSize] = useState("");

  const isSizeAvailable = (sizeId: string) => {
    return availableSizes.some((size: any) => size.sizeId === sizeId);
  };

  const onAddToCart = () => {
    const productWithSize = {
      ...data,
      size: size,
    };
    cart.addItem(productWithSize);
  };

  const legacyPriceBlock = (
    <div className="mt-3 flex items-end justify-between">
      {data.finalPrice && data.finalPrice > 0 ? (
        <div className="font-semibold">
          <div className="flex items-center gap-2">
            <span className="text-gray-500 line-through">
              {formatPrice(data?.price)}
            </span>
            <div className=" bg-red-600 text-sm text-white  p-1 px-1 font-semibold rounded-sm">
              -{data?.discount}%
            </div>
          </div>
          <p className="text-2xl text-gray-900 font-semibold mt-1">
            {formatPrice(data.finalPrice)}
          </p>
        </div>
      ) : (
        <p className="text-2xl text-gray-900 font-semibold">
          {formatPrice(data?.price)}
        </p>
      )}
    </div>
  );

  if (!hasVariants) {
    // Original rendering, unchanged for products created before Phase 1.
    return (
      <div>
        <h1 className="text-3xl font-bold text-gray-900">{data.title}</h1>
        {legacyPriceBlock}
        <div className="flex items-center gap-x-4 mt-3">
          <span className="text-sm font-serif text-[#4a4a4a]">
            {data?.description}
          </span>
        </div>
        <div className="flex mt-2 flex-wrap gap-2 flex-col">
          <span className="text-xl font-semibold py-2 text-gray-900">المقاس</span>
          <div className="flex flex-wrap gap-2">
            {categories?.map((category: any) => {
              const isSizeAvailableInCategory = isSizeAvailable(category.id);
              return (
                <Button
                  type="button"
                  className={`${
                    isSizeAvailableInCategory
                      ? ""
                      : "disabled:pointer-events-auto relative z-10 cursor-not-allowed overflow-hidden bg-neutral-100 text-neutral-500 ring-1 ring-neutral-300 before:absolute before:inset-x-0 before:-z-10 before:h-px before:-rotate-45 before:bg-neutral-300 before:transition-transform hover:bg-transparent"
                  } flex min-w-[48px] items-center justify-center rounded-full border px-2 py-1 text-sm ${
                    size === category.name ? "ring-2 ring-neutral-600" : ""
                  }`}
                  key={category.id}
                  disabled={!isSizeAvailableInCategory}
                  onClick={() => setSize(category.name)}
                >
                  {category.name}
                </Button>
              );
            })}
          </div>
        </div>
        <hr className="my-4" />
        <div className="flex flex-col gap-y-6"></div>
        <div className="mt-10 flex items-center gap-x-3">
          <Button
            disabled={!size}
            onClick={onAddToCart}
            className={`flex items-center gap-x-2 ${
              !size
                ? "disabled:pointer-events-auto relative z-10 cursor-not-allowed"
                : ""
            }`}
          >
            أضف إلى السلة
            <ShoppingCart size={20} />
          </Button>
        </div>
      </div>
    );
  }

  // ---------- Phase 1 rendering: color x size with stock ----------
  const variantPrice =
    selectedVariant?.price != null ? Number(selectedVariant.price) : null;

  return (
    <div>
      <h1 className="text-3xl font-bold text-gray-900">{data.title}</h1>
      {variantPrice !== null ? (
        <div className="mt-3 flex items-end justify-between">
          <div className="font-semibold">
            {variantPrice !== Number(data.price) && (
              <span className="text-gray-500 line-through">
                {formatPrice(data.price)}
              </span>
            )}
            <p className="text-2xl text-gray-900 font-semibold mt-1">
              {formatPrice(variantPrice)}
            </p>
          </div>
        </div>
      ) : (
        legacyPriceBlock
      )}
      <div className="flex items-center gap-x-4 mt-3">
        <span className="text-sm font-serif text-[#4a4a4a]">
          {data?.description}
        </span>
      </div>

      {showColorPicker && (
        <div className="flex mt-2 flex-wrap gap-2 flex-col">
          <span className="text-xl font-semibold py-2 text-gray-900">
            اللون
          </span>
          <div className="flex flex-wrap gap-2">
            {colorOptions.map((colorName) => (
              <Button
                type="button"
                key={colorName}
                onClick={() => onColorChange(colorName)}
                className={`flex min-w-[48px] items-center justify-center rounded-full border px-3 py-1 text-sm ${
                  selectedColor === colorName ? "ring-2 ring-neutral-600" : ""
                }`}
              >
                {colorName}
              </Button>
            ))}
          </div>
        </div>
      )}

      <div className="flex mt-2 flex-wrap gap-2 flex-col">
        <span className="text-xl font-semibold py-2 text-gray-900">المقاس</span>
        <div className="flex flex-wrap gap-2">
          {variantsForColor.map((variant) => {
            const outOfStock = variant.stock <= 0;
            const label = sizeNameFor(variant.sizeId, variant.size?.name);
            return (
              <Button
                type="button"
                key={variant.sizeId}
                disabled={outOfStock}
                onClick={() => setSelectedSizeId(variant.sizeId)}
                className={`${
                  outOfStock
                    ? "disabled:pointer-events-auto relative z-10 cursor-not-allowed overflow-hidden bg-neutral-100 text-neutral-500 ring-1 ring-neutral-300 before:absolute before:inset-x-0 before:-z-10 before:h-px before:-rotate-45 before:bg-neutral-300 before:transition-transform hover:bg-transparent"
                    : ""
                } flex min-w-[48px] items-center justify-center rounded-full border px-2 py-1 text-sm ${
                  selectedSizeId === variant.sizeId
                    ? "ring-2 ring-neutral-600"
                    : ""
                }`}
              >
                {label}
              </Button>
            );
          })}
        </div>
        {selectedVariant && (
          <p
            className={`text-sm font-medium ${
              selectedVariant.stock > 0 ? "text-green-600" : "text-red-600"
            }`}
          >
            {selectedVariant.stock > 0
              ? `متوفر — باقي ${selectedVariant.stock} قطعة`
              : "نفدت الكمية"}
          </p>
        )}
      </div>
      <hr className="my-4" />
      <div className="mt-10 flex items-center gap-x-3">
        <Button
          disabled={!selectedVariant || selectedVariant.stock <= 0}
          onClick={onAddVariantToCart}
          className={`flex items-center gap-x-2 ${
            !selectedVariant || selectedVariant.stock <= 0
              ? "disabled:pointer-events-auto relative z-10 cursor-not-allowed"
              : ""
          }`}
        >
          أضف إلى السلة
          <ShoppingCart size={20} />
        </Button>
      </div>
    </div>
  );
};

export default Info;
