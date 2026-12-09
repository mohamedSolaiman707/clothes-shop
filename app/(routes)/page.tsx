import CarouselFeatured from "@/components/CarouselFeatured";
import { CarouselSpacing } from "@/components/CarouselSpacing";
import Footer from "@/components/footer";
import TitleHeader from "@/components/title-header";
import Billboard from "@/components/ui/billboard";
import Container from "@/components/ui/container";
import { getAllProducts, getCategories } from "@/lib/apiCalls";
import { Product } from "@/types";
import { Truck, Banknote, RefreshCcw } from "lucide-react";

// Design phase: bold features strip under the hero.
const FEATURES = [
  { icon: Truck, title: "شحن سريع", text: "توصيل لكل المحافظات لحد باب البيت" },
  { icon: Banknote, title: "دفع عند الاستلام", text: "ادفع كاش لما طلبك يوصلك" },
  { icon: RefreshCcw, title: "استبدال مقاس", text: "بدّل المقاس خلال 14 يوم بسهولة" },
];

const FeaturesStrip = () => (
  <Container>
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 px-4 sm:px-6 lg:px-8 mt-8">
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
  </Container>
);

const HomePage = async () => {
  const category = await getCategories();
  const products = await getAllProducts();

  const featuredProducts = products.filter(
    (product: Product) => product.featured
  );

  return (
    <>
      <Container>
        <Billboard />
      </Container>
      <FeaturesStrip />
      <TitleHeader title="أهم التصنيفات" url="/shop" />
      <CarouselSpacing data={category} />
      <div className="mb-24">
        <TitleHeader title="منتجات مميزة" url="/featured" />
        {featuredProducts.length > 0 && (
          <CarouselFeatured data={featuredProducts} />
        )}
      </div>
      <Footer />
    </>
  );
};

export default HomePage;
