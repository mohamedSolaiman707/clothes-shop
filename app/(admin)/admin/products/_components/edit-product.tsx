"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { useParams, useRouter } from "next/navigation";
import EditForm from "./edit-form";
import AiModelPanel from "./ai-model-panel";
import CreativeDisplayPanel from "./creative-display-panel";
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
};
const EditProduct = () => {
  const params = useParams();
  const router = useRouter();
  const queryClient = useQueryClient();

  const { productId } = params;

  const { data, isLoading } = useQuery({
    queryKey: ["product"],
    queryFn: async () => {
      const { data } = await axios.get(`/api/product/edit/${productId}`);
      return data as createData;
    },
  });
  if (isLoading || !data) {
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
      <EditForm onSubmit={handleFormSubmit} data={data} />
      {/* AI model-photo phase: generate + approve on-model photos and
          spin frames for this product, below the edit form. */}
      <AiModelPanel
        productId={String(productId)}
        imageURLs={data.imageURLs ?? []}
        images={data.images}
        onApproved={() =>
          queryClient.invalidateQueries({ queryKey: ["product"] })
        }
      />
      {/* Creative-display phase: manual angle tagging, video, model
          note, complete-the-look and editorial blocks. Each section
          saves through its own route; onSaved refetches the product so
          the gallery above (and the form's image list) stay in sync. */}
      <CreativeDisplayPanel
        productId={String(productId)}
        imageURLs={data.imageURLs ?? []}
        images={data.images}
        colors={data.colors}
        videoUrl={data.videoUrl}
        modelInfo={data.modelInfo}
        completeLookIds={data.completeLookIds}
        editorialBlocks={data.editorialBlocks}
        onSaved={() =>
          queryClient.invalidateQueries({ queryKey: ["product"] })
        }
      />
    </div>
  );
};

export default EditProduct;
