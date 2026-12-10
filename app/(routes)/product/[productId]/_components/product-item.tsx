"use client";

import Gallery from "@/components/gallery/gallery";
import Info from "@/components/gallery/info";
import Container from "@/components/ui/container";
import ProductCard from "@/components/ui/product-card";
import { Category, type Product } from "@/types";
import { useQueries, useQuery } from "@tanstack/react-query";
import axios from "axios";
import { useParams } from "next/navigation";
import LoadingSkeleton from "./loading-skeleton";
import Link from "next/link";
import { getCategories } from "@/lib/apiCalls";
import { useEffect, useState } from "react";
import { DEFAULT_COLOR, colorOptionsFor } from "@/lib/variants";
import {
  filterImageUrlsForColor,
  normalizeProductImages,
} from "@/lib/images";

const ProductItem = () => {
  const [categories, setCategories] = useState([]);
  // Per-color images: the selected color lives here so the gallery and
  // the info panel (color picker) always share it.
  const [selectedColor, setSelectedColor] = useState<string>("");
  const { productId } = useParams();

  const [productQuery, relatedQuery] = useQueries({
    queries: [
      {
        queryKey: ["single product"],
        queryFn: async () =>
          await axios.get(`/api/product/${productId}`).then((res) => res.data),
      },
      {
        queryKey: ["related products"],
        queryFn: async () => {
          const response = await axios.get("/api/product/");
          return response.data;
        },
      },
    ],
  });

  const { isLoading, data } = useQuery({
    queryKey: ["product categories", productQuery],
    queryFn: async () => {
      const { data } = await axios.get(
        `/api/sizes/${productQuery.data.categoryId}`
      );
      const sortedData = data.sort((a: any, b: any) => {
        return a.name - b.name;
      });
      setCategories(sortedData);
      return data;
    },
    enabled: !!productQuery.data?.categoryId,
  });

  if (productQuery.isLoading || relatedQuery.isLoading) {
    return (
      <Container>
        <LoadingSkeleton />
      </Container>
    );
  }

  if (!productQuery.data || !relatedQuery.data) {
    return <Container>حدث خطأ ما!</Container>;
  }

  const filteredData: Product[] = relatedQuery?.data?.filter(
    (item: Product) => item.category === productQuery?.data?.category && productQuery.data.id !== item.id
  );

  const product = productQuery.data;
  const related = filteredData.slice(0, 4);

  // Per-color images: effective color = the shopper's choice when it is
  // one of this product's colors, else the first color (same default the
  // info panel uses). The gallery shows that color's images plus the
  // generic ones; legacy products have no tagged images, so they get the
  // full gallery exactly as before.
  const colorOptions = colorOptionsFor(product);
  const effectiveColor = colorOptions.includes(selectedColor)
    ? selectedColor
    : colorOptions[0] ?? DEFAULT_COLOR;
  const galleryImages = filterImageUrlsForColor(
    normalizeProductImages(product),
    effectiveColor
  );

  return (
    <div>
      <Container>
        <div className="px-4 py-6 sm:px-6 lg:px-16 lg:py-10">
          {/* Design phase: breadcrumb */}
          <nav
            aria-label="breadcrumb"
            className="flex flex-wrap items-center gap-x-2 gap-y-1 mb-5 text-xs font-bold sm:text-sm lg:mb-8"
          >
            <Link href="/" className="hover:text-brand">
              الرئيسية
            </Link>
            <span className="text-brand font-black">/</span>
            <Link href="/shop" className="hover:text-brand">
              المتجر
            </Link>
            <span className="text-brand font-black">/</span>
            <Link
              href={`/shop/${product?.category}`}
              className="hover:text-brand"
            >
              {product?.category}
            </Link>
            <span className="text-brand font-black">/</span>
            <span className="text-neutral-500">{product?.title}</span>
          </nav>

          <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-12">
            {/* Remounting on color change resets the gallery to the
                first image of the newly filtered set. */}
            <Gallery key={effectiveColor} images={galleryImages} />
            <div className="mt-6 sm:mt-12 lg:mt-0 lg:sticky lg:top-24">
              <Info
                data={product}
                categories={categories}
                availableSizes={product.productSizes}
                selectedColor={effectiveColor}
                onColorChange={setSelectedColor}
              />
            </div>
          </div>

          {/* Spacer so the sticky mobile add-to-cart bar never covers content */}
          <div className="h-16 lg:hidden" />

          {related.length > 0 && (
            <div className="mt-12 space-y-4 lg:mt-16 lg:space-y-6">
              <h3 className="font-black text-2xl lg:text-3xl">
                منتجات مشابهة
                <span className="mt-1.5 block h-1.5 w-12 bg-brand lg:mt-2 lg:w-16" />
              </h3>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-6">
                {related.map((item: Product) => {
                  return <ProductCard key={item.id} data={item} />;
                })}
              </div>
            </div>
          )}
        </div>
      </Container>
    </div>
  );
};

export default ProductItem;
