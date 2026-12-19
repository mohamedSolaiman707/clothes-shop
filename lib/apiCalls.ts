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

export async function getAllProducts(): Promise<Product[]> {
  const res = await axios.get("/api/product/");
  return Array.isArray(res.data) ? res.data : [];
}
