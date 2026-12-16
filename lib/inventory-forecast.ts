// Smart-admin phase: pure inventory forecast («المخزون الذكي»).
// Velocity comes ONLY from real confirmed order items fed in by
// lib/smart-admin-server.ts (preparing/shipped/delivered + legacy
// status-less rows; cancelled/returned/pending never count — the
// same sales definition as analytics/best-selling). Nothing here
// invents a sale: no sales in 30 days = «راكد» or «بيانات قليلة»,
// never a fabricated reorder urgency.

export interface ForecastSettings {
  /** Days the factory/supplier takes to deliver. Default 7. */
  leadTimeDays: number;
  /** Days of stock a reorder should cover. Default 30. */
  coverDays: number;
}

export const DEFAULT_FORECAST_SETTINGS: ForecastSettings = {
  leadTimeDays: 7,
  coverDays: 30,
};

export function validateForecastSettings(input: unknown):
  | { ok: true; settings: ForecastSettings }
  | { ok: false; error: string } {
  const body = (input ?? {}) as Record<string, unknown>;
  const lead = Number(body.leadTimeDays);
  const cover = Number(body.coverDays);
  if (!Number.isFinite(lead) || lead < 1 || lead > 90) {
    return { ok: false, error: "مدة التوريد لازم تكون من يوم لـ 90 يوم" };
  }
  if (!Number.isFinite(cover) || cover < 7 || cover > 180) {
    return { ok: false, error: "مدة التغطية لازم تكون من أسبوع لـ 180 يوم" };
  }
  return {
    ok: true,
    settings: { leadTimeDays: Math.round(lead), coverDays: Math.round(cover) },
  };
}

export function parseForecastSettings(raw: string | null | undefined): ForecastSettings {
  if (!raw) return { ...DEFAULT_FORECAST_SETTINGS };
  try {
    const checked = validateForecastSettings(JSON.parse(raw));
    return checked.ok ? checked.settings : { ...DEFAULT_FORECAST_SETTINGS };
  } catch {
    return { ...DEFAULT_FORECAST_SETTINGS };
  }
}

export interface SaleLine {
  productId: string;
  variantId?: string | null;
  size?: string | null;
  color?: string | null;
  quantity: number;
  /** Days ago the order was placed (0 = today). */
  daysAgo: number;
}

export interface VariantStock {
  variantId?: string;
  size: string;
  color: string;
  stock: number;
}

export type ForecastState =
  | "order_now" // اطلب دلوقتي
  | "order_soon" // اطلب خلال X يوم
  | "ok" // تمام
  | "stagnant" // راكد
  | "sold_out_selling"; // خلص وبيتباع

export const FORECAST_STATE_LABELS: Record<ForecastState, string> = {
  order_now: "اطلب دلوقتي",
  order_soon: "اطلب قريب",
  ok: "تمام",
  stagnant: "راكد",
  sold_out_selling: "خلص وبيتباع",
};

export interface SizeForecast {
  size: string;
  stock: number;
  sold30: number;
  daysLeft: number | null;
  suggestedQty: number;
}

export interface ProductForecast {
  productId: string;
  title: string;
  stock: number;
  sold7: number;
  sold14: number;
  sold30: number;
  /** Units/day, weighted toward recent windows. */
  dailyVelocity: number;
  daysLeft: number | null;
  state: ForecastState;
  /** Days until the reorder point is hit (order_soon only). */
  orderWithinDays: number | null;
  suggestedQty: number;
  lowData: boolean;
  sizes: SizeForecast[];
  note: string;
}

const roundQty = (n: number) => Math.max(0, Math.ceil(n));

/**
 * Weighted daily velocity: 7d window counts most (recent trend),
 * 30d window stabilises. A product that sold 30 in 30 days but 0 in
 * the last week is slowing down and the velocity says so.
 */
export function dailyVelocity(sold7: number, sold14: number, sold30: number): number {
  if (sold30 <= 0) return 0;
  return 0.5 * (sold7 / 7) + 0.3 * (sold14 / 14) + 0.2 * (sold30 / 30);
}

