import { type Metadata } from "next";
import ProductItem from "./_components/product-item";
import { getProduct } from "@/lib/apiCalls";
import Footer from "@/components/footer";
import { siteConfig } from "@/config/site";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ productId: string }>;
}): Promise<Metadata> {
  const { productId } = await params;
  const getProducts = await getProduct(productId);

  if (!getProducts)
    return {
      title: siteConfig.name,
      description: siteConfig.description,
    };

  return {
    title: `${getProducts.title} | ${siteConfig.name}`,
    description: getProducts.description,
  };
}

const ProductPage = ({
  params,
}: {
  params: Promise<{ productId: string }>;
}) => {
  return (
    <div>
      <ProductItem />
      <Footer />
    </div>
  );
};

export default ProductPage;
