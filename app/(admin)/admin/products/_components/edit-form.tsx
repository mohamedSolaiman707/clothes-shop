"use client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import React, { useEffect, useRef, useState } from "react";
import { type SizeProduct, type createData } from "./edit-product";
import { DEFAULT_COLOR, variantKey } from "@/lib/variants";
import { normalizeProductImages, resolveImageUrl } from "@/lib/images";
import AdminImage from "@/app/(admin)/_components/admin-image";
import axios from "axios";
import { compressImageFiles } from "@/lib/compress-image";

type VariantRow = { stock: string; price: string; sku: string };

// Per-color images: one gallery entry in the edit form. Existing images
// keep their stored URL; new ones carry the picked File until submit.
// `color` is "" for a generic image (shown for every color).
type ImageEntry =
  | { kind: "existing"; url: string; color: string }
  | { kind: "new"; file: File; preview: string; color: string };

type EditFormProps = {
  data: createData;
  onSubmit: (formData: FormData) => void;
};

type Category = {
  id: string;
  name: string;
  billboard: string;
  category: string;
};

type InitialType = {
  title: string;
  description: string;
  price: number;
  category: string;
  files: File[];
  isFeatured: boolean;
  productSizes?: SizeProduct[];
  categoryId: string;
  discount?: number;
};

