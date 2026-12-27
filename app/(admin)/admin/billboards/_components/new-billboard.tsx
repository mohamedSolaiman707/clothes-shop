"use client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useQuery } from "@tanstack/react-query";
import axios from "axios";
import AdminImage from "@/app/(admin)/_components/admin-image";
import { useParams, useRouter } from "next/navigation";
import React, { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { compressImageFile } from "@/lib/compress-image";
import { resolveImageUrl } from "@/lib/images";

const initial = { billboard: "", subtitle: "", ctaLabel: "تسوقي الآن", ctaHref: "/shop", sortOrder: 0, enabled: true, showInHero: true, existingImageURL: "", file: null as File | null };

export default function NewBillboard() {
  const router = useRouter(); const { id } = useParams();
  const [form, setForm] = useState(initial);
  const [loading, setLoading] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [failedMedia, setFailedMedia] = useState<Set<string>>(new Set());
  const markFailed = (url: string) => setFailedMedia((v) => (v.has(url) ? v : new Set(v).add(url)));
  const { data } = useQuery({ queryKey: ["billboard", id], enabled: Boolean(id), queryFn: async () => (await axios.get(`/api/billboards/edit/${id}`)).data });
  const { data: media } = useQuery({ queryKey: ["billboards-media"], queryFn: async () => (await axios.get("/api/billboards")).data });
  useEffect(() => { setForm(initial); setPreview(null); }, [id]);
  useEffect(() => { if (id && data) { setForm({ ...initial, ...data, subtitle: data.subtitle ?? "", ctaLabel: data.ctaLabel ?? "تسوقي الآن", ctaHref: data.ctaHref ?? "/shop", sortOrder: data.sortOrder ?? 0, enabled: data.enabled !== false, showInHero: data.showInHero === true, existingImageURL: data.imageURL ?? "", file: null }); setPreview(resolveImageUrl(data.imageURL)); } }, [id, data]);
  const set = (patch: Partial<typeof initial>) => setForm((v) => ({ ...v, ...patch }));
  const pickFile = async (e: React.ChangeEvent<HTMLInputElement>) => { const picked = e.target.files?.[0]; const file = picked ? await compressImageFile(picked) : null; set({ file, existingImageURL: "" }); setPreview(file ? URL.createObjectURL(file) : null); };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.billboard.trim().length < 3) return setError("عنوان الشريحة 3 أحرف على الأقل");
    if (!form.file && !form.existingImageURL) return setError("اختاري أو ارفعي صورة الشريحة");
    const fd = new FormData(); if (form.file) fd.append("file", form.file);
    fd.append("billboard", JSON.stringify({ ...form, file: undefined }));
    setLoading(true);
    try { if (id) await axios.put(`/api/billboards/edit/${id}`, fd); else await axios.post("/api/billboards", fd); toast.success(id ? "تم تعديل الشريحة" : "تمت إضافة الشريحة"); router.push("/admin/billboards"); }
    catch { toast.error("حدث خطأ أثناء الحفظ"); } finally { setLoading(false); }
  };
  return <form onSubmit={submit} className="max-w-3xl space-y-4">
    <div><label className="font-semibold">صورة الشريحة</label>
      {preview && <div className="relative mt-2 aspect-[16/10] max-w-xl overflow-hidden rounded-2xl bg-[#DDEEE5]"><AdminImage src={preview} alt="معاينة شريحة الهيرو" sizes="576px" className="object-cover" onFail={() => setPreview(null)} /></div>}
      <Input type="file" accept="image/*" onChange={pickFile} className="mt-2 max-w-xl" />
      <p className="mt-1 text-sm text-neutral-500">ارفعي صورة جديدة، أو اختاري بصريًا من صور البانرات الحالية:</p>
      <div className="mt-2 grid max-w-xl grid-cols-4 gap-2" aria-label="مكتبة صور البانرات">
        {(media ?? []).filter((m: any) => m.imageURL && !failedMedia.has(m.imageURL) && resolveImageUrl(m.imageURL)).slice(0, 12).map((m: any) => <button key={m.id} type="button" aria-label={`اختيار صورة ${m.billboard}`} onClick={() => { set({ existingImageURL: m.imageURL, file: null }); setPreview(resolveImageUrl(m.imageURL)); }} className={`relative aspect-[4/3] overflow-hidden rounded-xl border-2 ${form.existingImageURL === m.imageURL ? "border-green-600" : "border-transparent"}`}><AdminImage src={resolveImageUrl(m.imageURL) as string} alt={m.billboard} sizes="140px" className="object-cover" onFail={() => markFailed(m.imageURL)} /></button>)}
      </div>
    </div>
    <label className="block"><span className="font-semibold">عنوان الشريحة</span><Input value={form.billboard} onChange={(e) => set({ billboard: e.target.value })} placeholder="كل احتياجاتك انتي والبيبي في مكان واحد" /></label>
    <label className="block"><span className="font-semibold">العنوان الفرعي</span><Input value={form.subtitle} onChange={(e) => set({ subtitle: e.target.value })} placeholder="لبس ومستلزمات وعربيات وهدايا…" /></label>
    <div className="grid gap-3 sm:grid-cols-3">
      <label><span className="font-semibold">نص الزر</span><Input value={form.ctaLabel} onChange={(e) => set({ ctaLabel: e.target.value })} /></label>
      <label><span className="font-semibold">رابط الزر</span><Input value={form.ctaHref} onChange={(e) => set({ ctaHref: e.target.value })} placeholder="/shop?age=newborn" dir="ltr" /></label>
      <label><span className="font-semibold">الترتيب</span><Input type="number" min={0} value={form.sortOrder} onChange={(e) => set({ sortOrder: Number(e.target.value) || 0 })} /></label>
    </div>
    <div className="flex flex-wrap gap-5">
      <label className="flex min-h-11 items-center gap-2 font-semibold"><input type="checkbox" checked={form.showInHero} onChange={(e) => set({ showInHero: e.target.checked })} /> تظهر في كاروسيل الهيرو</label>
      <label className="flex min-h-11 items-center gap-2 font-semibold"><input type="checkbox" checked={form.enabled} onChange={(e) => set({ enabled: e.target.checked })} /> مفعّلة</label>
    </div>
    {error && <p className="text-red-600">{error}</p>}
    <Button disabled={loading} type="submit" className="bg-green-600 px-7">{id ? "حفظ التعديل" : "إضافة شريحة"}</Button>
  </form>;
}
