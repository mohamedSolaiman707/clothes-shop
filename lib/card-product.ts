import type { Product } from "@/types";

// Perf phase 2: a card needs identity, honest price/stock, two images,
// colour dots, age/gender badges and rating — not description, SEO,
// editorial blocks, measurements, video or complete-look ids. Project
// before crossing into client components so RSC/HTML does not repeat
// the full catalog row in every homepage rail.
export const HOME_RAIL_LIMIT = 8;
export const SHOP_PAGE_LIMIT = 48;

export function toCardProduct(product: Product): Product {
  return {
    id: product.id,
    title: product.title,
    description: "",
    category: product.category,
    categoryId: product.categoryId,
    brandId: product.brandId ?? null,
    brand: product.brand
      ? { id: product.brand.id, name: product.brand.name, slug: product.brand.slug }
      : null,
    price: product.price,
    discount: product.discount ?? null,
    finalPrice: product.finalPrice ?? null,
    featured: product.featured,
    imageURLs: (product.imageURLs ?? []).slice(0, 2),
    colors: (product.colors ?? []).slice(0, 6),
    createdAt: product.createdAt,
    ageMinMonths: product.ageMinMonths ?? null,
    ageMaxMonths: product.ageMaxMonths ?? null,
    gender: product.gender ?? null,
    variants: (product.variants ?? []).map((variant) => ({
      color: variant.color,
      sizeId: variant.sizeId,
      size: variant.size ? { name: variant.size.name } : undefined,
      price: variant.price ?? null,
      stock: variant.stock,
    })),
    ratingSummary: product.ratingSummary ?? null,
    soldQuantity: product.soldQuantity,
  };
}

export function toCardProducts(products: Product[], limit?: number): Product[] {
  return (limit ? products.slice(0, limit) : products).map(toCardProduct);
}