const EditForm = ({ data, onSubmit }: EditFormProps) => {
  const {
    title,
    description,
    imageURLs,
    category,
    price,
    featured,
    productSizes,
    categoryId,
    discount,
  } = data;

  const initialState = {
    title,
    description,
    price,
    category,
    files: [],
    isFeatured: featured,
    productSizes: productSizes,
    categoryId,
    discount,
  };

  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [checkbox, setCheckBox] = useState<boolean>(featured);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // Per-color images: existing images prefilled with their saved color
  // tags (legacy products have no tags — every image starts as generic).
  const [imageEntries, setImageEntries] = useState<ImageEntry[]>(() =>
    normalizeProductImages({
      imageURLs: data.imageURLs,
      images: data.images,
    }).map((img) => ({
      kind: "existing" as const,
      url: img.url,
      color: img.color ?? "",
    }))
  );
  // Creative-display phase: the panels below the form (AI approval,
  // manual angle tagging) can ADD gallery images and then refetch the
  // product. Without this sync the form's image list would stay stale
  // and the next ordinary form save would silently drop those new
  // images. Only URLs never seen before are appended — an image the
  // owner removed in the form (but has not saved yet) is in the known
  // set, so it is not resurrected by a refetch.
  const knownImageUrlsRef = useRef<Set<string>>(
    new Set(
      normalizeProductImages({
        imageURLs: data.imageURLs,
        images: data.images,
      }).map((img) => img.url)
    )
  );
  useEffect(() => {
    const serverImages = normalizeProductImages({
      imageURLs: data.imageURLs,
      images: data.images,
    });
    const added = serverImages.filter(
      (img) => !knownImageUrlsRef.current.has(img.url)
    );
    serverImages.forEach((img) => knownImageUrlsRef.current.add(img.url));
    if (added.length > 0) {
      setImageEntries((prev) => [
        ...prev,
        ...added.map((img) => ({
          kind: "existing" as const,
          url: img.url,
          color: img.color ?? "",
        })),
      ]);
    }
  }, [data.imageURLs, data.images]);

  const [dataForm, setDataForm] = useState<InitialType>(initialState);
  // Phase 1: colors + per-combination rows, prefilled from the product.
  const [colors, setColors] = useState<string[]>(data.colors ?? []);
  const [newColor, setNewColor] = useState("");
  const [variantRows, setVariantRows] = useState<Record<string, VariantRow>>(
    () => {
      const rows: Record<string, VariantRow> = {};
      (data.variants ?? []).forEach((v) => {
        rows[variantKey(v.color, v.sizeId)] = {
          stock: String(v.stock ?? 0),
          price: v.price != null ? String(v.price) : "",
          sku: v.sku ?? "",
        };
      });
      return rows;
    }
  );
  const [categories, setCategories] = useState<Category[]>([]);
  // Brands phase: optional brand assignment ("" = unbranded).
  const [brands, setBrands] = useState<{ id: string; name: string }[]>([]);
  const [brandId, setBrandId] = useState<string>(data.brandId ?? "");
  useEffect(() => {
    axios
      .get("/api/brands?view=admin")
      .then((res) => setBrands(res.data ?? []))
      .catch(() => setBrands([]));
  }, []);

  const handleCheckboxChange = () => {
    setCheckBox((prevCheck) => !prevCheck);
  };

  useEffect(() => {
    setCheckBox(featured);
  }, [featured]);

  useEffect(() => {
    setDataForm({
      title,
      description,
      price,
      category,
      files: [],
      isFeatured: featured,
      productSizes,
      categoryId,
      discount,
    });
  }, [
    featured,
    title,
    description,
    price,
    category,
    imageURLs,
    productSizes,
    categoryId,
    discount,
  ]);

  useEffect(() => {
    const fetchCategories = async () => {
      try {
        const resCategory = await axios.get("/api/categories");
        const data = resCategory.data;
        setCategories(data);
      } catch (error) {
        console.error("Error getting categories", error);
      }
    };

    fetchCategories();
  }, []);
  const [categorySizes, setCategorySizes] = useState([]);

  useEffect(() => {
    const fetchCategorySizes = async () => {
      try {
        const response = await axios.get(`/api/sizes/${dataForm.categoryId}`);
        setCategorySizes(response.data);
      } catch (error) {
        console.error("Error fetching sizes for category:", error);
      }
    };

    if (dataForm.categoryId) {
      fetchCategorySizes();
    }
  }, [dataForm.categoryId]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = await compressImageFiles(
      Array.from(e.target.files ?? [])
    );
    setDataForm((prevData) => ({
      ...prevData,
      files: [...prevData.files, ...selectedFiles],
    }));

    // Per-color images: newly picked files are APPENDED to the gallery
    // entries (existing images stay listed so their color tags remain
    // editable); each new entry starts as a generic image.
    if (selectedFiles.length > 0) {
      const newEntries: ImageEntry[] = selectedFiles.map(
        (file) => ({
          kind: "new" as const,
          file,
          preview: URL.createObjectURL(file) as string,
          color: "",
        })
      );
      setImageEntries((prev) => [...prev, ...newEntries]);
    }
  };

  const setImageEntryColor = (index: number, value: string) => {
    setImageEntries((prev) =>
      prev.map((entry, i) => (i === index ? { ...entry, color: value } : entry))
    );
  };

  const removeImageEntry = (index: number) => {
    setImageEntries((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsLoading(true);
    // The picked files live in imageEntries state; clear the raw file
    // input so FormData does not also submit its (last-batch-only) files.
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
    const formData = new FormData(e.currentTarget);
    // Per-color images: kept existing images (in order, with their tags)
    // + the new files appended in entry order with their tags.
    const existingImagesPayload = imageEntries
      .filter((entry) => entry.kind === "existing")
      .map((entry) => ({
        url: (entry as { url: string }).url,
        color: entry.color === "" ? null : entry.color,
      }));
    formData.append("existingImages", JSON.stringify(existingImagesPayload));
    const newEntries = imageEntries.filter(
      (entry): entry is Extract<ImageEntry, { kind: "new" }> =>
        entry.kind === "new"
    );
    newEntries.forEach((entry) => formData.append("image", entry.file));
    formData.append(
      "newImageColors",
      JSON.stringify(
        newEntries.map((entry) => (entry.color === "" ? null : entry.color))
      )
    );
    formData.append("isFeatured", checkbox.toString());
    formData.append("brandId", brandId);
    formData.append("productSizes", JSON.stringify(dataForm.productSizes));
    // Phase 1: send the full color list + combination table; the API
    // replaces the product's variants with exactly this set.
    formData.append("colors", JSON.stringify(colors));
    const effectiveColors = colors.length > 0 ? colors : [DEFAULT_COLOR];
    const variantsPayload: {
      color: string;
      sizeId: string;
      sku?: string;
      price?: number;
      stock: number;
    }[] = [];
    for (const colorName of effectiveColors) {
      for (const ps of dataForm.productSizes ?? []) {
        const row = variantRows[variantKey(colorName, ps.sizeId)] ?? {
          stock: "0",
          price: "",
          sku: "",
        };
        const stockNum = parseInt(row.stock, 10);
        variantsPayload.push({
          color: colorName,
          sizeId: ps.sizeId,
          sku: row.sku.trim() || undefined,
          price: row.price.trim() === "" ? undefined : Number(row.price),
          stock: Number.isNaN(stockNum) || stockNum < 0 ? 0 : stockNum,
        });
      }
    }
    formData.append("variants", JSON.stringify(variantsPayload));
    await onSubmit(formData);

    setIsLoading(false);
  };

  // Phase 1: sizes are now toggleable in edit (previously a selected size
  // could never be removed, which made variant cleanup impossible).
  const handleSizeClick = (sizeId: string, sizeName: string) => {
    setDataForm((prevData: any) => {
      const current: { sizeId: string; name: string }[] =
        prevData.productSizes || [];
      const exists = current.some((size) => size.sizeId === sizeId);
      const updatedProductSizes = exists
        ? current.filter((size) => size.sizeId !== sizeId)
        : [...current, { sizeId, name: sizeName }];

      return { ...prevData, productSizes: updatedProductSizes };
    });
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
  const sizeNameOf = (ps: any): string =>
    ps.name ??
    (categorySizes as any[])?.find((s: any) => s.id === ps.sizeId)?.name ??
    "";

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col gap-y-2 max-md:min-w-[90%] min-w-[70%] border p-4 pb-24"
    >
      {/* Hardening Group C: section jump links + sticky save bar —
          same single form/save, just reachable without scrolling. */}
      <nav
        aria-label="أقسام تعديل المنتج"
        className="sticky top-14 z-20 -mx-4 flex flex-wrap gap-2 border-b bg-white px-4 py-2 text-sm"
      >
        {[
          ["#name", "الأساسيات"],
          ["#category", "التصنيف والمقاسات"],
          ["#color", "الألوان والمخزون"],
          ["#image", "الصور"],
        ].map(([href, label]) => (
          <a
            key={href}
            href={href}
            className="rounded-full border px-3 py-1 font-medium hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {label}
          </a>
        ))}
      </nav>
      <label htmlFor="name" className="scroll-mt-32">
        اسم المنتج
      </label>
      <Input
        value={dataForm.title}
        type="text"
        id="name"
        name="name"
        required
        placeholder="أدخل اسم المنتج"
        onChange={(e) => setDataForm({ ...dataForm, title: e.target.value })}
      />
      <label htmlFor="price">سعر المنتج</label>
      <Input
        value={dataForm.price}
        type="number"
        id="price"
        min={1}
        name="price"
        required
        placeholder="أدخل سعر المنتج"
        onChange={(e) => setDataForm({ ...dataForm, price: +e.target.value })}
      />
      <label htmlFor="discount">خصم المنتج</label>
      <Input
        value={dataForm.discount || ""}
        type="number"
        id="discount"
        min={5}
        max={70}
        name="discount"
        placeholder="أدخل نسبة الخصم"
        onChange={(e) =>
          setDataForm({ ...dataForm, discount: +e.target.value })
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

      <label htmlFor="category">اختر التصنيف</label>
      <select
        className="scroll-mt-32 flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
        name="category"
        id="category"
        value={dataForm.category}
        onChange={(e) => setDataForm({ ...dataForm, category: e.target.value })}
      >
        {categories.map((category) => (
          <option key={category.id} value={category.category}>
            {category.category}
          </option>
        ))}
      </select>
      <label htmlFor="brand">البراند (اختياري)</label>
      <select
        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
        name="brand"
        id="brand"
        value={brandId}
        onChange={(e) => setBrandId(e.target.value)}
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
          لسه مفيش براندات — ضيفها من قسم «البراندات» في القائمة الجانبية،
          وبعدين ارجع اربط المنتج بيها.
        </p>
      )}
      {categorySizes.length > 0 && (
        <label htmlFor="size" className="pb-2">
          اختر مقاسات هذا المنتج
        </label>
      )}
      <ul className="flex items-center gap-4 flex-wrap">
        {categorySizes.map((size: any, index) => {
          return (
            <Button
              type="button"
              key={size.id}
              onClick={() => handleSizeClick(size.id, size.name)}
              className={
                dataForm.productSizes?.some(
                  (productSize: any) => productSize.sizeId === size.id
                )
                  ? "bg-green-500 text-white"
                  : ""
              }
            >
              {size.name}
            </Button>
          );
        })}
      </ul>
      <label htmlFor="color">ألوان المنتج</label>
      <div className="flex items-center gap-2">
        <Input
          value={newColor}
          type="text"
          id="color" className="scroll-mt-32"
          name="colorInput"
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
      {(dataForm.productSizes ?? []).length > 0 && (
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
                  (dataForm.productSizes ?? []).map((ps: any) => {
                    const key = variantKey(colorName, ps.sizeId);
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
                        <td className="p-2">{sizeNameOf(ps)}</td>
                        <td className="p-2">
                          <Input
                            type="number"
                            min={0}
                            value={row.stock}
                            onChange={(e) =>
                              setVariantRow(colorName, ps.sizeId, {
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
                              setVariantRow(colorName, ps.sizeId, {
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
                              setVariantRow(colorName, ps.sizeId, {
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
            checked={checkbox}
            onChange={handleCheckboxChange}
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
        id="image" className="scroll-mt-32"
        name="image"
        ref={fileInputRef}
        onChange={handleFileChange}
        multiple
      />
      <p className="text-sm text-gray-500">
        يمكنك ربط كل صورة بلون معين لتظهر فقط عند اختيار هذا اللون في صفحة
        المنتج، أو تركها «عام» لتظهر مع كل الألوان. الصور المحذوفة من هنا
        تُزال من معرض المنتج عند الحفظ.
      </p>
      <div className="flex gap-3 flex-wrap">
        {imageEntries.map((entry, index) => (
          <div key={`${entry.kind}-${index}`} className="flex flex-col gap-1">
            <div className="relative w-[100px]">
              <AdminImage
                src={
                  entry.kind === "existing"
                    ? resolveImageUrl(entry.url) ?? "/logo.png"
                    : entry.preview
                }
                alt={`صورة المنتج ${index + 1}`}
                width={100}
                height={100}
                sizes="100px"
                className="rounded-sm object-cover"
                fallback={
                  <span className="flex h-[100px] w-[100px] items-center justify-center rounded-sm border bg-[#FDF6EC] px-2 text-center text-xs font-bold text-neutral-400">
                    صورة غير متاحة — احذفها من ×
                  </span>
                }
              />
              <button
                type="button"
                aria-label={`حذف الصورة ${index + 1}`}
                className="absolute top-0 left-0 bg-red-600 text-white font-bold w-5 h-5 leading-5 text-center rounded-sm"
                onClick={() => removeImageEntry(index)}
              >
                ×
              </button>
            </div>
            <select
              aria-label={`لون الصورة ${index + 1}`}
              className="flex h-9 w-[120px] rounded-md border border-input bg-background px-2 py-1 text-sm"
              value={entry.color}
              onChange={(e) => setImageEntryColor(index, e.target.value)}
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
      <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-3 border-t bg-white/95 px-4 py-3 backdrop-blur md:start-64">
        <span className="text-sm text-neutral-500">
          {dataForm.title || "تعديل المنتج"}
        </span>
        <Button
          disabled={isLoading}
          type="submit"
          className="min-h-11 bg-green-600 px-8"
        >
          {isLoading ? "جاري الحفظ…" : "حفظ التغييرات"}
        </Button>
      </div>
    </form>
  );
};

export default EditForm;
