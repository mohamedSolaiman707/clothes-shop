// Creative product-display phase (Part 1): pure logic shared by the
// admin panel, the admin API routes and the storefront data layer.
// No secrets, no Prisma, no S3 — safe to import from client components,
// and unit-checkable in plain node.
//
// The owner deferred paying for FASHN generation; he produces model
// photos manually (free credits elsewhere) and tags them by hand here.
// Manual tags write the exact same ProductImage fields/semantics as an
// API-approved frame (angle + spinOrder + isAiGenerated), so the
// existing spin viewer works unchanged.

import { aiAngleSpinOrder, isAiAngle, type AiAngle } from "./ai-model-shared";
import type { EditorialBlock, ProductImage, SizeGuide } from "@/types";

/** Max owner-picked «كمّل اللوك» products per product. */
export const COMPLETE_LOOK_MAX = 8;
/** Same-category suggestions shown when the owner picked nothing. */
export const COMPLETE_LOOK_FALLBACK_COUNT = 4;
/** Max editorial/story blocks per product. */
export const EDITORIAL_BLOCKS_MAX = 12;
export const MODEL_INFO_MAX_LENGTH = 300;

/** Product video limits (admin upload). 50MB keeps S3/egress sane for a
 *  short product clip; the panel tells the owner to keep it short. */
export const VIDEO_MAX_BYTES = 50 * 1024 * 1024;
export const VIDEO_EXTENSIONS = ["mp4", "webm", "mov"] as const;
const VIDEO_CONTENT_TYPES: Record<string, string> = {
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
};

/** Image limits for the new manual-tag / editorial uploads. (The older
 *  product-form upload path has no validation and is left untouched;
 *  these new routes validate properly and store the real content type.) */
export const CREATIVE_IMAGE_MAX_BYTES = 10 * 1024 * 1024;
export const CREATIVE_IMAGE_EXTENSIONS = ["jpg", "jpeg", "png", "webp"] as const;
const IMAGE_CONTENT_TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

function fileExtension(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot >= 0 ? name.slice(dot + 1).toLowerCase() : "";
}

export type UploadCheck =
  | { ok: true; extension: string; contentType: string }
  | { ok: false; error: string };

/**
 * Validate an uploaded product video by extension + size. The browser
 * mime type is only checked when present and specific (some browsers
 * send "" or application/octet-stream for .mov), so extension is the
 * authority and the stored ContentType is derived from it — never
 * trusted from the client.
 */
export function checkVideoUpload(file: {
  name: string;
  size: number;
  type?: string;
}): UploadCheck {
  const extension = fileExtension(file.name);
  if (!(VIDEO_EXTENSIONS as readonly string[]).includes(extension)) {
    return {
      ok: false,
      error: "صيغة الفيديو غير مدعومة — ارفع ملف MP4 أو WebM أو MOV",
    };
  }
  if (file.size <= 0) {
    return { ok: false, error: "ملف الفيديو فاضي، اختر ملف تاني" };
  }
  if (file.size > VIDEO_MAX_BYTES) {
    return {
      ok: false,
      error: "الفيديو أكبر من 50 ميجا — قصّره أو قلّل جودته وحاول تاني",
    };
  }
  const type = (file.type ?? "").toLowerCase();
  if (
    type &&
    type !== "application/octet-stream" &&
    !Object.values(VIDEO_CONTENT_TYPES).includes(type)
  ) {
    return {
      ok: false,
      error: "صيغة الفيديو غير مدعومة — ارفع ملف MP4 أو WebM أو MOV",
    };
  }
  return { ok: true, extension, contentType: VIDEO_CONTENT_TYPES[extension] };
}

/** Validate an uploaded creative-display image (angle frame / editorial). */
export function checkCreativeImageUpload(file: {
  name: string;
  size: number;
  type?: string;
}): UploadCheck {
  const extension = fileExtension(file.name);
  if (!(CREATIVE_IMAGE_EXTENSIONS as readonly string[]).includes(extension)) {
    return {
      ok: false,
      error: "صيغة الصورة غير مدعومة — ارفع صورة JPG أو PNG أو WebP",
    };
  }
  if (file.size <= 0) {
    return { ok: false, error: "ملف الصورة فاضي، اختر ملف تاني" };
  }
  if (file.size > CREATIVE_IMAGE_MAX_BYTES) {
    return { ok: false, error: "الصورة أكبر من 10 ميجا — صغّرها وحاول تاني" };
  }
  return { ok: true, extension, contentType: IMAGE_CONTENT_TYPES[extension] };
}

/**
 * Tag one gallery image as the spin frame for `angle`.
 *
 * One frame per angle: any OTHER image previously tagged with this
 * angle loses its angle/spinOrder (the image itself stays in the
 * gallery, and its isAiGenerated flag is kept — whether a photo was
 * AI-generated stays true even when it stops being the spin frame).
 * The target image gets angle + spinOrder + the owner's AI toggle,
 * exactly like an API-approved frame. Pure: returns a new array, or
 * null when the url is not in the gallery.
 */
export function applyAngleTag(
  images: ProductImage[],
  url: string,
  angle: AiAngle,
  isAiGenerated: boolean
): ProductImage[] | null {
  if (!images.some((img) => img.url === url)) return null;
  return images.map((img) => {
    if (img.url === url) {
      return {
        ...img,
        angle,
        spinOrder: aiAngleSpinOrder(angle),
        isAiGenerated,
      };
    }
    if (img.angle === angle) {
      return { ...img, angle: null, spinOrder: null };
    }
    return img;
  });
}