export function forecastProduct(args: {
  productId: string;
  title: string;
  variants: VariantStock[];
  sales: SaleLine[];
  settings: ForecastSettings;
}): ProductForecast {
  const { settings } = args;
  const stock = args.variants.reduce((s, v) => s + Math.max(0, v.stock), 0);
  const inWindow = (days: number) =>
    args.sales
      .filter((l) => l.daysAgo < days)
      .reduce((s, l) => s + Math.max(0, l.quantity), 0);
  const sold7 = inWindow(7);
  const sold14 = inWindow(14);
  const sold30 = inWindow(30);
  const velocity = dailyVelocity(sold7, sold14, sold30);
  const lowData = sold30 < 5;
  const daysLeft = velocity > 0 ? stock / velocity : null;
  const safetyDays = Math.max(2, Math.ceil(settings.leadTimeDays * 0.5));
  const reorderHorizon = settings.leadTimeDays + safetyDays;

  // Per-size breakdown: which sizes run out first.
  const sizeMap = new Map<string, SizeForecast & { sold7: number }>();
  for (const v of args.variants) {
    const key = v.size || "—";
    const row = sizeMap.get(key) ?? {
      size: key, stock: 0, sold30: 0, sold7: 0, daysLeft: null, suggestedQty: 0,
    };
    row.stock += Math.max(0, v.stock);
    sizeMap.set(key, row);
  }
  for (const line of args.sales) {
    const key = (line.size ?? "").trim() || "—";
    const row = sizeMap.get(key);
    if (!row) continue;
    if (line.daysAgo < 30) row.sold30 += Math.max(0, line.quantity);
    if (line.daysAgo < 7) row.sold7 += Math.max(0, line.quantity);
  }
  const sizes: SizeForecast[] = Array.from(sizeMap.values())
    .map((row) => {
      const v = dailyVelocity(row.sold7, row.sold30, row.sold30);
      const dl = v > 0 ? row.stock / v : null;
      const need = v * (settings.coverDays + settings.leadTimeDays) - row.stock;
      return {
        size: row.size,
        stock: row.stock,
        sold30: row.sold30,
        daysLeft: dl === null ? null : Math.floor(dl),
        suggestedQty: v > 0 ? roundQty(need) : 0,
      };
    })
    .sort((a, b) => (a.daysLeft ?? 9999) - (b.daysLeft ?? 9999));

  let state: ForecastState;
  let orderWithinDays: number | null = null;
  let note: string;
  if (stock <= 0 && sold30 > 0) {
    state = "sold_out_selling";
    note = `خلص من المخزون ولسه بيتباع (${sold30} قطعة في آخر 30 يوم). اطلب فورًا.`;
  } else if (sold30 === 0) {
    state = stock > 0 ? "stagnant" : "ok";
    note =
      stock > 0
        ? "مفيش مبيعات في آخر 30 يوم والمخزون واقف. فكر في خصم أو تصوير جديد قبل ما تطلب تاني."
        : "مفيش مخزون ومفيش مبيعات حديثة.";
  } else if (daysLeft !== null && daysLeft <= reorderHorizon) {
    state = "order_now";
    note = `المخزون يكفي حوالي ${Math.floor(daysLeft)} يوم، والتوريد بياخد ${settings.leadTimeDays} يوم. اطلب دلوقتي عشان ما يخلصش.`;
  } else if (daysLeft !== null && daysLeft <= reorderHorizon + 14) {
    state = "order_soon";
    orderWithinDays = Math.max(1, Math.floor(daysLeft - reorderHorizon));
    note = `المخزون يكفي حوالي ${Math.floor(daysLeft)} يوم. اطلب خلال ${orderWithinDays} يوم بالكتير.`;
  } else {
    state = "ok";
    note =
      daysLeft !== null
        ? `المخزون يكفي حوالي ${Math.floor(daysLeft)} يوم بمعدل البيع الحالي.`
        : "المخزون كفاية حاليًا.";
  }
  if (lowData && sold30 > 0) {
    note += " (بيانات قليلة — الرقم تقريبي لحد ما المبيعات تكتر.)";
  }

  const suggestedQty =
    velocity > 0 && state !== "ok" && state !== "stagnant"
      ? roundQty(velocity * (settings.coverDays + settings.leadTimeDays) - stock)
      : 0;

  return {
    productId: args.productId,
    title: args.title,
    stock,
    sold7,
    sold14,
    sold30,
    dailyVelocity: Math.round(velocity * 100) / 100,
    daysLeft: daysLeft === null ? null : Math.floor(daysLeft),
    state,
    orderWithinDays,
    suggestedQty,
    lowData,
    sizes,
    note,
  };
}

const STATE_ORDER: Record<ForecastState, number> = {
  sold_out_selling: 0,
  order_now: 1,
  order_soon: 2,
  stagnant: 3,
  ok: 4,
};

export function sortForecasts(rows: ProductForecast[]): ProductForecast[] {
  return [...rows].sort(
    (a, b) =>
      STATE_ORDER[a.state] - STATE_ORDER[b.state] ||
      (a.daysLeft ?? 9999) - (b.daysLeft ?? 9999)
  );
}

export function isUrgent(f: ProductForecast): boolean {
  return f.state === "order_now" || f.state === "sold_out_selling";
}

/** WhatsApp-ready reorder text for the factory/supplier. */
export function reorderWhatsAppText(rows: ProductForecast[]): string {
  const urgent = rows.filter((r) => r.suggestedQty > 0);
  if (urgent.length === 0) return "مفيش طلبية إعادة طلب دلوقتي — المخزون تمام.";
  const lines = ["طلبية إعادة طلب:", ""];
  for (const r of urgent) {
    lines.push(`• ${r.title} — ${r.suggestedQty} قطعة`);
    const sizeParts = r.sizes
      .filter((s) => s.suggestedQty > 0)
      .map((s) => `${s.size}: ${s.suggestedQty}`);
    if (sizeParts.length > 0) lines.push(`  المقاسات: ${sizeParts.join("، ")}`);
  }
  return lines.join("\n");
}

/** CSV (Excel-safe, Arabic headers) of the reorder list. */
export function reorderCsv(rows: ProductForecast[]): string {
  // Hardening: string cells get CSV formula-injection escaping
  // (leading = + - @ prefixed with '; same rule as
  // lib/hardening.ts escapeCsvFormula, inlined to keep this pure
  // module dependency-free for its unit checks).
  const esc = (v: string | number) =>
    `"${(typeof v === "string" && /^\s*[=+\-@]/.test(v) ? `'${v}` : String(v)).replace(/"/g, '""')}"`;
  const head = ["المنتج", "الحالة", "المخزون", "مبيعات 30 يوم", "يكفي (يوم)", "الكمية المقترحة", "توزيع المقاسات"];
  const body = rows
    .filter((r) => r.state !== "ok")
    .map((r) =>
      [
        r.title,
        FORECAST_STATE_LABELS[r.state],
        r.stock,
        r.sold30,
        r.daysLeft ?? "—",
        r.suggestedQty,
        r.sizes.filter((s) => s.suggestedQty > 0).map((s) => `${s.size}:${s.suggestedQty}`).join(" "),
      ]
        .map(esc)
        .join(",")
    );
  return "\uFEFF" + [head.map(esc).join(","), ...body].join("\n");
}
