import { Category, Product } from "@/types";
import { http as axios } from "@/lib/http";

// SEO + speed phase: CLIENT-side catalog reads only, with relative
// URLs (same origin — no NEXT_PUBLIC_API_URL round-trip to an
// absolute origin). Server components must NOT use this file: they
// read Prisma directly via lib/server-data.ts, which is what killed
// the ECONNREFUSED build noise and the blank loading states.
// Remaining consumers are browser components (mobile drawer,
// favorites page) that genuinely need data after mount.

export const getCategories = async (): Promise<Category[]> => {
  const res = await axios.get("/api/categories");
  return res.data;
};

/**
 * ZOMA scale: bounded cards for specific ids (favorites page).
 * The public product API is paginated/capped — there is no
 * download-the-whole-catalog call anymore.
 */
export async function getProductsByIds(ids: string[]): Promise<Product[]> {
  const clean = Array.from(new Set(ids.filter(Boolean))).slice(0, 100);
  if (clean.length === 0) return [];
  const res = await axios.get("/api/product", {
    params: { ids: clean.join(",") },
  });
  return Array.isArray(res.data?.items) ? res.data.items : [];
}
