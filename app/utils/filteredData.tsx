import { Product } from "@/types";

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
