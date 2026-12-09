import CategoryTile from "@/components/category-tile";
import Footer from "@/components/footer";
import HeroSlider from "@/components/hero-slider";
import TitleHeader from "@/components/title-header";
import Billboard from "@/components/ui/billboard";
import ProductCard from "@/components/ui/product-card";
import {
  getAllProducts,
  getBillboards,
  getCategories,
} from "@/lib/apiCalls";
import {
  Billboard as BillboardSlide,
  Category,
  Product,
} from "@/types";
import { Truck, Banknote, RefreshCcw } from "lucide-react";

// Design-fix: one shared section rhythm for the whole homepage —
// contained width, consistent side padding and vertical spacing, so no
// section renders edge-to-edge at poster scale again.
const sectionClass = "mx-auto max-w-7xl px-4";
const sectionPadClass = `${sectionClass} py-10 lg:py-14`;

// Design phase: bold features strip under the hero.
const FEATURES = [
  { icon: Truck, title: "شحن سريع", text: "توصيل لكل المحافظات لحد باب البيت" },
  {
    icon: Banknote,
    title: "دفع كاش أو أونلاين",
    text: "عند الاستلام أو بالبطاقة والمحافظ الإلكترونية",
  },
  { icon: RefreshCcw, title: "استبدال مقاس", text: "بدّل المقاس خلال 14 يوم بسهولة" },
];

const FeaturesStrip = () => (
  <div className={`${sectionClass} mt-8`}>
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
      {FEATURES.map(({ icon: Icon, title, text }) => (
        <div
          key={title}
          className="flex items-center gap-4 bg-ink text-paper border-2 border-ink px-5 py-4 shadow-hard-brand"
        >
          <Icon size={34} strokeWidth={2.2} className="text-brand shrink-0" />
          <div>
            <p className="font-black text-lg leading-tight">{title}</p>
            <p className="text-sm font-semibold text-paper/80">{text}</p>
          </div>
        </div>
      ))}
    </div>
  </div>
);

const HomePage = async () => {
  const category = await getCategories();
  const products = await getAllProducts();

  // Hero slider phase: slides come from the admin-managed billboards.
  // If the billboards API is unreachable or empty, the homepage falls
  // back to the previous static hero instead of breaking.
  const billboardRows = await getBillboards().catch(() => []);
  const slides: BillboardSlide[] = billboardRows.map((row) => ({
    id: row.id,
    label: row.billboard,
    imageURL: row.imageURL,
  }));

  const featuredProducts = products
    .filter((product: Product) => product.featured)
    .slice(0, 8);

  return (
    <>
      {slides.length > 0 ? (
        <HeroSlider slides={slides} />
      ) : (
        <div className={sectionClass}>
          <Billboard />
        </div>
      )}
      <FeaturesStrip />

      <section className={sectionPadClass}>
        <TitleHeader title="أهم التصنيفات" url="/shop" />
        <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 items-start">
          {category.slice(0, 6).map((cat: Category) => (
            <CategoryTile key={cat.id} category={cat} />
          ))}
        </div>
      </section>

      {featuredProducts.length > 0 && (
        <section className={sectionPadClass}>
          <TitleHeader title="منتجات مميزة" url="/featured" />
          <div className="mt-8 grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-6 items-start">
            {featuredProducts.map((product: Product) => (
              <ProductCard key={product.id} data={product} />
            ))}
          </div>
        </section>
      )}
      <Footer />
    </>
  );
};

export default HomePage;
