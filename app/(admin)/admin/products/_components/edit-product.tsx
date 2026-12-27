"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { useParams, useRouter } from "next/navigation";
import EditForm from "./edit-form";
import AiModelPanel from "./ai-model-panel";
import CreativeDisplayPanel from "./creative-display-panel";
import FitMeasurementsPanel from "./fit-measurements-panel";
import AutoCopyPanel from "./auto-copy-panel";
import Spinner from "@/components/Spinner";
import toast from "react-hot-toast";

export type SizeProduct = {
  sizeId: string;
  id: string;
};

export type createData = {
  title: string;
  description: string;
  price: number;
  id: string;
  imageURLs: string[];
  category: string;
  featured: boolean;
  productSizes?: SizeProduct[];
  categoryId: string;
  discount?: number;
  // Phase 1
  colors?: string[];
  variants?: import("@/types").ProductVariant[];
  // Per-color images phase: gallery images with color tags (absent on
  // products created before this phase — all images are generic then).
  images?: import("@/types").ProductImage[];
  // Creative-display phase (absent/null on older products).
  videoUrl?: string | null;
  modelInfo?: string | null;
  completeLookIds?: string[];
  editorialBlocks?: import("@/types").EditorialBlock[];
  // Fit Engine phase (absent/null on older products).
  fitType?: string | null;
  fabricStretch?: string | null;
  garmentMeasurements?: import("@/lib/fit-engine").GarmentMeasurement[] | null;
  fitDeviation?: string | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
  // Kids theme age range in months (absent/null = unknown).
  brandId?: string | null;
  ageMinMonths?: number | null;
  ageMaxMonths?: number | null;
  gender?: string | null;
};
const EditProduct = () => {
  const params = useParams();
  const router = useRouter();
  const queryClient = useQueryClient();

  const { productId } = params;

  // Admin-products-fix: the cache key MUST include productId. With a
  // constant ["product"] key, React Query served the previous product's
  // cached data on the next product's edit page (stale form/images
  // until a manual refresh).
  const { data, isLoading } = useQuery({
    queryKey: ["product", productId],
    queryFn: async () => {
      const { data } = await axios.get(`/api/product/edit/${productId}`);
      return data as createData;
    },
  });
  if (isLoading || !data || data.id !== productId) {
    return (
      <div>
        <Spinner />
      </div>
    );
  }

  if (!data) {
    return <div>المنتج غير موجود</div>;
  }

  const handleFormSubmit = async (formData: FormData) => {
    try {
      const res = await axios.put(`/api/product/edit/${productId}`, formData);
      toast.success("تم تعديل المنتج بنجاح");
      router.push("/admin/products");
    } catch (error) {
      toast.error("حدث خطأ ما");
    }
  };

  return (
    <div className="flex flex-col items-center max-md:items-start">
      {/* key remounts the form + panels per product so every piece of
          local state (images, colors, variant rows, AI/editorial
          drafts) starts from THIS product, never the previous one. */}
      <EditForm
        key={`${String(productId)}-${data.description?.length ?? 0}-${data.seoTitle ?? ""}`}
        onSubmit={handleFormSubmit}
        data={data}
      />
      {/* AI model-photo phase: generate + approve on-model photos and
          spin frames for this product, below the edit form. */}
      <AiModelPanel
        key={`ai-${String(productId)}`}
        productId={String(productId)}
        imageURLs={data.imageURLs ?? []}
        images={data.images}
        onApproved={() =>
          queryClient.invalidateQueries({ queryKey: ["product", productId] })
        }
      />
      {/* Creative-display phase: manual angle tagging, video, model
          note, complete-the-look and editorial blocks. Each section
          saves through its own route; onSaved refetches the product so
          the gallery above (and the form's image list) stay in sync. */}
      <CreativeDisplayPanel
        key={`creative-${String(productId)}`}
        productId={String(productId)}
        imageURLs={data.imageURLs ?? []}
        images={data.images}
        colors={data.colors}
        videoUrl={data.videoUrl}
        modelInfo={data.modelInfo}
        completeLookIds={data.completeLookIds}
        editorialBlocks={data.editorialBlocks}
        onSaved={() =>
          queryClient.invalidateQueries({ queryKey: ["product", productId] })
        }
      />
      {/* Fit Engine phase: cut type, fabric stretch and real garment
          measurements per size for «مساعد المقاس». Keyed per product
          like the other panels so drafts never leak between products. */}
      <FitMeasurementsPanel
        key={`fit-${String(productId)}`}
        productId={String(productId)}
        sizes={Array.from(
          new Set(
            [
              ...(data.variants ?? []).map((v) => v.size?.name ?? ""),
              ...(data.productSizes ?? []).map(
                (ps) => (ps as { name?: string | null }).name ?? ""
              ),
            ]
              .map((name) => name.trim())
              .filter(Boolean)
          )
        )}
        fitType={data.fitType}
        fabricStretch={data.fabricStretch}
        fitDeviation={data.fitDeviation}
        garmentMeasurements={data.garmentMeasurements}
        ageMinMonths={data.ageMinMonths}
        ageMaxMonths={data.ageMaxMonths}
        gender={data.gender}
        onSaved={() =>
          queryClient.invalidateQueries({ queryKey: ["product", productId] })
        }
      />
      {/* Smart-admin: fact-only auto copy, admin approves per field. */}
      <AutoCopyPanel
        key={`copy-${String(productId)}`}
        productId={String(productId)}
        title={data.title}
        category={data.category}
        colors={data.colors}
        sizes={Array.from(
          new Set(
            (data.variants ?? [])
              .map((v) => v.size?.name ?? "")
              .map((n) => n.trim())
              .filter(Boolean)
          )
        )}
        price={data.price}
        description={data.description}
        seoTitle={data.seoTitle}
        seoDescription={data.seoDescription}
        fitType={data.fitType}
        fabricStretch={data.fabricStretch}
        fitDeviation={data.fitDeviation}
        onSaved={() =>
          queryClient.invalidateQueries({ queryKey: ["product", productId] })
        }
      />
    </div>
  );
};

export default EditProduct;
