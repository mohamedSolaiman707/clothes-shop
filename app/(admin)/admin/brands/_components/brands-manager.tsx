"use client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import React, { useState } from "react";
import toast from "react-hot-toast";
import { compressImageFile } from "@/lib/compress-image";
import { resolveImageUrl } from "@/lib/images";
import { HOMEPAGE_BRAND_MIN_PRODUCTS } from "@/lib/brands";
import AdminImage from "@/app/(admin)/_components/admin-image";

// Brands phase admin: one screen to add/edit/disable/delete brands.
// Logo is picked visually (upload a new one, or choose from images
// already in the store) — manual URL only inside a collapsed
// advanced fallback, per the standing admin rule. The homepage
// floor (>=4 visible products) is shown per brand so the owner
// knows why a small brand is filter-only for now.

type AdminBrand = {
  id: string;
  name: string;
  slug: string;
  logoUrl?: string | null;
  description?: string | null;
  sortOrder?: number;
  enabled?: boolean;
  productCount: number;
};

const emptyForm = {
  name: "",
  description: "",
  sortOrder: 0,
  enabled: true,
  logoUrl: "",
};

export default function BrandsManager() {
  const queryClient = useQueryClient();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  // Dead stored images (deleted object / old manual URL) remove
  // their picker tile instead of showing broken alt text.
  const [failedMedia, setFailedMedia] = useState<Set<string>>(new Set());
  const markFailed = (url: string) =>
    setFailedMedia((v) => (v.has(url) ? v : new Set(v).add(url)));

  const { data: brands } = useQuery({
    queryKey: ["admin-brands"],
    queryFn: async () =>
      (await axios.get("/api/brands?view=admin")).data as AdminBrand[],
  });
  // Visual media library: images already in the store (brand logos +
  // billboard images), picked by eye — never by typing a link.
  const { data: billboards } = useQuery({
    queryKey: ["billboards-media"],
    queryFn: async () => (await axios.get("/api/billboards")).data,
  });
  const mediaImages: { url: string; label: string }[] = [
    ...(brands ?? [])
      .filter((b) => b.logoUrl)
      .map((b) => ({ url: String(b.logoUrl), label: `لوجو ${b.name}` })),
    ...((billboards ?? []) as { imageURL?: string; billboard?: string }[])
      .filter((m) => m.imageURL)
      .map((m) => ({ url: String(m.imageURL), label: m.billboard ?? "صورة" })),
  ]
    .filter(
      (img, i, all) =>
        all.findIndex((x) => x.url === img.url) === i &&
        !failedMedia.has(img.url)
    )
    .slice(0, 16);

  const set = (patch: Partial<typeof emptyForm>) =>
    setForm((v) => ({ ...v, ...patch }));

  const reset = () => {
    setEditingId(null);
    setForm(emptyForm);
    setFile(null);
    setPreview(null);
    setError("");
  };

  const startEdit = (brand: AdminBrand) => {
    setEditingId(brand.id);
    setForm({
      name: brand.name,
      description: brand.description ?? "",
      sortOrder: brand.sortOrder ?? 0,
      enabled: brand.enabled !== false,
      logoUrl: brand.logoUrl ?? "",
    });
    setFile(null);
    setPreview(resolveImageUrl(brand.logoUrl));
    setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const pickFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    const compressed = picked ? await compressImageFile(picked) : null;
    setFile(compressed);
    if (compressed) {
      set({ logoUrl: "" });
      setPreview(URL.createObjectURL(compressed));
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.name.trim().length < 2) {
      setError("اسم البراند حرفين على الأقل");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const fd = new FormData();
      if (file) fd.append("file", file);
      fd.append("brand", JSON.stringify(form));
      if (editingId) await axios.put(`/api/brands/${editingId}`, fd);
      else await axios.post("/api/brands", fd);
      toast.success(editingId ? "تم تعديل البراند" : "تمت إضافة البراند");
      queryClient.invalidateQueries({ queryKey: ["admin-brands"] });
      reset();
    } catch (err: any) {
      setError(
        err?.response?.data?.error ?? "حدث خطأ أثناء الحفظ — جرّب تاني"
      );
    } finally {
      setLoading(false);
    }
  };

  const remove = async (brand: AdminBrand) => {
    if (
      !window.confirm(
        `حذف براند «${brand.name}»؟ الحذف بيتم بس لو مفيش منتجات مربوطة بيه.`
      )
    )
      return;
    try {
      await axios.delete(`/api/brands/${brand.id}`);
      toast.success("تم حذف البراند");
      queryClient.invalidateQueries({ queryKey: ["admin-brands"] });
      if (editingId === brand.id) reset();
    } catch (err: any) {
      toast.error(err?.response?.data?.error ?? "تعذر حذف البراند");
    }
  };

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 p-4">
      <div>
        <h1 className="text-xl font-extrabold">البراندات</h1>
        <p className="mt-1 text-sm font-semibold text-neutral-500">
          البراندات اللي بتبيعها في المتجر. الأم تقدر تتصفح حسب البراند من
          المتجر، وكل براند له صفحة خاصة بيه. قسم «تسوقي حسب البراند» في
          الصفحة الرئيسية بيظهر للبراند اللي عنده{" "}
          {HOMEPAGE_BRAND_MIN_PRODUCTS} منتجات ظاهرة على الأقل — الأصغر من
          كده بيظهر في فلتر المتجر بس لحد ما منتجاته تكتر.
        </p>
      </div>

      <form
        onSubmit={submit}
        className="space-y-4 rounded-2xl border bg-white p-4"
      >
        <h2 className="font-extrabold">
          {editingId ? "تعديل براند" : "إضافة براند جديد"}
        </h2>
        <label className="block">
          <span className="font-semibold">اسم البراند</span>
          <Input
            value={form.name}
            onChange={(e) => set({ name: e.target.value })}
            placeholder="مثال: Carter's"
            required
          />
        </label>
        <div>
          <span className="font-semibold">لوجو البراند (اختياري)</span>
          {preview && (
            <div className="relative mt-2 flex h-24 w-24 items-center justify-center overflow-hidden rounded-2xl border bg-[#FDF6EC] p-2">
              <AdminImage
                src={preview}
                alt="معاينة لوجو البراند"
                sizes="96px"
                className="object-contain p-2"
                onFail={() => setPreview(null)}
              />
            </div>
          )}
          <Input
            type="file"
            accept="image/*"
            onChange={pickFile}
            className="mt-2 max-w-xl"
            aria-label="رفع لوجو البراند"
          />
          {mediaImages.length > 0 && (
            <>
              <p className="mt-2 text-sm text-neutral-500">
                أو اختار بصريًا من صور موجودة في المتجر:
              </p>
              <div
                className="mt-2 grid max-w-xl grid-cols-4 gap-2"
                aria-label="مكتبة صور المتجر"
              >
                {mediaImages.map((img) => {
                  const src = resolveImageUrl(img.url);
                  if (!src) return null;
                  return (
                    <button
                      key={img.url}
                      type="button"
                      aria-label={`اختيار ${img.label}`}
                      onClick={() => {
                        set({ logoUrl: img.url });
                        setFile(null);
                        setPreview(src);
                      }}
                      className={`relative aspect-[4/3] overflow-hidden rounded-xl border-2 bg-[#FDF6EC] ${
                        form.logoUrl === img.url
                          ? "border-green-600"
                          : "border-transparent"
                      }`}
                    >
                      <AdminImage
                        src={src}
                        alt={img.label}
                        sizes="140px"
                        className="object-contain p-1"
                        onFail={() => markFailed(img.url)}
                      />
                    </button>
                  );
                })}
              </div>
            </>
          )}
          <details className="mt-2 max-w-xl">
            <summary className="cursor-pointer text-sm font-semibold text-neutral-500">
              خيارات متقدمة
            </summary>
            <label className="mt-2 block">
              <span className="text-sm font-semibold">
                رابط لوجو يدوي (بديل متقدم بس)
              </span>
              <Input
                value={form.logoUrl}
                onChange={(e) => {
                  set({ logoUrl: e.target.value });
                  setFile(null);
                  setPreview(resolveImageUrl(e.target.value));
                }}
                placeholder="https://…"
                dir="ltr"
              />
            </label>
          </details>
          <p className="mt-1 text-sm text-neutral-500">
            من غير لوجو، اسم البراند نفسه بيظهر مكانه — مفيش صورة مكسورة.
          </p>
        </div>
        <label className="block">
          <span className="font-semibold">وصف قصير (اختياري)</span>
          <Input
            value={form.description}
            onChange={(e) => set({ description: e.target.value })}
            placeholder="سطر واحد يظهر في صفحة البراند"
          />
        </label>
        <div className="flex flex-wrap items-end gap-4">
          <label>
            <span className="font-semibold">الترتيب</span>
            <Input
              type="number"
              min={0}
              value={form.sortOrder}
              onChange={(e) =>
                set({ sortOrder: Number(e.target.value) || 0 })
              }
              className="w-24"
            />
          </label>
          <label className="flex min-h-11 items-center gap-2 font-semibold">
            <input
              type="checkbox"
              checked={form.enabled}
              onChange={(e) => set({ enabled: e.target.checked })}
            />
            ظاهر في المتجر
          </label>
        </div>
        {error && <p className="font-semibold text-red-600">{error}</p>}
        <div className="flex gap-2">
          <Button disabled={loading} type="submit" className="bg-green-600 px-7">
            {loading
              ? "جاري الحفظ…"
              : editingId
                ? "حفظ التعديل"
                : "إضافة البراند"}
          </Button>
          {editingId && (
            <Button type="button" variant="outline" onClick={reset}>
              إلغاء التعديل
            </Button>
          )}
        </div>
      </form>

      <div className="space-y-2">
        {(brands ?? []).length === 0 && (
          <p className="rounded-2xl border bg-white p-4 font-semibold text-neutral-500">
            لسه مفيش براندات — ضيف أول براند من فوق، وبعدين اربطه بمنتجاته
            من صفحة تعديل كل منتج.
          </p>
        )}
        {(brands ?? []).map((brand) => {
          const logo = resolveImageUrl(brand.logoUrl);
          const onHomepage =
            brand.enabled !== false &&
            brand.productCount >= HOMEPAGE_BRAND_MIN_PRODUCTS;
          return (
            <div
              key={brand.id}
              className="flex items-center gap-3 rounded-2xl border bg-white p-3"
            >
              <span className="relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border bg-[#FDF6EC] p-1">
                {logo ? (
                  <AdminImage
                    src={logo}
                    alt={`لوجو ${brand.name}`}
                    sizes="56px"
                    className="object-contain p-1"
                    fallback={
                      <span className="px-1 text-center text-xs font-black leading-tight text-brand-dark">
                        {brand.name}
                      </span>
                    }
                  />
                ) : (
                  <span className="px-1 text-center text-xs font-black leading-tight text-brand-dark">
                    {brand.name}
                  </span>
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-extrabold">
                  {brand.name}
                  {brand.enabled === false && (
                    <span className="ms-2 rounded-full bg-neutral-200 px-2 py-0.5 text-xs font-bold text-neutral-600">
                      مخفي
                    </span>
                  )}
                </p>
                <p className="text-sm font-semibold text-neutral-500">
                  {brand.productCount} منتج مربوط
                  {" — "}
                  {brand.enabled === false
                    ? "مش ظاهر في المتجر"
                    : onHomepage
                      ? "ظاهر في قسم الرئيسية وفلتر المتجر"
                      : brand.productCount > 0
                        ? "ظاهر في فلتر المتجر (الرئيسية من ٤ منتجات)"
                        : "لسه مالوش منتجات"}
                </p>
                <p className="text-xs font-semibold text-neutral-400" dir="ltr">
                  /brands/{brand.slug}
                </p>
              </div>
              <div className="flex shrink-0 gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => startEdit(brand)}
                >
                  تعديل
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="text-red-600"
                  onClick={() => remove(brand)}
                >
                  حذف
                </Button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
