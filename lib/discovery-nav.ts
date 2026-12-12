// Discovery-nav phase: the two selling links («الأكثر مبيعًا» /
// «الأعلى تقييمًا») shared by the mobile drawer and the desktop
// header, so both surfaces always point at the same sorted shop and
// agree on what "active" means. Pure module — safe on the client.

export type DiscoveryRoute = {
  label: string;
  href: string;
  /** Value of the ?sort= param this link lands on. */
  sort: string;
};

export const DISCOVERY_ROUTES: DiscoveryRoute[] = [
  { label: "الأكثر مبيعًا", href: "/shop?sort=best-selling", sort: "best-selling" },
  { label: "الأعلى تقييمًا", href: "/shop?sort=top-rated", sort: "top-rated" },
];

/** A discovery link is active only on /shop carrying its own sort —
 *  plain /shop (or another sort) highlights «المتجر» instead, never
 *  both at once. */
export function isDiscoveryRouteActive(
  pathname: string,
  sortParam: string | null,
  route: DiscoveryRoute
): boolean {
  return pathname === "/shop" && sortParam === route.sort;
}

/** «المتجر» stays active on /shop and category pages, except when a
 *  discovery sort is selected (then that link owns the highlight). */
export function isShopRouteActive(
  pathname: string,
  sortParam: string | null
): boolean {
  if (pathname.startsWith("/shop/")) return true;
  if (pathname !== "/shop") return false;
  return !DISCOVERY_ROUTES.some((route) => route.sort === sortParam);
}
