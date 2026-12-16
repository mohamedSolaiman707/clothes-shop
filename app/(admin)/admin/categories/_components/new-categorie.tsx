"use client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import axios from "axios";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import SizeGuideEditor from "./size-guide-editor";
import { cleanSizeGuide } from "@/lib/creative-display";
import type { SizeGuide } from "@/types";

type initialState = {
  category: string;
  billboard: string;
  billboardId: string;
};

type Billboard = {
  id: string;
  billboard: string;
  imageURL: string;
};

const NewCategorie = () => {
  const router = useRouter();
  const paramas = useParams();
  const categoryId = paramas.categoryId as string;

  const initialState: initialState = {
    category: "",
    billboard: "",
    billboardId: "",
  };

  const [errors, setErrors] = useState<initialState>({
    category: "",
    billboard: "",
    billboardId: "",
  });

  const [formData, setFormData] = useState<initialState>(initialState);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [billboards, setBillboards] = useState<Billboard[]>([]);
  // Creative-display phase: size-guide table for this category. Kept
  // OUTSIDE formData so the raw category row loaded below (id, dates…)
  // never leaks it back uncleaned; the server cleans again on save.
  const [sizeGuide, setSizeGuide] = useState<SizeGuide | null>(null);

  useEffect(() => {
    // Clear the previous category immediately so navigating A -> B
    // never shows (or saves) A's values while B loads.
    setFormData({ category: "", billboard: "", billboardId: "" });
    setSizeGuide(null);
    if (categoryId) {
      axios
        .get(`/api/categories/edit/${categoryId}`)
        .then((response) => {
          const categoryData = response.data;

          setFormData(categoryData);
          setSizeGuide(cleanSizeGuide(categoryData?.sizeGuide));
        })
        .catch((error) => {
          console.error(error);
        });
    }
  }, [categoryId]);

  useEffect(() => {
    const fetchBillboards = async () => {
      try {
        const res = await axios.get("/api/billboards");
        const data = res.data;
        setBillboards(data);
      } catch (error) {
        console.error("Error getting categories", error);
      }
    };

    fetchBillboards();
  }, []);

  const submitHandler = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrors({
      category: "",
      billboard: "",
      billboardId: "",
    });

    if (
      !formData.category ||
      formData.category.length < 2 ||
      !formData.billboard ||
      formData.billboard.length < 4
    ) {
      setIsLoading(false);
      setErrors((prevErrors) => ({
        ...prevErrors,
        category:
          formData.category.length < 2
            ? "يجب أن يكون اسم التصنيف 3 أحرف على الأقل"
            : "",
        billboard:
          formData.billboard.length < 4
            ? "يجب أن يكون اسم اللوحة 4 أحرف على الأقل"
            : "",
      }));

      return;
    }

    setIsLoading(true);
    // Creative-display phase: send the size guide alongside the form
    // (server cleans it; an empty table stores no guide).
    const payload = { ...formData, sizeGuide };
    try {
      if (categoryId) {
        const res = await axios.put(
          `/api/categories/edit/${categoryId}`,
          payload
        );
        setIsLoading(false);
        toast.success("تم تعديل التصنيف بنجاح.");
        router.push("/admin/categories");
      } else {
        const res = await axios.post("/api/categories", payload);
        setIsLoading(false);
        toast.success("تم إنشاء التصنيف.");
        router.push("/admin/categories");
      }
    } catch (error) {
      toast.error("حدث خطأ.");
    }
  };

  return (
    <>
      <form onSubmit={submitHandler}>
        <div className="flex gap-4 max-md:flex-col">
          <div>
            <label htmlFor="category" className="font-semibold">
              الاسم
            </label>
            <Input
              value={formData.category}
              type="text"
              name="category"
              size={30}
              onChange={(e) =>
                setFormData({ ...formData, category: e.target.value })
              }
            />
            {errors.category && (
              <p className="text-red-500">{errors.category}</p>
            )}
          </div>
          <div>
            <label htmlFor="billboard" className="font-semibold">
              اختر لوحة إعلانية
            </label>
            <select
              className="flex h-10 w-64 max-md:w-full  rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              name="billboard"
              id="billboard"
              value={formData.billboard}
              required
              onChange={(e) =>
                setFormData({
                  ...formData,
                  billboard: e.target.value,
                  billboardId:
                    e.target.options[e.target.selectedIndex].getAttribute(
                      "data-billboard-id"
                    )!,
                })
              }
            >
              <option value="">اختر لوحة</option>
              {billboards.length > 0 &&
                billboards?.map((board) => {
                  return (
                    <option
                      key={board.id}
                      value={board.billboard}
                      data-billboard-id={board.id}
                    >
                      {board.billboard}
                    </option>
                  );
                })}
              {errors.billboard && (
                <p className="text-red-500">{errors.billboard}</p>
              )}
            </select>
          </div>
        </div>
        {/* Creative-display phase: per-category size-guide table. */}
        <SizeGuideEditor value={sizeGuide} onChange={setSizeGuide} />
        <Button
          disabled={isLoading}
          type="submit"
          className="mt-4 px-7 bg-green-600"
          variant="default"
        >
          {categoryId ? "تعديل" : "إنشاء"}
        </Button>
      </form>
    </>
  );
};

export default NewCategorie;
