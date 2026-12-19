"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import {
  ArrowDown,
  ArrowUp,
  Clapperboard,
  Loader2,
  Palette,
  Rotate3d,
  Ruler,
  Shirt,
  Trash2,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { normalizeProductImages, resolveImageUrl } from "@/lib/images";
import {
  AI_ANGLES,
  aiAngleLabel,
  type AiAngle,
} from "@/lib/ai-model-shared";
import {
  COMPLETE_LOOK_MAX,
  EDITORIAL_BLOCKS_MAX,
  MODEL_INFO_MAX_LENGTH,
  taggedFrames,
} from "@/lib/creative-display";
import type { EditorialBlock, Product, ProductImage } from "@/types";

// Creative-display phase (Part 1): admin panel on the product edit
// page, sibling of the AI model panel. Everything here is free/manual:
// tag model photos the owner produced himself (angle + AI toggle) so
// «اسحب للتدوير» works without FASHN, attach one product video, write
// the model note, pick «كمّل اللوك» products, and build editorial
// blocks. Each section saves independently through its own admin route
// — the main edit form never sends these fields, so it cannot wipe
// them, and saving one section cannot wipe another.

type Props = {
  productId: string;
  imageURLs: string[];
  images?: ProductImage[];
  colors?: string[];
  videoUrl?: string | null;
  modelInfo?: string | null;
  completeLookIds?: string[];
  editorialBlocks?: EditorialBlock[];
  onSaved?: () => void;
};

type BlockDraft = { imageUrl: string; heading: string; text: string };

const chipClass = (active: boolean) =>
  `border-2 border-ink px-3 py-1.5 text-sm font-bold transition ${
    active ? "bg-brand text-white" : "bg-white text-ink hover:bg-paper"
  }`;

const sectionClass =
  "mt-8 w-full max-w-3xl border-2 border-ink bg-paper p-4 shadow-hard sm:p-6";

function errorMessage(error: unknown, fallback: string): string {
  const message =
    axios.isAxiosError(error) && error.response?.data?.error;
  return message ? String(message) : fallback;
}

