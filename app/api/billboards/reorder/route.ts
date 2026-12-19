import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin";
import { revalidateCatalog } from "@/lib/revalidate-catalog";

export async function POST(req: Request) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;
  try {
    const body = await req.json().catch(() => ({}));
    const ids = Array.isArray(body?.ids) ? body.ids.filter((x: unknown) => typeof x === "string").slice(0, 100) : [];
    if (!ids.length) return NextResponse.json({ error: "لا توجد شرائح للترتيب" }, { status: 400 });
    await Promise.all(ids.map((id: string, sortOrder: number) => db.billboard.update({ where: { id }, data: { sortOrder } })));
    revalidateCatalog();
    return NextResponse.json({ ok: true, count: ids.length });
  } catch {
    return NextResponse.json({ error: "تعذر حفظ الترتيب" }, { status: 500 });
  }
}
