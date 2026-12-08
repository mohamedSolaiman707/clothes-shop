"use client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import React, { useEffect, useState } from "react";
import { type SizeProduct, type createData } from "./edit-product";
import { DEFAULT_COLOR, variantKey } from "@/lib/variants";
import Image from "next/image";
import axios from "axios";

type VariantRow = { stock: string; price: string; sku: string };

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
  const baseUrl = "https://mo-clothes-shop-images.s3.eu-north-1.amazonaws.com";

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
  const [previewImage, setPreviewImage] = useState<string[]>();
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

  const handleCheckboxChange = () => {
    setCheckBox((prevCheck) => !prevCheck);
  };

  useEffect(() => {
    setCheckBox(featured);
  }, [featured]);

  useEffect(() => {
    setPreviewImage(imageURLs);
  }, [imageURLs]);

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
        console.log("Error getting categories", error);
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

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = e.target.files as FileList;
    setDataForm((prevData) => ({
      ...prevData,
      files: [...prevData.files, ...Array.from(selectedFiles)],
    }));

    if (selectedFiles.length > 0) {
      const imagePreviews: string[] = Array.from(selectedFiles).map(
        (file) => URL.createObjectURL(file) as string
      );
      setPreviewImage(imagePreviews);
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsLoading(true);
    const formData = new FormData(e.currentTarget);
    formData.append("isFeatured", checkbox.toString());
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
      className="flex flex-col gap-y-2 max-md:min-w-[90%] min-w-[70%] border p-4"
    >
      <label htmlFor="name">Enter Product Name</label>
      <Input
        value={dataForm.title}
        type="text"
        id="name"
        name="name"
        required
        placeholder="Enter Product name"
        onChange={(e) => setDataForm({ ...dataForm, title: e.target.value })}
      />
      <label htmlFor="price">Enter Product Price</label>
      <Input
        value={dataForm.price}
        type="number"
        id="price"
        min={1}
        name="price"
        required
        placeholder="Enter Product price"
        onChange={(e) => setDataForm({ ...dataForm, price: +e.target.value })}
      />
      <label htmlFor="discount">Enter Product Discount</label>
      <Input
        value={dataForm.discount || ""}
        type="number"
        id="discount"
        min={5}
        max={70}
        name="discount"
        placeholder="Enter Product discount"
        onChange={(e) =>
          setDataForm({ ...dataForm, discount: +e.target.value })
        }
      />
      <label htmlFor="description">Enter Product Description</label>
      <Input
        value={dataForm.description}
        type="text"
        id="description"
        name="description"
        required
        placeholder="Enter Product description"
        onChange={(e) =>
          setDataForm({ ...dataForm, description: e.target.value })
        }
      />

      <label htmlFor="category">Choose a category</label>
      <select
        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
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
      {categorySizes.length > 0 && (
        <label htmlFor="size" className="pb-2">
          Select sizes for this product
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
      <label htmlFor="color">Product colors</label>
      <div className="flex items-center gap-2">
        <Input
          value={newColor}
          type="text"
          id="color"
          name="colorInput"
          placeholder="e.g. Black"
          onChange={(e) => setNewColor(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              handleAddColor();
            }
          }}
        />
        <Button type="button" onClick={handleAddColor}>
          Add color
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
                aria-label={`Remove ${colorName}`}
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
            Stock per combination (color × size)
          </label>
          <p className="text-sm text-gray-500">
            Set the available quantity for every combination. Price and SKU
            are optional — an empty price uses the product price above.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm border">
              <thead>
                <tr className="border-b bg-gray-50 text-left">
                  <th className="p-2">Color</th>
                  <th className="p-2">Size</th>
                  <th className="p-2">Stock quantity</th>
                  <th className="p-2">Price (optional)</th>
                  <th className="p-2">SKU (optional)</th>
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
                            placeholder="Product price"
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
                            placeholder="Optional"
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
      <div className="flex flex-row items-start space-x-3 space-y-0 rounded-md border p-4">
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
          <p className="font-semibold">Featured</p>
          <div>This product will appear on the home page</div>
        </div>
      </div>
      <label htmlFor="image">Change Product Image</label>
      <Input
        type="file"
        id="image"
        name="image"
        onChange={handleFileChange}
        multiple
      />
      <div className="flex gap-2">
        {previewImage?.map((preview, index) => {
          const isImageIncluded = imageURLs.includes(preview);
          const imagePath = isImageIncluded ? `${baseUrl}${preview}` : preview;
          return (
            <Image
              key={index}
              src={imagePath}
              alt={`Preview ${index}`}
              width={100}
              height={100}
              className="rounded-sm"
              priority={true}
            />
          );
        })}
      </div>
      <Button disabled={isLoading} type="submit" className="mt-2 bg-green-600">
        Save Changes
      </Button>
    </form>
  );
};

export default EditForm;
