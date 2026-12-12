export interface ProductVariant {
  id?: string;
  productId?: string;
  color: string;
  sizeId: string;
  size?: { id?: string; name: string };
  sku?: string | null;
  /** Optional price override; null/undefined = inherit the product price. */
  price?: number | null;
  // Note: list APIs include only size.name; the product-detail API
  // includes the full size row. size.id is therefore optional here.
  stock: number;
}

/** Per-color images phase: one gallery image with an optional color tag
 *  (null/absent = generic image, shown for every color). */
export interface ProductImage {
  url: string;
  color?: string | null;
  /** AI model-photo phase: true only on owner-approved generated photos. */
  isAiGenerated?: boolean | null;
  /** AI spin angle: front | three-quarter | side | back. */
  angle?: string | null;
  /** Drag-to-rotate frame order (0=front … 3=back). */
  spinOrder?: number | null;
}

export interface Product {
  id: string;
  category: string;
  description: string;
  title: string;
  /**
   * Base price in EGP. The Prisma schema stores Float and every API /
   * server-data response carries a JSON number at runtime — this was
   * declared `string` since the original template, which only worked
   * because consumers wrapped it in Number()/+price. Corrected in the
   * SEO type-fix phase when the real Prisma client rejected the
   * server-data cast at build time.
   */
  price: number;
  featured: boolean;
  imageURLs: string[];
  /** Per-color images phase: imageURLs with color tags (absent on legacy products). */
  images?: ProductImage[];
  /** Discount percent; null/absent = no discount (schema: Float?). */
  discount?: number | null;
  /** Discounted price; null/absent = sell at base price (schema: Float?). */
  finalPrice?: number | null;
  size?: string;
  /** Creation timestamp returned by the API (used for the "جديد" badge). */
  createdAt?: string;
  /** Phase 1: colors offered for this product (absent on legacy products). */
  colors?: string[];
  /** Phase 1: (color x size) combinations with stock (absent on legacy products). */
  variants?: ProductVariant[];
  /** Quick-fixes phase: legacy size links (name snapshot) returned by
   *  the product list APIs for the shop size filter. */
  productSizes?: { id?: string; sizeId: string; name?: string | null }[];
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

/** Raw row from GET /api/billboards (mirrors the Prisma Billboard model:
 *  the label field is called `billboard` in the database). */
export interface BillboardRecord {
  id: string;
  billboard: string;
  imageURL: string;
  createdAt: string;
  updatedAt: string;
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
  /** Per-color images phase: color tag per uploaded file, aligned by index
   *  with the submitted files (null = generic image). */
  imageColors?: (string | null)[];
}
