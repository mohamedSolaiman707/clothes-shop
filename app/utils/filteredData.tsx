import { Product } from "@/types";
import { compareByRating, passesRatingFilter } from "@/lib/reviews";
import { compareByBestSelling } from "@/lib/best-selling";
import { smartSearch } from "@/lib/smart-search";
import { partitionSoldOutLast } from "@/lib/hardening";
import { priceDisplay } from "@/lib/variants";
import { roundPriceDisplay } from "@/lib/format";
import {
  agePresetById,
  isAdultCategoryProduct,
  detectGenderSearchTerm,
  isKidsLikeTheme,
  parseProductGender,
  productMatchesAgePreset,
  productMatchesGender,
  type StoreTheme,
} from "@/lib/kids-theme";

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

const filteredData = (
  params: any,
  data: Product[],
  options?: { theme?: StoreTheme }
) => {
  // Card price = min in-stock variant price (lib/variants), so sort
  // and the price filter agree with what the card actually shows.
  const getPriceForSorting = (product: Product) =>
    priceDisplay(product).price;

  // Quick-fixes phase: filters compose — sort, price, size, and search
  // all apply together instead of the first one winning.
  // ZOMA-only storefront: adult-category products never list in
  // shop/featured/category results, even if their DB rows remain.
  let result = [...(data ?? [])].filter(
    (product) => !isAdultCategoryProduct(product)
  );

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
  } else if (params.sort === "best-selling") {
    // Discovery-nav phase: «الأكثر مبيعًا» — real sold quantities
    // attached server-side (cancelled/returned excluded, same logic
    // as the homepage section); zero-sale products last. Composes
    // with the rating/price/size/search filters below like every
    // other sort.
    result.sort((a: Product, b: Product) => compareByBestSelling(a, b));
  }

  // Top-rated phase: «4 نجوم فأعلى» (?rating=4) — real average ≥ 4
  // with ≥1 approved review; unrated products are excluded.
  // Kids theme: ?age=<preset> — overlap with the product age range
  // in months. Products without age data never match (no guessing).
  if (params.age) {
    const preset = agePresetById(String(params.age));
    if (preset) {
      result = result.filter((product: Product) =>
        productMatchesAgePreset(product, preset)
      );
    }
  }

  // Kids-fixes: ?gender=girls|boys — real facet (that gender +
  // unisex; unset/adult products never match). In kids mode a
  // بناتي/ولادي search word means the same facet, so ولادي can never
  // return adult menswear; the word is stripped from the text search
  // and the rest («طقم قطن») still searches normally. Street mode
  // search is untouched.
  const isKidsTheme = options?.theme ? isKidsLikeTheme(options.theme) : false;
  let searchQuery = params.q ? String(params.q) : "";
  let genderFilter = parseProductGender(
    typeof params.gender === "string" ? params.gender : null
  );
  if (isKidsTheme && searchQuery) {
    const detected = detectGenderSearchTerm(searchQuery);
    if (detected.gender) {
      if (!genderFilter) genderFilter = detected.gender;
      searchQuery = detected.rest;
    }
  }
  if (genderFilter) {
    const gender = genderFilter;
    result = result.filter((product: Product) =>
      productMatchesGender(product, gender)
    );
  }

  if (params.rating) {
    const minAverage = Number(params.rating);
    if (Number.isFinite(minAverage) && minAverage > 0) {
      result = result.filter((product: Product) =>
        passesRatingFilter(product.ratingSummary, minAverage)
      );
    }
  }

  if (params.price) {
    // Compare the DISPLAYED (ceil) price, so «لحد 552» includes the
    // 551.65 product whose card reads 552 — slider max = ceil(max).
    result = result.filter(
      (product: Product) =>
        roundPriceDisplay(getPriceForSorting(product)) <= +params.price
    );
  }

  if (params.size) {
    result = result.filter((product: Product) =>
      productAvailableInSize(product, String(params.size))
    );
  }

  if (searchQuery) {
    // Smart package 2: dialect/intent search («تيشرت اسود واسع»,
    // «حاجه للصيف») with spelling correction, ranked by attribute
    // match. An explicit sort above already ordered the list; when
    // the shopper picked a sort, search only filters, never re-ranks.
    const { results } = smartSearch(result, searchQuery);
    if (params.sort) {
      const matched = new Set(results.map((product) => product.id));
      result = result.filter((product) => matched.has(product.id));
    } else {
      result = results;
    }
    // Sold-out always below in-stock, even under an explicit sort.
    result = partitionSoldOutLast(result);
  } else if (!params.sort || params.sort === "best-selling") {
    // Default + best-sellers: buyable first, sold-out last (stable).
    // Explicit price/latest/top-rated sorts keep their pure order.
    result = partitionSoldOutLast(result);
  }

  return result;
};

export default filteredData;
