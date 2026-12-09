export interface ProductVariant {
  id?: string;
  productId?: string;
  color: string;
  sizeId: string;
  size?: { id: string; name: string };
  sku?: string | null;
  /** Optional price override; null/undefined = inherit the product price. */
  price?: number | null;
  stock: number;
}

export interface Product {
  id: string;
  category: string;
  description: string;
  title: string;
  price: string;
  featured: boolean;
  imageURLs: string[];
  discount?: number;
  finalPrice?: number;
  size?: string;
  /** Creation timestamp returned by the API (used for the "جديد" badge). */
  createdAt?: string;
  /** Phase 1: colors offered for this product (absent on legacy products). */
  colors?: string[];
  /** Phase 1: (color x size) combinations with stock (absent on legacy products). */
  variants?: ProductVariant[];
  /** Set on cart items: the chosen color / variant for this line. */
  color?: string;
  variantId?: string;
  /** Set on cart items: stock cap of the chosen variant (undefined = no cap). */
  stock?: number;
}

export interface Image {
  id: string;
  url: string;
}

export interface Billboard {
  id: string;
  label: string;
  imageURL: string;
}

export interface Category {
  id: string;
  category: string;
  billboardId: string;
  /** Additive from GET /api/categories: first product image of the
   *  category, or its billboard image when it has no products. */
  imageURL?: string | null;
}

export interface SelectedSize {
  id: string;
  name: string;
}

/** One (color x size) row sent from the admin product form. */
export interface VariantInput {
  color: string;
  sizeId: string;
  sizeName: string;
  sku?: string;
  /** Optional price override; omitted/undefined = inherit product price. */
  price?: number;
  stock: number;
}

export interface RequestData {
  title: string;
  description: string;
  price: number;
  files: File[];
  featured: boolean;
  category: string;
  sizes: SelectedSize[];
  categoryId: string;
  discount?: number;
  /** Phase 1: colors entered in the admin form (may be empty). */
  colors?: string[];
  /** Phase 1: generated (color x size) combinations (may be empty). */
  variants?: VariantInput[];
}