/**
 * Remove the spin-frame tag from one image without deleting it (and
 * without rewriting its isAiGenerated history). Optionally also correct
 * the AI flag when the owner says it was marked wrong. Pure; null when
 * the url is not in the gallery.
 */
export function removeAngleTag(
  images: ProductImage[],
  url: string,
  isAiGenerated?: boolean
): ProductImage[] | null {
  if (!images.some((img) => img.url === url)) return null;
  return images.map((img) =>
    img.url === url
      ? {
          ...img,
          angle: null,
          spinOrder: null,
          ...(isAiGenerated === undefined ? {} : { isAiGenerated }),
        }
      : img
  );
}

/** Current tagged spin frames, in spin order (one per angle). */
export function taggedFrames(images: ProductImage[]): ProductImage[] {
  const byAngle = new Map<string, ProductImage>();
  for (const img of images) {
    if (isAiAngle(img.angle) && !byAngle.has(img.angle)) {
      byAngle.set(img.angle, img);
    }
  }
  return Array.from(byAngle.values()).sort(
    (a, b) => aiAngleSpinOrder(a.angle) - aiAngleSpinOrder(b.angle)
  );
}

/** Clean a submitted modelInfo: trimmed, capped, empty -> null. */
export function cleanModelInfo(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().slice(0, MODEL_INFO_MAX_LENGTH);
  return trimmed ? trimmed : null;
}

/**
 * Clean submitted complete-look ids: strings only, deduped in submitted
 * order, self excluded, capped at COMPLETE_LOOK_MAX. Existence in the
 * DB is checked by the API route (this stays pure).
 */
export function cleanCompleteLookIds(
  value: unknown,
  selfId: string
): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const ids: string[] = [];
  for (const entry of value) {
    if (typeof entry !== "string") continue;
    const id = entry.trim();
    if (!id || id === selfId || seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
    if (ids.length >= COMPLETE_LOOK_MAX) break;
  }
  return ids;
}

/**
 * Clean submitted editorial blocks: capped count, trimmed/capped text,
 * imageUrl kept only when it is one of our stored S3 paths ("/products/…"
 * — the editorial upload route returns exactly that; external URLs are
 * dropped so the storefront never hotlinks a stranger's image), fully
 * empty blocks dropped, sortOrder rewritten from array order.
 */
export function cleanEditorialBlocks(value: unknown): EditorialBlock[] {
  if (!Array.isArray(value)) return [];
  const blocks: EditorialBlock[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object") continue;
    const raw = entry as Record<string, unknown>;
    const imageUrl =
      typeof raw.imageUrl === "string" &&
      raw.imageUrl.startsWith("/products/") &&
      !raw.imageUrl.includes("..")
        ? raw.imageUrl
        : null;
    const heading =
      typeof raw.heading === "string"
        ? raw.heading.trim().slice(0, 120) || null
        : null;
    const text =
      typeof raw.text === "string"
        ? raw.text.trim().slice(0, 2000) || null
        : null;
    if (!imageUrl && !heading && !text) continue;
    blocks.push({ imageUrl, heading, text, sortOrder: blocks.length });
    if (blocks.length >= EDITORIAL_BLOCKS_MAX) break;
  }
  return blocks;
}

/**
 * Clean a size guide (submitted by the admin, or read back from Json):
 * at least 2 named columns (size + one measurement) and at least one
 * row with a size label and a real measurement, otherwise null — an
 * empty/half-filled guide is stored and shown as NO guide rather than
 * as blank measurements. Cells are trimmed strings aligned to columns.
 */
export function cleanSizeGuide(value: unknown): SizeGuide | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  if (!Array.isArray(raw.columns) || !Array.isArray(raw.rows)) return null;
  const columns = raw.columns
    .map((c) => (typeof c === "string" ? c.trim().slice(0, 40) : ""))
    .slice(0, 8);
  while (columns.length > 0 && !columns[columns.length - 1]) columns.pop();
  if (columns.length < 2 || columns.some((c) => !c)) return null;

  const rows: string[][] = [];
  for (const entry of raw.rows) {
    if (!Array.isArray(entry)) continue;
    const row = columns.map((_, i) =>
      typeof entry[i] === "string"
        ? (entry[i] as string).trim().slice(0, 40)
        : typeof entry[i] === "number"
          ? String(entry[i])
          : ""
    );
    // A row counts only with a size label AND at least one measurement.
    if (!row[0] || row.slice(1).every((cell) => !cell)) continue;
    rows.push(row);
    if (rows.length >= 30) break;
  }
  if (rows.length === 0) return null;
  return { columns, rows };
}

/** In stock = some variant has stock; legacy products (no variants)
 *  count as available, matching productInStock in lib/seo.ts. */
export function productHasStock(product: {
  variants?: { stock?: number | null }[] | null;
}): boolean {
  const variants = product.variants ?? [];
  if (variants.length === 0) return true;
  return variants.some((v) => (v.stock ?? 0) > 0);
}

/**
 * Complete-the-look fallback selection: same-category candidates with
 * the product itself excluded, in-stock first (stable within each
 * group), capped at `limit`. Pure — unit-checked. The caller labels
 * the result isFallback so the storefront never presents suggestions
 * as an owner-curated look.
 */
export function selectCompleteLookFallback<
  T extends { id: string; variants?: { stock?: number | null }[] | null },
>(candidates: T[], selfId: string, limit = COMPLETE_LOOK_FALLBACK_COUNT): T[] {
  const others = candidates.filter((p) => p.id !== selfId);
  const inStock = others.filter((p) => productHasStock(p));
  const outOfStock = others.filter((p) => !productHasStock(p));
  return [...inStock, ...outOfStock].slice(0, Math.max(0, limit));
}
