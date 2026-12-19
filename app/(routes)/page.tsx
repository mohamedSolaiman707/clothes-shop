import CategoryTile, { AllProductsTile } from "@/components/category-tile";
import Footer from "@/components/footer";
import HeroSlider from "@/components/hero-slider";
import Reveal from "@/components/reveal";
import TitleHeader from "@/components/title-header";
import BrandMarquee from "@/components/home/brand-marquee";
import EditorialBanner from "@/components/home/editorial-banner";
import LookbookStrip, {
  type LookbookItem,
} from "@/components/home/lookbook-strip";
import UpdatesCta from "@/components/home/updates-cta";
import WhyZayy from "@/components/home/why-zayy";
import ForYouSection from "@/components/home/for-you-section";
import Billboard from "@/components/ui/billboard";
import ProductCard from "@/components/ui/product-card";
import JsonLd from "@/components/json-ld";
import { STORE_DESCRIPTION, STORE_TAGLINE } from "@/lib/brand";
import { buildMetadata, organizationJsonLd, websiteJsonLd } from "@/lib/seo";
import {
  getAllProductsServer,
  getBillboardsServer,
  getCategoriesServer,
} from "@/lib/server-data";
import { getBestSellerProductIds } from "@/lib/home-data";
import {
  freshRailProducts,
  maxCatalogDiscountPercent,
  partitionSoldOutLast,
  shouldShowRepeatRail,
} from "@/lib/hardening";
import {
  getExchangeDaysServer,
  getShippingCoverageServer,
  getStoreThemeServer,
} from "@/lib/store-settings-server";
import {
  KidsGiftSection,
  KidsHeroPromise,
  KidsNewbornBundle,
  KidsTrustStrip,
} from "@/components/home/kids-home-sections";
import {
  isAdultCategoryProduct,
  productMatchesAgePreset,
  agePresetById,
  isKidsLikeTheme,
  visibleCategoriesForTheme,
} from "@/lib/kids-theme";
import {
  ZomaBranchSection,
  ZomaCategoryEntries,
  ZomaHero,
  ZomaTrustStrip,
} from "@/components/home/zoma-home-sections";
import {
  compareByRating,
  isTopRatedEligible,
  TOP_RATED_SECTION_MAX_PRODUCTS,
  TOP_RATED_SECTION_MIN_PRODUCTS,
} from "@/lib/reviews";
import { resolveImageUrl } from "@/lib/images";
import { toCardProducts, HOME_RAIL_LIMIT } from "@/lib/card-product";
import { Billboard as BillboardSlide, Category, Product } from "@/types";

// Design-fix: one shared section rhythm for the whole homepage —
// contained width, consistent side padding and vertical spacing, so no
// section renders edge-to-edge at poster scale again.
// SEO + speed phase: catalog reads go straight to Prisma
// (lib/server-data) instead of HTTP-calling our own API, and the
// page is force-dynamic so admin edits show on the next request.
export const revalidate = 60;

export async function generateMetadata() {
  const theme = await getStoreThemeServer();
  if (theme === "zoma") {
    return {
      ...buildMetadata({
        title: "ZOMA | New Baby..New Life",
        description:
          "ZOMA — كل احتياجاتك انتي والبيبي في مكان واحد، من حديثي الولادة لحد 3 سنين، والأسعار واضحة على كل قطعة.",
        path: "/",
      }),
      title: { absolute: "ZOMA | New Baby..New Life" },
    };
  }
  if (theme === "kids") {
    return {
      ...buildMetadata({
        title: "حضن الأم | ملابس أطفال وبيبي",
        description:
          "حضن الأم — ملابس أطفال وبيبي قطن ناعم، اختاري بالعمر والنوع ومقاس طفلك مرشح قبل ما تطلبي، شحن لكل المحافظات ودفع عند الاستلام.",
        path: "/",
      }),
      title: { absolute: "حضن الأم | ملابس أطفال وبيبي" },
    };
  }
  // ZOMA-only: absent/legacy values resolve to ZOMA above.
  return {
    ...buildMetadata({
      title: "ZOMA | New Baby..New Life",
      description: STORE_DESCRIPTION,
      path: "/",
    }),
    title: { absolute: "ZOMA | New Baby..New Life" },
  };
}

