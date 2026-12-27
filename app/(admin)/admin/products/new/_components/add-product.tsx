"use client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { RequestData, SelectedSize, VariantInput } from "@/types";
import { DEFAULT_COLOR, variantKey } from "@/lib/variants";
import axios from "axios";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { compressImageFiles } from "@/lib/compress-image";

type Category = {
  id: string;
  name: string;
  billboard: string;
  category: string;
};

type initialState = {
  title: string;
  description: string;
  price: string;
  category: string;
  files: File[];
  isFeatured: boolean;
  categoryId: string;
  brandId: string;
  sizes: SelectedSize[];
  discount?: string;
};

type VariantRow = { stock: string; price: string; sku: string };

const AddProduct = () => {
  const router = useRouter();
  const [selectedSizes, setSelectedSizes] = useState<SelectedSize[]>([]);
  // Phase 1: colors + per-combination (stock / price / SKU) rows.
  const [colors, setColors] = useState<string[]>([]);
  const [newColor, setNewColor] = useState("");
  const [variantRows, setVariantRows] = useState<Record<string, VariantRow>>(
    {}
  );

  const initialState = {
    title: "",
    description: "",
    price: "",
    category: "",
    categoryId: "",
    brandId: "",
    files: [],
    isFeatured: false,
    sizes: selectedSizes,
    discount: "",
  };

  const [category, setCategory] = useState<Category[]>([]);
  // Brands phase: brand list for the optional brand select.
  const [brands, setBrands] = useState<{ id: string; name: string }[]>([]);
  useEffect(() => {
    axios
      .get("/api/brands?view=admin")
      .then((res) => setBrands(res.data ?? []))
      .catch(() => setBrands([]));
  }, []);
  const [isLoading, setIsLoading] = useState(false);
  const [dataForm, setDataForm] = useState<initialState>(initialState);
  const [imagePreviews, setImagePreviews] = useState<string[]>([]);
  // Per-color images: one color tag per selected file, aligned by index
  // with dataForm.files / imagePreviews (null = generic image).
  const [imageColors, setImageColors] = useState<(string | null)[]>([]);

  const [availableSizes, setAvailableSizes] = useState([]);
  const [errors, setErrors] = useState({
    title: "",
    description: "",
    price: "",
    files: "",
    category: "",
  });

  useEffect(() => {
    const fetchCategories = async () => {
      try {
        const resCategory = await axios.get("/api/categories");
        const data = resCategory.data;
        setCategory(data);
      } catch (error) {
        console.error("Error getting categories", error);
      }
    };

    fetchCategories();
  }, []);

  useEffect(() => {
    const fetchSizesForCategory = async () => {
      try {
        const response = await axios.get(`/api/sizes/${dataForm.categoryId}`);

        setAvailableSizes(response.data);
      } catch (error) {
        console.error("Error fetching sizes for category:", error);
      }
    };

    if (dataForm.categoryId) {
      fetchSizesForCategory();
    }
  }, [dataForm.categoryId]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    // Perf phase 1: web-size photos before upload (original on failure).
    const selectedFiles = await compressImageFiles(
      Array.from(e.target.files ?? [])
    );
    setDataForm((prevData) => ({
      ...prevData,
      files: [...prevData.files, ...selectedFiles],
    }));

    if (selectedFiles.length > 0) {
      const imagePreviews: string[] = selectedFiles.map(
        (file) => URL.createObjectURL(file) as string
      );
      setImagePreviews((prev) => [...prev, ...imagePreviews]);
      setImageColors((prev) => [
        ...prev,
        ...selectedFiles.map(() => null),
      ]);
    }
  };

  const setImageColor = (index: number, value: string) => {
    setImageColors((prev) =>
      prev.map((c, i) => (i === index ? (value === "" ? null : value) : c))
    );
  };

  const handleCheckboxChange = (isChecked: boolean) => {
    setDataForm((prevData) => ({ ...prevData, isFeatured: isChecked }));
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsLoading(true);
    setErrors({
      title: "",
      description: "",
      price: "",
      files: "",
      category: "",
    });

    if (
      !dataForm.title ||
      dataForm.title.length < 4 ||
      !dataForm.description ||
      dataForm.description.length < 4 ||
      !dataForm.price ||
      dataForm.files.length === 0 ||
      !dataForm.category
    ) {
      setIsLoading(false);
      setErrors((prevErrors) => ({
        ...prevErrors,
        title:
          dataForm.title.length < 4
            ? "يجب أن يكون اسم المنتج 4 أحرف على الأقل"
            : "",
        description:
          dataForm.description.length < 4
            ? "يجب أن يكون وصف المنتج 4 أحرف على الأقل"
            : "",
        price: !dataForm.price ? "من فضلك أدخل السعر" : "",
        files:
          dataForm.files.length === 0 ? "من فضلك اختر صورة واحدة على الأقل" : "",
        category: !dataForm.category ? "من فضلك اختر التصنيف" : "",
      }));

      return;
    }

    const convPrice = +dataForm.price;

    // Phase 1: build the (color x size) combinations from the table.
    // With no colors entered, combinations are generated under one
    // implicit default color so a sizes-only product still gets stock.
    const effectiveColors = colors.length > 0 ? colors : [DEFAULT_COLOR];
    const variants: VariantInput[] = [];
    for (const colorName of effectiveColors) {
      for (const size of selectedSizes) {
        const row = variantRows[variantKey(colorName, size.id)] ?? {
          stock: "0",
          price: "",
          sku: "",
        };
        const stockNum = parseInt(row.stock, 10);
        variants.push({
          color: colorName,
          sizeId: size.id,
          sizeName: size.name,
          sku: row.sku.trim() || undefined,
          price: row.price.trim() === "" ? undefined : Number(row.price),
          stock: Number.isNaN(stockNum) || stockNum < 0 ? 0 : stockNum,
        });
      }
    }

    const requestData: RequestData = {
      title: dataForm.title,
      description: dataForm.description,
      price: convPrice,
      files: dataForm.files,
      featured: dataForm.isFeatured,
      category: dataForm.category,
      sizes: selectedSizes,
      categoryId: dataForm.categoryId,
      colors,
      variants,
      imageColors,
      brandId: dataForm.brandId || undefined,
    };

    if (dataForm.discount !== undefined) {
      requestData.discount = +dataForm.discount;
    }

    const formData = new FormData();

    Array.from(dataForm.files).forEach((file) => {
      formData.append("files", file);
    });

    formData.append("requestData", JSON.stringify(requestData));

    try {
      const res = await axios.post("/api/product", formData, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      });
      toast.success("تم إنشاء المنتج بنجاح");

      router.push("/admin/products");
      setIsLoading(false);
      setImagePreviews([]);
      setImageColors([]);
    } catch (error) {
      setIsLoading(false);
      toast.error("حدث خطأ ما!");
    }
  };

  const handleSizeClick = (sizeId: string, sizeName: string) => {
    if (!selectedSizes.some((size) => size.id === sizeId)) {
      setSelectedSizes((prevSelected) => [
        ...prevSelected,
        { id: sizeId, name: sizeName },
      ]);
    } else {
      setSelectedSizes((prevSelected) =>
        prevSelected.filter((size) => size.id !== sizeId)
      );
    }
  };

  // Phase 1: color list helpers.
  const handleAddColor = () => {
    const value = newColor.trim();
    if (!value) return;
    if (!colors.some((c) => c.toLowerCase() === value.toLowerCase())) {
      setColors((prev) => [...prev, value]);
    }
    setNewColor("");
  };

  const handleRemoveColor = (value: string) => {
    setColors((prev) => prev.filter((c) => c !== value));
  };

  const setVariantRow = (
    colorName: string,
    sizeId: string,
    patch: Partial<VariantRow>
  ) => {
    const key = variantKey(colorName, sizeId);
    setVariantRows((prev) => ({
      ...prev,
      [key]: { ...{ stock: "0", price: "", sku: "" }, ...(prev[key] ?? {}), ...patch },
    }));
  };

  const effectiveColors = colors.length > 0 ? colors : [DEFAULT_COLOR];

  return (
    <div className="flex justify-center items-center max-md:justify-start">
      <form
        onSubmit={handleSubmit}
        className="flex flex-col gap-y-2 max-md:min-w-[90%] min-w-[70%] border p-4 "
      >
        <label htmlFor="name">اسم المنتج</label>
        <Input
          value={dataForm.title}
          type="text"
          id="name"
          name="name"
          required
          placeholder="أدخل اسم المنتج"
          onChange={(e) => setDataForm({ ...dataForm, title: e.target.value })}
        />
        {errors.title && <p className="text-red-500">{errors.title}</p>}
        <label htmlFor="price">سعر المنتج</label>
        <Input
          value={dataForm.price}
          type="number"
          id="price"
          min={1}
          name="price"
          required
          placeholder="أدخل سعر المنتج"
          onChange={(e) => setDataForm({ ...dataForm, price: e.target.value })}
        />
        {errors.price && <p className="text-red-500">{errors.price}</p>}
        <label htmlFor="discount">خصم المنتج</label>
        <Input
          value={dataForm.discount}
          type="number"
          id="discount"
          min={5}
          max={70}
          name="price"
          placeholder="أدخل نسبة الخصم"
          onChange={(e) =>
            setDataForm({ ...dataForm, discount: e.target.value })
          }
        />
        <label htmlFor="description">وصف المنتج</label>
        <Input
          value={dataForm.description}
          type="text"
          id="description"
          name="description"
          required
          placeholder="أدخل وصف المنتج"
          onChange={(e) =>
            setDataForm({ ...dataForm, description: e.target.value })
          }
        />
        {errors.description && (
          <p className="text-red-500">{errors.description}</p>
        )}
        <label htmlFor="category">اختر التصنيف</label>
        <select
          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
          name="category"
          id="category"
          required
          value={dataForm.category}
          onChange={(e) => {
            const selectedCategory = category.find(
              (c) => c.category === e.target.value
            );
            setDataForm({
              ...dataForm,
              category: e.target.value,
              categoryId: selectedCategory?.id || "",
            });
          }}
        >
          <option value="">اختر تصنيفًا</option>
          {category.length > 0 &&
            category?.map((category) => {
              return (
                <option key={category.id} value={category.category}>
                  {category.category}
                </option>
              );
            })}
        </select>
        <label htmlFor="brand">البراند (اختياري)</label>
        <select
          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
          name="brand"
          id="brand"
          value={dataForm.brandId}
          onChange={(e) => setDataForm({ ...dataForm, brandId: e.target.value })}
        >
          <option value="">من غير براند</option>
          {brands.map((brand) => (
            <option key={brand.id} value={brand.id}>
              {brand.name}
            </option>
          ))}
        </select>
        {brands.length === 0 && (
          <p className="text-sm text-gray-500">
            لسه مفيش براندات — ضيفها من قسم «البراندات» في القائمة الجانبية.
          </p>
        )}
        <label htmlFor="color">ألوان المنتج</label>
        <div className="flex items-center gap-2">
          <Input
            value={newColor}
            type="text"
            id="color"
            name="color"
            placeholder="مثال: أسود"
            onChange={(e) => setNewColor(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleAddColor();
              }
            }}
          />
          <Button type="button" onClick={handleAddColor}>
            إضافة لون
          </Button>
        </div>
        {colors.length > 0 && (
          <ul className="flex items-center gap-2 flex-wrap">
            {colors.map((colorName) => (
              <li
                key={colorName}
                className="flex items-center gap-2 rounded-full border px-3 py-1 text-sm"
              >
                {colorName}
                <button
                  type="button"
                  aria-label={`حذف ${colorName}`}
                  className="text-red-600 font-bold"
                  onClick={() => handleRemoveColor(colorName)}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="text-sm text-gray-500">
          اترك الألوان فارغة إذا كان للمنتج لون واحد قياسي — وسيتم تتبع
          المخزون حسب المقاس على أي حال.
        </p>
        <div className="my-2 gap-2 flex flex-wrap flex-col">
          {availableSizes.length > 0 && (
            <label htmlFor="size" className="pb-2">
              اختر مقاسات هذا المنتج
            </label>
          )}
          <ul className="flex items-center gap-4 flex-wrap">
            {availableSizes.map((size: any) => (
              <Button
                type="button"
                onClick={() => handleSizeClick(size.id, size.name)}
                className={
                  selectedSizes.some(
                    (selectedSize) => selectedSize.id === size.id
                  )
                    ? "bg-green-600"
                    : ""
                }
                key={size.id}
              >
                {size.name}
              </Button>
            ))}
          </ul>
        </div>
        {selectedSizes.length > 0 && (
          <div className="flex flex-col gap-2">
            <label className="font-semibold">
              المخزون لكل تركيبة (اللون × المقاس)
            </label>
            <p className="text-sm text-gray-500">
              حدد الكمية المتوفرة لكل تركيبة. السعر ورمز SKU اختياريان —
              السعر الفارغ يستخدم سعر المنتج أعلاه.
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-sm border">
                <thead>
                  <tr className="border-b bg-gray-50 text-left">
                    <th className="p-2">اللون</th>
                    <th className="p-2">المقاس</th>
                    <th className="p-2">كمية المخزون</th>
                    <th className="p-2">السعر (اختياري)</th>
                    <th className="p-2">SKU (اختياري)</th>
                  </tr>
                </thead>
                <tbody>
                  {effectiveColors.map((colorName) =>
                    selectedSizes.map((size) => {
                      const key = variantKey(colorName, size.id);
                      const row = variantRows[key] ?? {
                        stock: "0",
                        price: "",
                        sku: "",
                      };
                      return (
                        <tr key={key} className="border-b">
                          <td className="p-2">
                            {colorName === DEFAULT_COLOR ? "—" : colorName}
                          </td>
                          <td className="p-2">{size.name}</td>
                          <td className="p-2">
                            <Input
                              type="number"
                              min={0}
                              value={row.stock}
                              onChange={(e) =>
                                setVariantRow(colorName, size.id, {
                                  stock: e.target.value,
                                })
                              }
                            />
                          </td>
                          <td className="p-2">
                            <Input
                              type="number"
                              min={1}
                              placeholder="سعر المنتج"
                              value={row.price}
                              onChange={(e) =>
                                setVariantRow(colorName, size.id, {
                                  price: e.target.value,
                                })
                              }
                            />
                          </td>
                          <td className="p-2">
                            <Input
                              type="text"
                              placeholder="اختياري"
                              value={row.sku}
                              onChange={(e) =>
                                setVariantRow(colorName, size.id, {
                                  sku: e.target.value,
                                })
                              }
                            />
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
        <div className="flex flex-row items-start space-x-3 space-x-reverse space-y-0 rounded-md border p-4">
          <div>
            <input
              type="checkbox"
              id="isFeatured"
              name="isFeatured"
              checked={dataForm.isFeatured}
              onChange={(e) => handleCheckboxChange(e.target.checked)}
            />
          </div>
          <div className="space-y-1 leading-none">
            <p className="font-semibold">منتج مميز</p>
            <div>سيظهر هذا المنتج في الصفحة الرئيسية</div>
          </div>
        </div>
        <label htmlFor="image">صور المنتج</label>
        <Input
          type="file"
          id="image"
          name="image"
          required
          onChange={handleFileChange}
          multiple
        />
        {errors.files && <p className="text-red-500">{errors.files}</p>}
        {imagePreviews.length > 0 && (
          <p className="text-sm text-gray-500">
            يمكنك ربط كل صورة بلون معين لتظهر فقط عند اختيار هذا اللون في
            صفحة المنتج، أو تركها «عام» لتظهر مع كل الألوان.
          </p>
        )}
        <div className="flex gap-3 flex-wrap">
          {imagePreviews.map((preview, index) => (
            <div key={index} className="flex flex-col gap-1">
              <Image
                src={preview}
                alt={`Preview ${index}`}
                width={100}
                height={100}
                sizes="100px"
                className="rounded-sm"
              />
              <select
                aria-label={`لون الصورة ${index + 1}`}
                className="flex h-9 w-[120px] rounded-md border border-input bg-background px-2 py-1 text-sm"
                value={imageColors[index] ?? ""}
                onChange={(e) => setImageColor(index, e.target.value)}
              >
                <option value="">عام — يظهر مع كل الألوان</option>
                {colors.map((colorName) => (
                  <option key={colorName} value={colorName}>
                    {colorName}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
        <Button disabled={isLoading} className="mt-2 bg-green-600">
          إضافة المنتج
        </Button>
      </form>
    </div>
  );
};

export default AddProduct;
