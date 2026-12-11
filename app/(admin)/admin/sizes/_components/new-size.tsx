"use client";
import { useState, useEffect } from "react";
import axios from "axios";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { cleanSizeName, normalizeSizeName } from "@/lib/sizes";

type initialState = {
  sizes: string[];
  categoryId: string;
  newSize: string;
};

const NewSize = () => {
  const router = useRouter();

  const [formData, setFormData] = useState<initialState>({
    categoryId: "",
    sizes: [],
    newSize: "",
  });

  const [errors, setErrors] = useState({
    sizes: "",
  });
  const [availableCategories, setAvailableCategories] = useState([]);

  const addSize = () => {
    const display = cleanSizeName(formData.newSize);
    if (!display) return;
    // Sizes-admin phase: the same size cannot be queued twice in one
    // submission (the server also enforces this against the database).
    const alreadyQueued = formData.sizes.some(
      (size) => normalizeSizeName(size) === normalizeSizeName(display)
    );
    if (alreadyQueued) {
      toast.error(`المقاس «${display}» مضاف أصلًا في القائمة دي`);
      return;
    }
    setFormData((prevData) => ({
      ...prevData,
      sizes: [...prevData.sizes, display],
      newSize: "",
    }));
  };

  const submitHandler = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrors({
      sizes: "",
    });

    if (formData.sizes.length < 1) {
      setErrors((prevErrors) => ({
        ...prevErrors,
        sizes: formData.sizes.length < 2 ? "يجب إضافة مقاس واحد على الأقل" : "",
      }));

      return;
    }

    try {
      const res = await axios.post("/api/sizes", {
        categoryId: formData.categoryId,
        sizes: formData.sizes,
      });
      const { created = [], linked = [], skipped = [] } = res.data ?? {};
      const parts: string[] = [];
      if (created.length > 0) parts.push(`اتضاف ${created.join("، ")}`);
      if (linked.length > 0)
        parts.push(`اتربط بالتصنيف ${linked.join("، ")} (موجود أصلًا)`);
      if (skipped.length > 0)
        parts.push(`اتخطى ${skipped.join("، ")} (موجود أصلًا في التصنيف)`);
      toast.success(
        parts.length > 0
          ? `تمت إضافة المقاسات للتصنيف: ${parts.join("؛ ")}.`
          : "تمت إضافة المقاسات للتصنيف."
      );
      router.push("/admin/sizes");
    } catch (error) {
      console.error(error);
      const message = axios.isAxiosError(error)
        ? error.response?.data?.error
        : null;
      toast.error(
        typeof message === "string" && message ? message : "حدث خطأ."
      );
    }
  };

  useEffect(() => {
    const fetchCategories = async () => {
      try {
        const response = await axios.get("/api/categories");
        setAvailableCategories(response.data);
      } catch (error) {
        console.error(error);
      }
    };

    fetchCategories();
  }, []);

  return (
    <>
      <form onSubmit={submitHandler} className="max-w-md">
        <div className="mb-4">
          <label htmlFor="category" className="block text-sm font-semibold">
            اختر تصنيفًا
          </label>
          <select
            className="w-full h-10 border rounded-md bg-background px-3 py-2 text-sm"
            name="category"
            id="category"
            required
            value={formData.categoryId}
            onChange={(e) =>
              setFormData({ ...formData, categoryId: e.target.value })
            }
          >
            <option value="">اختر تصنيفًا</option>
            {availableCategories?.map((category: any) => (
              <option key={category.id} value={category.id}>
                {category.category}
              </option>
            ))}
          </select>
        </div>
        <div className="mb-4 ">
          <label htmlFor="sizes" className="block text-sm font-semibold">
            المقاسات
          </label>
          <div className="flex gap-2">
            <div>
              <input
                type="text"
                placeholder="أدخل مقاسًا"
                value={formData.newSize}
                onChange={(e) =>
                  setFormData({ ...formData, newSize: e.target.value })
                }
                className="w-full h-10 border rounded-md px-3"
              />
            </div>
            <div>
              <button
                type="button"
                onClick={addSize}
                className="bg-blue-500 text-white h-10 px-4 rounded"
              >
                إضافة مقاس
              </button>
            </div>
          </div>
          <div className="flex items-center flex-wrap mt-3 gap-2">
            {formData.sizes.map((size, index) => (
              <Button key={index}>{size}</Button>
            ))}
          </div>
          {errors.sizes && <p className="text-red-500">{errors.sizes}</p>}
        </div>
        <Button type="submit" className="w-full bg-green-600">
          إضافة المقاسات
        </Button>
      </form>
    </>
  );
};

export default NewSize;