const sectionClass = "mx-auto max-w-7xl px-4";
const sectionPadClass = `${sectionClass} py-6 lg:py-14`;

const ProductGrid = ({ products }: { products: Product[] }) => { const cards = toCardProducts(products, HOME_RAIL_LIMIT); return (
  <div className="mt-4 grid grid-cols-2 items-start gap-2.5 lg:mt-8 lg:gap-6 sm:gap-6 md:grid-cols-3 lg:mt-8 xl:grid-cols-4">
    {cards.map((product, i) => (
      <Reveal key={product.id} delay={(i % 4) * 80} className="min-w-0">
        <ProductCard data={product} />
      </Reveal>
    ))}
  </div>
  );
};

// Homepage-wow phase: the homepage is now a full fashion-store front
// page — hero, categories, new arrivals, editorial campaign, brand
// marquee, best sellers (real order data, honest fallback), trust
// values, lookbook, updates CTA. Every section degrades gracefully on
// the store's current small catalog: empty sections hide, nothing is
// faked (no invented sales, reviews, or countdowns).
const HomePage = async () => {
  // All homepage data in parallel, straight from the database.
  // Hero slider phase: slides come from the admin-managed billboards;
  // if that read fails or is empty, the homepage falls back to the
  // previous static hero instead of breaking.
  const [
    allCategories,
    products,
    billboardRows,
    bestSellerIds,
    exchangeDays,
    shippingCoverage,
    storeTheme,
  ] = await Promise.all([
    getCategoriesServer(),
    getAllProductsServer(),
    getBillboardsServer().catch(() => []),
    getBestSellerProductIds(8),
    getExchangeDaysServer(),
    getShippingCoverageServer(),
    getStoreThemeServer(),
  ]);
  const isKidsTheme = isKidsLikeTheme(storeTheme);
  // ZOMA-only: adult-category products never surface on the homepage,
  // even while their DB rows remain.
  const visibleProducts = products.filter(
    (product) => !isAdultCategoryProduct(product)
  );
  // Kids-demo repair: kids/ZOMA hide zero-product (adult) categories.
  const category = visibleCategoriesForTheme(allCategories, storeTheme);
  const isZomaTheme = storeTheme === "zoma";
  const newbornPreset = agePresetById("newborn");
  const newbornProducts = newbornPreset
    ? partitionSoldOutLast(
        visibleProducts.filter((p) => productMatchesAgePreset(p, newbornPreset))
      ).slice(0, 8)
    : [];
  const slides: BillboardSlide[] = billboardRows.map((row) => ({
    id: row.id,
    label: row.billboard,
    imageURL: row.imageURL,
  }));

  // «وصل حديثًا»: newest first, sold-out partitioned last in every
  // homepage rail (buyable pieces lead; sold-out never headlines).
  const newArrivals = partitionSoldOutLast(
    [...visibleProducts].sort(
      (a, b) =>
        new Date(b.createdAt ?? 0).getTime() -
        new Date(a.createdAt ?? 0).getTime()
    )
  ).slice(0, 8);

  const featuredProducts = partitionSoldOutLast(
    visibleProducts.filter((product) => product.featured)
  ).slice(0, 8);

  // «الأكثر مبيعًا»: ranked by real order-item quantities. With fewer
  // than 4 distinct sold products the section is honestly labelled
  // «مختارات ZOMA» and shows featured products instead — never faked.
  const productById = new Map(visibleProducts.map((p) => [p.id, p]));
  const bestSellers = partitionSoldOutLast(
    bestSellerIds
      .map((id) => productById.get(id))
      .filter((p): p is Product => !!p)
  );
  const hasRealBestSellers = bestSellers.length >= 4;

  // Rail dedupe: a repeat rail shows only its FRESH products, and
  // hides entirely when it brings <4 distinct new pieces or is
  // mostly overlap with what is already above it — a small catalog
  // shows each product once, not the same grid under three headings.
  const newArrivalIds = new Set(newArrivals.map((p) => p.id));
  const picksSource = hasRealBestSellers ? bestSellers : featuredProducts;
  const showPicks = shouldShowRepeatRail(
    picksSource.map((p) => p.id),
    newArrivalIds
  );
  const picks = showPicks
    ? freshRailProducts(picksSource, newArrivalIds).slice(0, 8)
    : [];

  // Top-rated phase: «الأعلى تقييمًا» — Bayesian-weighted score from
  // APPROVED reviews only (lib/reviews.ts; eligibility minimum and
  // section cap are constants there). The section hides entirely
  // below TOP_RATED_SECTION_MIN_PRODUCTS eligible products — no empty
  // or fabricated section, same honesty as «مختارات ZOMA» — and shows
  // at most TOP_RATED_SECTION_MAX_PRODUCTS (10) however large the
  // catalog grows; the rest live behind «شوف الكل».
  // Rating summaries ride along on the catalog read above (one grouped
  // query in lib/server-data), so this costs no extra query: filter +
  // sort over the already-loaded catalog, then slice the cap.
  const topRatedAll = partitionSoldOutLast(
    products
      .filter((p) => isTopRatedEligible(p.ratingSummary))
      .sort((a, b) => compareByRating(a.ratingSummary, b.ratingSummary))
  ).slice(0, TOP_RATED_SECTION_MAX_PRODUCTS);
  const shownAboveIds = new Set<string>([
    ...Array.from(newArrivalIds),
    ...picks.map((p) => p.id),
  ]);
  const showTopRated =
    topRatedAll.length >= TOP_RATED_SECTION_MIN_PRODUCTS &&
    shouldShowRepeatRail(
      topRatedAll.map((p) => p.id),
      shownAboveIds
    );
  const topRated = showTopRated
    ? freshRailProducts(topRatedAll, shownAboveIds)
    : [];

  // Editorial campaign image: the store's own imagery only — a billboard
  // (preferring one that is not the hero's first slide), else a product.
  const editorialImage = resolveImageUrl(
    billboardRows[1]?.imageURL ??
      billboardRows[0]?.imageURL ??
      featuredProducts[0]?.imageURLs?.[0] ??
      visibleProducts[0]?.imageURLs?.[0]
  );

  // Lookbook («من الشارع»): ONE photo per product — the strip used to
  // show the same product twice (first + second image) on a small
  // catalog. Deduped by product id AND image URL; billboards fill.
  const lookbookItems: LookbookItem[] = [];
  const seenSrc = new Set<string>();
  const seenProductIds = new Set<string>();
  const pushLookbook = (raw: string | undefined, href: string, alt: string) => {
    const src = resolveImageUrl(raw);
    if (!src || seenSrc.has(src) || lookbookItems.length >= 10) return;
    seenSrc.add(src);
    lookbookItems.push({ src, href, alt });
  };
  for (const product of partitionSoldOutLast(visibleProducts)) {
    if (seenProductIds.has(product.id)) continue;
    seenProductIds.add(product.id);
    pushLookbook(product.imageURLs?.[0], `/product/${product.id}`, product.title);
  }
  for (const row of billboardRows) {
    pushLookbook(row.imageURL, "/shop", row.billboard);
  }

  return (
    <>
      {/* SEO: Organization + WebSite structured data (real contact
          info from lib/brand.ts, no invented ratings). */}
      {!isZomaTheme && (
        <>
          <JsonLd data={organizationJsonLd()} />
          <JsonLd data={websiteJsonLd()} />
        </>
      )}
      {isZomaTheme ? (
        <>
          <ZomaHero />
          <ZomaTrustStrip />
          <ZomaCategoryEntries />
        </>
      ) : isKidsTheme ? (
        <>
          <KidsHeroPromise />
          <KidsTrustStrip exchangeDays={exchangeDays} />
        </>
      ) : slides.length > 0 ? (
        <HeroSlider slides={slides} />
      ) : (
        <div className={sectionClass}>
          <Billboard />
        </div>
      )}

      {!isZomaTheme && category.length > 0 && (
        // Header-categories phase: no bottom padding on mobile — the
        // next section's top padding provides the rhythm, so no void
        // opens up before «وصل حديثًا». Desktop keeps the full rhythm.
        <section className={`${sectionClass} pt-8 pb-0 lg:py-14`}>
          <Reveal>
            <TitleHeader title="أهم التصنيفات" url="/shop" />
          </Reveal>
          {(() => {
            // Balance the grid for any category count: an odd count
            // orphans a cell in the mobile 2-column grid, so append a
            // «كل المنتجات» brand tile. With exactly 3 categories the
            // desktop 3-column row is already perfect, so the extra
            // tile is mobile-only there; desktop columns adapt for
            // counts of 2 and 4 instead of leaving a gap.
            const shown = category.slice(0, 6);
            const needsAllTile = shown.length % 2 === 1;
            const desktopTiles =
              shown.length + (needsAllTile && shown.length !== 3 ? 1 : 0);
            const lgColsClass =
              desktopTiles === 4
                ? "lg:grid-cols-4"
                : desktopTiles === 2
                  ? "lg:grid-cols-2"
                  : "lg:grid-cols-3";
            return (
              <div
                className={`mt-4 grid grid-cols-2 items-start gap-2.5 lg:mt-8 lg:gap-6 sm:gap-6 lg:mt-8 ${lgColsClass}`}
              >
                {shown.map((cat, i) => (
                  <Reveal key={cat.id} delay={(i % 3) * 80} className="min-w-0">
                    <CategoryTile category={cat} kidsMode={isKidsTheme} />
                  </Reveal>
                ))}
                {needsAllTile && (
                  <Reveal
                    delay={(shown.length % 3) * 80}
                    className={
                      shown.length === 3 ? "min-w-0 lg:hidden" : "min-w-0"
                    }
                  >
                    <AllProductsTile kidsMode={isKidsTheme} />
                  </Reveal>
                )}
              </div>
            );
          })()}
        </section>
      )}

      {isKidsTheme && <KidsNewbornBundle products={toCardProducts(newbornProducts, HOME_RAIL_LIMIT)} />}

      {/* Smart package 2: «على ذوقك» — renders only with real
          on-device taste signal; cold start leaves homepage as-is. */}
      <ForYouSection products={toCardProducts(visibleProducts, 24)} excludeProductIds={Array.from(newArrivalIds)} />

      {newArrivals.length > 0 && (
        <section className={sectionPadClass}>
          <Reveal>
            <TitleHeader title="وصل حديثًا" url="/shop" linkLabel="شوف الكل" />
          </Reveal>
          <ProductGrid products={newArrivals} />
        </section>
      )}

      {!isKidsTheme && (
        <>
          <Reveal>
            <EditorialBanner imageSrc={editorialImage} />
          </Reveal>
          <BrandMarquee />
        </>
      )}

      {picks.length > 0 && (
        <section className={sectionPadClass}>
          <Reveal>
            <TitleHeader
              title={hasRealBestSellers ? "الأكثر مبيعًا" : isZomaTheme ? "مختارات ZOMA" : "مختارات حضن الأم"}
              url={
                hasRealBestSellers ? "/shop?sort=best-selling" : "/featured"
              }
              linkLabel="شوف الكل"
            />
          </Reveal>
          <ProductGrid products={picks} />
        </section>
      )}

      {showTopRated && (
        <section className={sectionPadClass}>
          <Reveal>
            <TitleHeader
              title="الأعلى تقييمًا"
              url="/shop?sort=top-rated"
              linkLabel="شوف الكل"
            />
          </Reveal>
          <ProductGrid products={topRated} />
        </section>
      )}

      {isKidsTheme ? (
        <>
          <KidsGiftSection />
          {isZomaTheme && <ZomaBranchSection />}
        </>
      ) : (
        <>
          <WhyZayy
            exchangeDays={exchangeDays}
            shippingCoverageLabel={shippingCoverage.label}
            maxDiscountPercent={maxCatalogDiscountPercent(visibleProducts)}
          />
          <LookbookStrip items={lookbookItems} />
          <UpdatesCta />
        </>
      )}

      <Footer />
    </>
  );
};

export default HomePage;
