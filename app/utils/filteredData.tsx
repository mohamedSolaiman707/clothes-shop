import { Product } from "@/types";
import { compareByRating, passesRatingFilter } from "@/lib/reviews";

/** Quick-fixes phase: is this product buyable in the given size?
 *  Variant products need an in-stock variant of that size; legacy
 *  products (no variants) match on their declared productSizes. */
export const productAvailableInSize = (
  product: Product,
  sizeName: string
): boolean => {
  if (product.variants && product.variants.length > 0) {
    return product.variants.some(
      (variant) => variant.size?.name === sizeName && variant.stock > 0
    );
  }
  return (product.productSizes ?? []).some((ps) => ps.name === sizeName);
};

const filteredData = (params: any, data: Product[]) => {
  const getPriceForSorting = (product: Product) => {
    return product.finalPrice && product.finalPrice > 0
      ? product.finalPrice
      : product.price;
  };

  // Quick-fixes phase: filters compose — sort, price, size, and search
  // all apply together instead of the first one winning.
  let result = [...(data ?? [])];

  if (params.sort === "price-low-to-high") {
    result.sort(
      (a: any, b: any) => +getPriceForSorting(a) - +getPriceForSorting(b)
    );
  } else if (params.sort === "price-high-to-low") {
    result.sort(
      (a: any, b: any) => +getPriceForSorting(b) - +getPriceForSorting(a)
    );
  } else if (params.sort === "latest-arrivals") {
    result.sort(
      (a: any, b: any) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  } else if (params.sort === "top-rated") {
    // Top-rated phase: Bayesian-weighted score desc (lib/reviews.ts),
    // unrated products last. Scores are attached server-side from
    // approved reviews only.
    result.sort((a: Product, b: Product) =>
      compareByRating(a.ratingSummary, b.ratingSummary)
    );
  }

  // Top-rated phase: «4 نجوم فأعلى» (?rating=4) — real average ≥ 4
  // with ≥1 approved review; unrated products are excluded.
  if (params.rating) {
    const minAverage = Number(params.rating);
    if (Number.isFinite(minAverage) && minAverage > 0) {
      result = result.filter((product: Product) =>
        passesRatingFilter(product.ratingSummary, minAverage)
      );
    }
  }

  if (params.price) {
    result = result.filter((product: Product) => {
      if (product.finalPrice && product.finalPrice > 0) {
        return +product.finalPrice <= +params.price;
      } else {
        return +product.price <= +params.price;
      }
    });
  }

  if (params.size) {
    result = result.filter((product: Product) =>
      productAvailableInSize(product, String(params.size))
    );
  }

  if (params.q) {
    result = result.filter((product: Product) =>
      product.title.toLowerCase().includes(params.q)
    );
  }

  return result;
};

export default filteredData;
