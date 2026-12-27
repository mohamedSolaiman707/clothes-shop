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

/** Creative-display phase: one editorial/story block on the product
 *  page. All content fields optional; sortOrder is the 0-based display
 *  order. imageUrl is a stored S3 path (resolve via resolveImageUrl). */
export interface EditorialBlock {
  imageUrl?: string | null;
  heading?: string | null;
  text?: string | null;
  sortOrder: number;
}

/** Creative-display phase: admin-editable size-guide table of a
 *  category. columns[0] is the size label column; each row aligns with
 *  columns by index. Null/absent = no guide for the category. */
export interface SizeGuide {
  columns: string[];
  rows: string[][];
}

/** Creative-display phase: resolved «كمّل اللوك» section for a product.
 *  isFallback=true means the owner picked nothing (or every pick was
 *  deleted) and `products` are same-category suggestions instead — the
 *  storefront must label them honestly (e.g. «منتجات مشابهة»), never as
 *  a curated look.
 *  Complete-look phase: `source` says where the set came from —
 *  "manual" owner picks (always win), "auto" conservative
 *  category-complement suggestions ranked by real sales (shown as
 *  «كمّل اللوك» with no claim of manual curation), "similar" the
 *  same-category fallback (isFallback=true, «منتجات مشابهة»). */
export interface CompleteLook {
  products: Product[];
  isFallback: boolean;
  source?: "manual" | "auto" | "similar";
}

/** Brands phase: a manufacturer brand sold in the store. */
export interface Brand {
  id: string;
  name: string;
  slug: string;
  logoUrl?: string | null;
  description?: string | null;
  sortOrder?: number;
  enabled?: boolean;
  /** Visible storefront products (attached by brand reads). */
  productCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface Product {
  id: string;
  category: string;
  /** Brands phase: assigned brand id (null/absent = unbranded). */
  brandId?: string | null;
  /** Brands phase: brand summary on list/detail reads, when assigned. */
  brand?: { id: string; name: string; slug: string; logoUrl?: string | null } | null;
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
  /** Category id (returned by every product query; used for sizes/guide). */
  categoryId?: string;
  /** Creative-display phase: S3 path of the product video, if any. */
  videoUrl?: string | null;
  /** Creative-display phase: owner-written model note, if any. */
  modelInfo?: string | null;
  /** Creative-display phase: owner-picked complete-the-look product ids. */
  completeLookIds?: string[];
  /** Creative-display phase: editorial blocks in display order. */
  editorialBlocks?: EditorialBlock[];
  /** Creative-display phase: resolved complete-the-look products.
   *  Attached ONLY by the product-detail reads (getProductServer and
   *  GET /api/product/[id]) — list reads omit it to avoid N+1 queries. */
  completeLook?: CompleteLook;
  /** Creative-display phase: the product category's size guide.
   *  Attached ONLY by the product-detail reads (see completeLook). */
  sizeGuide?: SizeGuide | null;
  /** Fit Engine phase: cut type "slim" | "regular" | "oversize"
   *  (null/absent = regular). Rides on the product row. */
  fitType?: string | null;
  /** Fit Engine phase: "none" | "low" | "high" (null/absent = none). */
  fabricStretch?: string | null;
  /** Fit Engine phase: admin-entered garment measurements per size
   *  (flat chest/waist width + length, cm). Null/absent/empty = none
   *  entered — the fit engine falls back honestly at lower confidence. */
  garmentMeasurements?: import("@/lib/fit-engine").GarmentMeasurement[] | null;
  /** Fit-simple: "small" | "true" | "large" (null/absent = true). */
  fitDeviation?: string | null;
  /** Smart-admin: admin-approved SEO copy (null/absent = fallback). */
  seoTitle?: string | null;
  seoDescription?: string | null;
  /** Hardening: non-null = archived (hidden from storefront, admin
   *  list shows it with a restore action). Absent/null = live. */
  archivedAt?: string | null;
  /** Kids theme: age range in months (null/absent = unknown age). */
  ageMinMonths?: number | null;
  ageMaxMonths?: number | null;
  /** Kids facet: "girls" | "boys" | "unisex" (null/absent = unset). */
  gender?: string | null;
  /** Fit-simple: brand weight calibration, attached by product-detail
   *  reads only (null/absent = admin has not calibrated yet). */
  fitCalibration?: import("@/lib/fit-engine").BrandCalibrationEntry[] | null;
  /** Fit-simple: learned bias from real reviews/exchanges, attached
   *  by product-detail reads only. direction null = not enough data. */
  fitBias?: import("@/lib/fit-engine").FitBias | null;
  /** Reviews phase: approved-review summary, attached by list reads.
   *  Absent/null = no approved reviews yet — cards show NO stars. */
  ratingSummary?: { average: number; count: number; score: number } | null;
  /** Discovery-nav phase: REAL units sold (order items, cancelled/
   *  returned excluded), attached by shop/category list reads for the
   *  «الأكثر مبيعًا» sort. Absent = zero sales / not attached. */
  soldQuantity?: number;
  /** ZOMA scale: denormalized counters maintained on the product row
   *  (lib/catalog-counters-server.ts). Absent on pre-phase payloads. */
  displayPrice?: number | null;
  inStock?: boolean;
  soldCount?: number;
  ratingSum?: number;
  ratingCount?: number;
  ratingAvg?: number;
  ratingScore?: number;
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
  subtitle?: string | null;
  ctaLabel?: string | null;
  ctaHref?: string | null;
  sortOrder?: number;
  enabled?: boolean;
  showInHero?: boolean;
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
  /** Kids-demo repair: visible (non-archived) product count — kids/ZOMA
   *  themes hide categories with zero so empty adult categories never
   *  leak into a kids demo. Additive; absent on old payloads. */
  productCount?: number;
  /** First VALID product image of the category (never the billboard
   *  fallback) — kids tiles use this or a neutral placeholder. */
  productImageURL?: string | null;
  /** Creative-display phase: size-guide table, null when unset. */
  sizeGuide?: SizeGuide | null;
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
  /** Brands phase: assigned brand id ("" / absent = unbranded). */
  brandId?: string;
}