const CreativeDisplayPanel = ({
  productId,
  imageURLs,
  images,
  colors,
  videoUrl,
  modelInfo,
  completeLookIds,
  editorialBlocks,
  onSaved,
}: Props) => {
  const gallery = useMemo(
    () => normalizeProductImages({ imageURLs, images }),
    [imageURLs, images]
  );
  const frames = useMemo(() => taggedFrames(gallery), [gallery]);
  const [busy, setBusy] = useState<string>("");

  // ---- Manual angle tagging ----
  const [tagSourceUrl, setTagSourceUrl] = useState<string>("");
  const [tagFile, setTagFile] = useState<File | null>(null);
  const [tagFilePreview, setTagFilePreview] = useState<string>("");
  const [tagAngle, setTagAngle] = useState<AiAngle>("front");
  // Default ON: the owner's manual photos are AI-generated elsewhere;
  // the toggle is prominent so a real photo can be marked honestly.
  const [tagIsAi, setTagIsAi] = useState<boolean>(true);
  const [tagColor, setTagColor] = useState<string>("");
  const tagFileRef = useRef<HTMLInputElement>(null);

  const frameForAngle = frames.find((f) => f.angle === tagAngle);
  const replacingOther =
    frameForAngle && frameForAngle.url !== tagSourceUrl;

  const pickTagFile = (file: File | undefined) => {
    if (!file) return;
    setTagFile(file);
    setTagSourceUrl("");
    const reader = new FileReader();
    reader.onload = () => setTagFilePreview(String(reader.result ?? ""));
    reader.readAsDataURL(file);
  };

  const saveTag = async () => {
    if (!tagFile && !tagSourceUrl) {
      toast.error("اختر صورة من الجاليري أو ارفع صورة جديدة");
      return;
    }
    setBusy("tag");
    try {
      if (tagFile) {
        const formData = new FormData();
        formData.append("file", tagFile);
        formData.append("angle", tagAngle);
        formData.append("isAiGenerated", String(tagIsAi));
        if (tagColor) formData.append("color", tagColor);
        await axios.post(
          `/api/admin/products/${productId}/angle-tag`,
          formData
        );
        setTagFile(null);
        setTagFilePreview("");
      } else {
        await axios.post(`/api/admin/products/${productId}/angle-tag`, {
          imageUrl: tagSourceUrl,
          angle: tagAngle,
          isAiGenerated: tagIsAi,
        });
      }
      toast.success(`اتعلّمت زاوية ${aiAngleLabel(tagAngle)} على الصورة`);
      onSaved?.();
    } catch (error) {
      toast.error(errorMessage(error, "تعذر حفظ تعليم الزاوية"));
    } finally {
      setBusy("");
    }
  };

  const untag = async (url: string) => {
    setBusy(`untag-${url}`);
    try {
      await axios.delete(`/api/admin/products/${productId}/angle-tag`, {
        data: { imageUrl: url },
      });
      toast.success("اتشال تعليم الزاوية — الصورة لسه في الجاليري");
      onSaved?.();
    } catch (error) {
      toast.error(errorMessage(error, "تعذر إزالة التعليم"));
    } finally {
      setBusy("");
    }
  };

  // ---- Product video ----
  const videoFileRef = useRef<HTMLInputElement>(null);
  const uploadVideo = async (file: File | undefined) => {
    if (!file) return;
    setBusy("video");
    try {
      const formData = new FormData();
      formData.append("file", file);
      await axios.post(`/api/admin/products/${productId}/video`, formData);
      toast.success("اترفع فيديو المنتج");
      onSaved?.();
    } catch (error) {
      toast.error(errorMessage(error, "تعذر رفع الفيديو"));
    } finally {
      setBusy("");
      if (videoFileRef.current) videoFileRef.current.value = "";
    }
  };

  const removeVideo = async () => {
    setBusy("video-remove");
    try {
      await axios.delete(`/api/admin/products/${productId}/video`);
      toast.success("اتشال فيديو المنتج");
      onSaved?.();
    } catch (error) {
      toast.error(errorMessage(error, "تعذر إزالة الفيديو"));
    } finally {
      setBusy("");
    }
  };

  // ---- Model info ----
  const [modelInfoDraft, setModelInfoDraft] = useState<string>(
    modelInfo ?? ""
  );
  const saveModelInfo = async () => {
    setBusy("model-info");
    try {
      await axios.put(`/api/admin/products/${productId}/creative`, {
        modelInfo: modelInfoDraft,
      });
      toast.success("اتحفظت ملحوظة الموديل");
      onSaved?.();
    } catch (error) {
      toast.error(errorMessage(error, "تعذر حفظ ملحوظة الموديل"));
    } finally {
      setBusy("");
    }
  };

  // ---- Complete the look ----
  const [catalog, setCatalog] = useState<Product[]>([]);
  const [lookIds, setLookIds] = useState<string[]>(completeLookIds ?? []);
  const [lookSearch, setLookSearch] = useState<string>("");

  useEffect(() => {
    axios
      .get("/api/product", { params: { view: "picker" } })
      .then((res) => setCatalog(Array.isArray(res.data) ? res.data : []))
      .catch(() => setCatalog([]));
  }, []);

  // ZOMA scale: the picker list is bounded (newest 100); typing
  // searches the whole catalog in the DB and merges the results, so
  // product #501+ is still pickable for «كمّل اللوك».
  useEffect(() => {
    const query = lookSearch.trim();
    if (query.length < 2) return;
    const timer = setTimeout(() => {
      axios
        .get("/api/product", { params: { view: "picker", search: query } })
        .then((res) => {
          const found: Product[] = Array.isArray(res.data) ? res.data : [];
          if (found.length === 0) return;
          setCatalog((prev) => {
            const byId = new Map(prev.map((p) => [p.id, p]));
            for (const product of found) byId.set(product.id, product);
            return Array.from(byId.values());
          });
        })
        .catch(() => undefined);
    }, 300);
    return () => clearTimeout(timer);
  }, [lookSearch]);

  const catalogById = useMemo(
    () => new Map(catalog.map((p) => [p.id, p])),
    [catalog]
  );
  const lookResults = useMemo(() => {
    const query = lookSearch.trim();
    return catalog
      .filter((p) => p.id !== productId)
      .filter((p) => !query || p.title.includes(query))
      .slice(0, 24);
  }, [catalog, lookSearch, productId]);

  const toggleLook = (id: string) => {
    setLookIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= COMPLETE_LOOK_MAX) {
        toast.error(`الحد الأقصى ${COMPLETE_LOOK_MAX} منتجات في «كمّل اللوك»`);
        return prev;
      }
      return [...prev, id];
    });
  };

  const saveLook = async () => {
    setBusy("look");
    try {
      await axios.put(`/api/admin/products/${productId}/creative`, {
        completeLookIds: lookIds,
      });
      toast.success("اتحفظت منتجات «كمّل اللوك»");
      onSaved?.();
    } catch (error) {
      toast.error(errorMessage(error, "تعذر حفظ «كمّل اللوك»"));
    } finally {
      setBusy("");
    }
  };

  // ---- Editorial blocks ----
  const [blocks, setBlocks] = useState<BlockDraft[]>(() =>
    [...(editorialBlocks ?? [])]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((b) => ({
        imageUrl: b.imageUrl ?? "",
        heading: b.heading ?? "",
        text: b.text ?? "",
      }))
  );

  const patchBlock = (index: number, patch: Partial<BlockDraft>) =>
    setBlocks((prev) =>
      prev.map((b, i) => (i === index ? { ...b, ...patch } : b))
    );

  const moveBlock = (index: number, direction: -1 | 1) =>
    setBlocks((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });

  const uploadBlockImage = async (index: number, file: File | undefined) => {
    if (!file) return;
    setBusy(`block-image-${index}`);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await axios.post(
        `/api/admin/products/${productId}/editorial-image`,
        formData
      );
      patchBlock(index, { imageUrl: String(res.data.url ?? "") });
      toast.success("اترفعت صورة البلوك — احفظ البلوكات عشان تتنشر");
    } catch (error) {
      toast.error(errorMessage(error, "تعذر رفع صورة البلوك"));
    } finally {
      setBusy("");
    }
  };

  const saveBlocks = async () => {
    setBusy("blocks");
    try {
      const res = await axios.put(
        `/api/admin/products/${productId}/creative`,
        {
          editorialBlocks: blocks.map((b) => ({
            imageUrl: b.imageUrl || null,
            heading: b.heading,
            text: b.text,
          })),
        }
      );
      const saved = (res.data?.editorialBlocks ?? []) as EditorialBlock[];
      setBlocks(
        saved.map((b) => ({
          imageUrl: b.imageUrl ?? "",
          heading: b.heading ?? "",
          text: b.text ?? "",
        }))
      );
      toast.success("اتحفظت بلوكات العرض");
      onSaved?.();
    } catch (error) {
      toast.error(errorMessage(error, "تعذر حفظ بلوكات العرض"));
    } finally {
      setBusy("");
    }
  };

  const saveButton = (key: string, label: string, onClick: () => void) => (
    <Button type="button" disabled={busy !== ""} onClick={onClick}>
      {busy === key ? <Loader2 size={16} className="animate-spin" /> : null}
      {label}
    </Button>
  );

  return (
    <>
      {/* Manual angle tagging */}
      <section className={sectionClass}>
        <h3 className="flex items-center gap-2 text-lg font-black">
          <Rotate3d size={20} className="text-brand" />
          علّم زوايا صور الموديل بنفسك
        </h3>
        <p className="mt-1 text-sm text-neutral-600">
          لو ولّدت صور موديل برّه (بكريديت مجاني) أو صوّرتها بنفسك، ارفعها
          هنا وعلّم زاوية كل صورة. 3 زوايا متعلّمة أو أكتر تفعّل «اسحب
          للتدوير» في صفحة المنتج — من غير ما تدفع حاجة.
        </p>

        <div className="mt-4">
          <p className="mb-2 text-sm font-black">
            الزوايا المتعلّمة دلوقتي: {frames.length} من {AI_ANGLES.length}
            {frames.length >= 3
              ? " — «اسحب للتدوير» مفعّلة ✓"
              : ` — محتاج ${3 - frames.length} زاوية كمان عشان التدوير يشتغل`}
          </p>
          {frames.length > 0 ? (
            <div className="flex flex-wrap gap-3">
              {frames.map((frame) => (
                <div
                  key={frame.url}
                  className="border-2 border-ink bg-white p-2"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={resolveImageUrl(frame.url) ?? ""}
                    alt={`زاوية ${aiAngleLabel(frame.angle)}`}
                    className="h-20 w-16 object-cover"
                  />
                  <p className="mt-1 text-center text-xs font-black">
                    {aiAngleLabel(frame.angle)}
                    {frame.isAiGenerated ? " · AI" : ""}
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="mt-1 w-full"
                    disabled={busy !== ""}
                    onClick={() => untag(frame.url)}
                  >
                    شيل التعليم
                  </Button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-neutral-600">
              لسه مفيش زوايا متعلّمة على المنتج ده.
            </p>
          )}
        </div>

        <div className="mt-5 space-y-4">
          <div>
            <p className="mb-2 text-sm font-black">
              اختر صورة من الجاليري أو ارفع واحدة جديدة
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {gallery.map((img) => (
                <button
                  key={img.url}
                  type="button"
                  onClick={() => {
                    setTagSourceUrl(img.url);
                    setTagFile(null);
                    setTagFilePreview("");
                    if (img.angle) setTagAngle(img.angle as AiAngle);
                    setTagIsAi(Boolean(img.isAiGenerated));
                  }}
                  className={`relative h-16 w-16 overflow-hidden border-2 ${
                    tagSourceUrl === img.url && !tagFile
                      ? "border-brand ring-2 ring-brand"
                      : "border-ink"
                  }`}
                  aria-label="اختيار صورة للتعليم"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={resolveImageUrl(img.url) ?? ""}
                    alt="صورة من الجاليري"
                    className="h-full w-full object-cover"
                  />
                  {img.angle && (
                    <span className="absolute bottom-0 right-0 bg-brand px-1 text-[10px] font-bold text-white">
                      {aiAngleLabel(img.angle)}
                    </span>
                  )}
                </button>
              ))}
              <button
                type="button"
                onClick={() => tagFileRef.current?.click()}
                className="flex h-16 w-16 items-center justify-center border-2 border-dashed border-ink bg-white px-1 text-center text-xs font-bold"
              >
                ارفع صورة جديدة
              </button>
              <input
                ref={tagFileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => pickTagFile(e.target.files?.[0])}
              />
              {tagFilePreview && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={tagFilePreview}
                  alt="الصورة الجديدة"
                  className="h-16 w-16 border-2 border-brand object-cover ring-2 ring-brand"
                />
              )}
            </div>
          </div>

          <div>
            <p className="mb-2 text-sm font-black">زاوية الصورة دي</p>
            <div className="flex flex-wrap gap-2">
              {AI_ANGLES.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setTagAngle(a.id)}
                  className={chipClass(tagAngle === a.id)}
                >
                  {a.label}
                </button>
              ))}
            </div>
            {replacingOther && (
              <p className="mt-2 text-sm font-bold text-brand">
                الزاوية دي متعلّمة على صورة تانية — الحفظ هيبدّلها بالصورة
                دي (الصورة القديمة هتفضل في الجاليري من غير تعليم).
              </p>
            )}
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-sm font-bold">
            <input
              type="checkbox"
              checked={tagIsAi}
              onChange={(e) => setTagIsAi(e.target.checked)}
              className="h-4 w-4"
            />
            الصورة دي مولّدة بالذكاء الاصطناعي (هيظهر تنبيه للعميل إنها صورة
            توضيحية)
          </label>

          {tagFile && (colors?.length ?? 0) > 0 && (
            <div>
              <p className="mb-2 text-sm font-black">لون الصورة الجديدة</p>
              <select
                value={tagColor}
                onChange={(e) => setTagColor(e.target.value)}
                className="flex h-10 w-64 max-w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                aria-label="لون الصورة الجديدة"
              >
                <option value="">عام — يظهر مع كل الألوان</option>
                {(colors ?? []).map((colorName) => (
                  <option key={colorName} value={colorName}>
                    {colorName}
                  </option>
                ))}
              </select>
            </div>
          )}

          {saveButton("tag", "احفظ تعليم الزاوية", saveTag)}
        </div>
      </section>

      {/* Product video */}
      <section className={sectionClass}>
        <h3 className="flex items-center gap-2 text-lg font-black">
          <Clapperboard size={20} className="text-brand" />
          فيديو المنتج
        </h3>
        <p className="mt-1 text-sm text-neutral-600">
          فيديو واحد قصير للمنتج (MP4 أو WebM أو MOV، لحد 50 ميجا). الأحسن
          يكون قصير وعمودي عشان يبان حلو على الموبايل.
        </p>
        {videoUrl ? (
          <div className="mt-4 space-y-3">
            <video
              src={resolveImageUrl(videoUrl) ?? ""}
              controls
              className="max-h-80 w-full max-w-sm border-2 border-ink bg-black"
            />
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={busy !== ""}
                onClick={() => videoFileRef.current?.click()}
              >
                بدّل الفيديو
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={busy !== ""}
                onClick={removeVideo}
              >
                {busy === "video-remove" ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <Trash2 size={16} />
                )}
                شيل الفيديو
              </Button>
            </div>
          </div>
        ) : (
          <div className="mt-4">
            <Button
              type="button"
              disabled={busy !== ""}
              onClick={() => videoFileRef.current?.click()}
            >
              {busy === "video" ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Clapperboard size={16} />
              )}
              ارفع فيديو
            </Button>
          </div>
        )}
        <input
          ref={videoFileRef}
          type="file"
          accept="video/mp4,video/webm,video/quicktime,.mov"
          className="hidden"
          onChange={(e) => uploadVideo(e.target.files?.[0])}
        />
      </section>

      {/* Model info */}
      <section className={sectionClass}>
        <h3 className="flex items-center gap-2 text-lg font-black">
          <Ruler size={20} className="text-brand" />
          ملحوظة الموديل والمقاس
        </h3>
        <p className="mt-1 text-sm text-neutral-600">
          سطر يساعد العميل يختار مقاسه، مثال: «الموديل طوله 180 سم ولابس
          مقاس L». سيبه فاضي لو مش عايز ملحوظة تظهر.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Input
            value={modelInfoDraft}
            maxLength={MODEL_INFO_MAX_LENGTH}
            onChange={(e) => setModelInfoDraft(e.target.value)}
            placeholder="الموديل طوله … ولابس مقاس …"
            className="min-w-64 flex-1"
            aria-label="ملحوظة الموديل"
          />
          {saveButton("model-info", "احفظ الملحوظة", saveModelInfo)}
        </div>
      </section>

      {/* Complete the look */}
      <section className={sectionClass}>
        <h3 className="flex items-center gap-2 text-lg font-black">
          <Shirt size={20} className="text-brand" />
          كمّل اللوك
        </h3>
        <p className="mt-1 text-sm text-neutral-600">
          مش لازم تعمل حاجة هنا: الموقع بيقترح لوحده قطع تكمل اللوك
          (بنطلون مع التيشيرت مثلًا) وبيعرضها للعميل بسعر إجمالي وزرار
          يضيف اللوك كله. لو اخترت منتجات بنفسك هنا، اختياراتك هي اللي
          هتظهر بدل الاقتراح التلقائي. الحد الأقصى {COMPLETE_LOOK_MAX}{" "}
          منتجات.
        </p>
        <p className="mt-3 text-sm font-black">
          المختار: {lookIds.length} من {COMPLETE_LOOK_MAX}
        </p>
        {lookIds.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2">
            {lookIds.map((id) => {
              const product = catalogById.get(id);
              return (
                <span
                  key={id}
                  className="flex items-center gap-2 border-2 border-ink bg-white px-2 py-1 text-sm font-bold"
                >
                  {product?.imageURLs?.[0] && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={resolveImageUrl(product.imageURLs[0]) ?? ""}
                      alt=""
                      className="h-8 w-8 object-cover"
                    />
                  )}
                  {product?.title ?? "منتج محذوف"}
                  <button
                    type="button"
                    aria-label="إزالة من كمّل اللوك"
                    className="font-black text-red-600"
                    onClick={() => toggleLook(id)}
                  >
                    ×
                  </button>
                </span>
              );
            })}
          </div>
        )}
        <Input
          value={lookSearch}
          onChange={(e) => setLookSearch(e.target.value)}
          placeholder="دوّر باسم المنتج…"
          className="mt-4"
          aria-label="بحث في المنتجات"
        />
        <div className="mt-3 grid max-h-72 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">
          {lookResults.map((product) => {
            const selected = lookIds.includes(product.id);
            return (
              <button
                key={product.id}
                type="button"
                onClick={() => toggleLook(product.id)}
                className={`flex items-center gap-2 border-2 p-2 text-start text-sm font-bold ${
                  selected
                    ? "border-brand bg-white ring-2 ring-brand"
                    : "border-ink bg-white hover:bg-paper"
                }`}
              >
                {product.imageURLs?.[0] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={resolveImageUrl(product.imageURLs[0]) ?? ""}
                    alt=""
                    className="h-10 w-10 shrink-0 object-cover"
                  />
                ) : (
                  <span className="h-10 w-10 shrink-0 bg-paper" />
                )}
                <span className="min-w-0">
                  <span className="block truncate">{product.title}</span>
                  <span className="block text-xs text-neutral-500">
                    {product.category}
                    {selected ? " · مختار ✓" : ""}
                  </span>
                </span>
              </button>
            );
          })}
          {lookResults.length === 0 && (
            <p className="text-sm text-neutral-600">
              مفيش منتجات مطابقة للبحث ده.
            </p>
          )}
        </div>
        <div className="mt-4">
          {saveButton("look", "احفظ «كمّل اللوك»", saveLook)}
        </div>
      </section>

      {/* Editorial blocks */}
      <section className={sectionClass}>
        <h3 className="flex items-center gap-2 text-lg font-black">
          <Palette size={20} className="text-brand" />
          بلوكات عرض إضافية
        </h3>
        <p className="mt-1 text-sm text-neutral-600">
          أقسام تحت صور المنتج تحكي عن الخامة أو التفاصيل: صورة (اختيارية)
          + عنوان + نص. رتّبها بالأسهم، لحد {EDITORIAL_BLOCKS_MAX} بلوك.
          البلوك الفاضي خالص بيتمسح عند الحفظ.
        </p>
        <div className="mt-4 space-y-4">
          {blocks.map((block, index) => (
            <div key={index} className="border-2 border-ink bg-white p-3">
              <div className="mb-3 flex items-center justify-between">
                <p className="text-sm font-black">بلوك {index + 1}</p>
                <div className="flex gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={index === 0 || busy !== ""}
                    onClick={() => moveBlock(index, -1)}
                    aria-label="حرّك البلوك لفوق"
                  >
                    <ArrowUp size={14} />
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={index === blocks.length - 1 || busy !== ""}
                    onClick={() => moveBlock(index, 1)}
                    aria-label="حرّك البلوك لتحت"
                  >
                    <ArrowDown size={14} />
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy !== ""}
                    onClick={() =>
                      setBlocks((prev) => prev.filter((_, i) => i !== index))
                    }
                    aria-label="امسح البلوك"
                  >
                    <Trash2 size={14} />
                  </Button>
                </div>
              </div>
              <div className="flex flex-wrap items-start gap-3">
                <div className="flex flex-col items-center gap-2">
                  {block.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={resolveImageUrl(block.imageUrl) ?? ""}
                      alt="صورة البلوك"
                      className="h-24 w-24 border-2 border-ink object-cover"
                    />
                  ) : (
                    <div className="flex h-24 w-24 items-center justify-center border-2 border-dashed border-ink text-center text-xs font-bold text-neutral-500">
                      من غير صورة
                    </div>
                  )}
                  <label className="cursor-pointer text-sm font-bold text-brand underline">
                    {busy === `block-image-${index}`
                      ? "جاري الرفع…"
                      : block.imageUrl
                        ? "بدّل الصورة"
                        : "ارفع صورة"}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      disabled={busy !== ""}
                      onChange={(e) =>
                        uploadBlockImage(index, e.target.files?.[0])
                      }
                    />
                  </label>
                  {block.imageUrl && (
                    <button
                      type="button"
                      className="text-sm font-bold text-red-600"
                      onClick={() => patchBlock(index, { imageUrl: "" })}
                    >
                      شيل الصورة
                    </button>
                  )}
                </div>
                <div className="min-w-64 flex-1 space-y-2">
                  <Input
                    value={block.heading}
                    maxLength={120}
                    onChange={(e) =>
                      patchBlock(index, { heading: e.target.value })
                    }
                    placeholder="عنوان البلوك (اختياري) — مثال: خامة قطن تقيلة"
                    aria-label={`عنوان بلوك ${index + 1}`}
                  />
                  <textarea
                    value={block.text}
                    maxLength={2000}
                    rows={3}
                    onChange={(e) =>
                      patchBlock(index, { text: e.target.value })
                    }
                    placeholder="نص البلوك (اختياري)…"
                    aria-label={`نص بلوك ${index + 1}`}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  />
                </div>
              </div>
            </div>
          ))}
          {blocks.length === 0 && (
            <p className="text-sm text-neutral-600">
              لسه مفيش بلوكات — زوّد أول بلوك من الزرار اللي تحت.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={blocks.length >= EDITORIAL_BLOCKS_MAX || busy !== ""}
              onClick={() =>
                setBlocks((prev) => [
                  ...prev,
                  { imageUrl: "", heading: "", text: "" },
                ])
              }
            >
              زوّد بلوك
            </Button>
            {saveButton("blocks", "احفظ البلوكات", saveBlocks)}
          </div>
        </div>
      </section>
    </>
  );
};

export default CreativeDisplayPanel;
