// Admin sidebar active-item resolution (2026-12-28, Mo screenshot):
// «المنتجات» and «استيراد منتجات» both highlighted green as one
// merged block on the import page, because the old check marked an
// item active on any prefix match — /admin/products/import starts
// with /admin/products/ AND equals the import item's own href.
//
// Rule: exactly ONE item can be active — the LONGEST href that the
// pathname equals or nests under. So:
//   /admin/products/import   -> استيراد منتجات only
//   /admin/products/new      -> المنتجات (no nav item of its own)
//   /admin/products/<id>     -> المنتجات (edit page)
//   /admin/billboards/edit/1 -> اللوحات الإعلانية
//   /admin                   -> لوحة التحكم (exact only: every admin
//                               page nests under /admin, so a prefix
//                               match there would light it up always)
// A pathname under no nav item (or null, during first render)
// resolves to null — nothing highlighted rather than a wrong guess.

export function resolveActiveAdminHref(
  pathname: string | null | undefined,
  hrefs: readonly string[]
): string | null {
  if (!pathname) return null;
  const path =
    pathname.length > 1 && pathname.endsWith("/")
      ? pathname.slice(0, -1)
      : pathname;
  let best: string | null = null;
  for (const href of hrefs) {
    const matches =
      path === href ||
      // Nested pages highlight their section — except the admin
      // root, which is an ancestor of every admin route.
      (href !== "/admin" && path.startsWith(`${href}/`));
    if (matches && (best === null || href.length > best.length)) {
      best = href;
    }
  }
  return best;
}
