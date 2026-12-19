// ZOMA tracking-easy: orders placed/opened on THIS device, so the
// customer never has to remember an order number. Only the order
// number + its signed tracking token + date are kept locally — never
// phone, name, address or totals.
export const RECENT_ORDERS_STORAGE_KEY = "zoma-recent-orders-v1";
export const RECENT_ORDERS_MAX = 5;
const MAX_AGE_MS = 180 * 24 * 60 * 60 * 1000;

export interface RecentOrder {
  orderNumber: string;
  trackingToken: string | null;
  savedAt: string;
}

export function parseRecentOrders(raw: string | null, now = Date.now()): RecentOrder[] {
  try {
    const rows = JSON.parse(raw ?? "[]");
    if (!Array.isArray(rows)) return [];
    const seen = new Set<string>();
    return rows
      .filter(
        (r: any) =>
          r &&
          typeof r.orderNumber === "string" &&
          /^[A-Z]{4}-[A-Z0-9-]{3,32}$/i.test(r.orderNumber) &&
          typeof r.savedAt === "string" &&
          now - new Date(r.savedAt).getTime() < MAX_AGE_MS
      )
      .map((r: any) => ({
        orderNumber: r.orderNumber.toUpperCase(),
        trackingToken:
          typeof r.trackingToken === "string" && r.trackingToken.length <= 300
            ? r.trackingToken
            : null,
        savedAt: r.savedAt,
      }))
      .filter((r) => (seen.has(r.orderNumber) ? false : seen.add(r.orderNumber)))
      .slice(0, RECENT_ORDERS_MAX);
  } catch {
    return [];
  }
}

export function loadRecentOrders(): RecentOrder[] {
  try {
    return parseRecentOrders(localStorage.getItem(RECENT_ORDERS_STORAGE_KEY));
  } catch {
    return [];
  }
}

export function saveRecentOrder(order: {
  orderNumber: string;
  trackingToken?: string | null;
}): void {
  try {
    const next = [
      {
        orderNumber: order.orderNumber.toUpperCase(),
        trackingToken: order.trackingToken ?? null,
        savedAt: new Date().toISOString(),
      },
      ...loadRecentOrders().filter(
        (r) => r.orderNumber !== order.orderNumber.toUpperCase()
      ),
    ].slice(0, RECENT_ORDERS_MAX);
    localStorage.setItem(RECENT_ORDERS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage full/blocked: signed link / order+phone / WhatsApp still work.
  }
}

export function clearRecentOrders(): void {
  try {
    localStorage.removeItem(RECENT_ORDERS_STORAGE_KEY);
  } catch {}
}
