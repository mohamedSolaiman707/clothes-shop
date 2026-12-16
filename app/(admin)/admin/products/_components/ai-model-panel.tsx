"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { Loader2, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import { normalizeProductImages, resolveImageUrl } from "@/lib/images";
import {
  AI_ANGLES,
  AI_BACKGROUNDS,
  AI_MODEL_PRESETS,
  aiAngleLabel,
  estimateAiCostUsd,
  estimateAiCredits,
  type AiAngle,
  type AiBackground,
  type AiModelPreset,
} from "@/lib/ai-model-shared";
import type { ProductImage } from "@/types";

// AI model-photo phase: admin panel on the product edit page. The
// owner picks a flat garment photo (existing gallery image or a fresh
// upload), a model preset, a background and the angles to generate.
// Results are previewed next to the source and NOTHING reaches the
// gallery without an explicit approval click per angle.

type AngleJob = {
  angle: AiAngle;
  predictionId?: string;
  status: "idle" | "starting" | "processing" | "completed" | "failed";
  outputUrl?: string;
  approved?: boolean;
  approving?: boolean;
};

type Props = {
  productId: string;
  imageURLs: string[];
  images?: ProductImage[];
  onApproved?: () => void;
};

const AiModelPanel = ({ productId, imageURLs, images, onApproved }: Props) => {
  const gallery = useMemo(
    () => normalizeProductImages({ imageURLs, images }),
    [imageURLs, images]
  );
  const [configured, setConfigured] = useState<boolean | null>(null);
  // Paid-panel gate (default OFF): panel stays hidden until the
  // admin enables it in settings. null = not loaded yet (hidden,
  // so it never flashes before the gate answer arrives).
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string>(gallery[0]?.url ?? "");
  const [sourceData, setSourceData] = useState<string>("");
  const [sourcePreview, setSourcePreview] = useState<string>("");
  const [preset, setPreset] = useState<AiModelPreset>("young-man");
  const [background, setBackground] = useState<AiBackground>("studio");
  const [angles, setAngles] = useState<AiAngle[]>(["front", "back"]);
  const [jobs, setJobs] = useState<AngleJob[]>([]);
  const [generating, setGenerating] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    axios
      .get("/api/admin/ai-model/config")
      .then((res) => {
        setConfigured(Boolean(res.data?.configured));
        setEnabled(res.data?.enabled === true);
      })
      .catch(() => {
        setConfigured(false);
        setEnabled(false);
      });
  }, []);

  const sourceColor =
    gallery.find((img) => img.url === sourceUrl)?.color ?? null;
  const credits = estimateAiCredits(angles.length);
  const costUsd = estimateAiCostUsd(angles.length);

  const toggleAngle = (angle: AiAngle) =>
    setAngles((prev) =>
      prev.includes(angle) ? prev.filter((a) => a !== angle) : [...prev, angle]
    );

  const onPickFile = (file: File | undefined) => {
    if (!file) return;
    if (file.size > 9_000_000) {
      toast.error("صورة المصدر كبيرة جدًا (الحد حوالي 9 ميجا)");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const data = String(reader.result ?? "");
      setSourceData(data);
      setSourcePreview(data);
      setSourceUrl("");
    };
    reader.readAsDataURL(file);
  };

  const startGeneration = useCallback(
    async (requested: AiAngle[]) => {
      if (requested.length === 0) {
        toast.error("اختر زاوية واحدة على الأقل");
        return;
      }
      if (!sourceData && !sourceUrl) {
        toast.error("اختر صورة مصدر أو ارفع صورة القطعة");
        return;
      }
      setGenerating(true);
      setJobs((prev) => {
        const others = prev.filter((j) => !requested.includes(j.angle));
        return [
          ...others,
          ...requested.map((angle) => ({ angle, status: "starting" as const })),
        ];
      });
      try {
        const res = await axios.post("/api/admin/ai-model/generate", {
          productId,
          sourceImageUrl: sourceData ? undefined : sourceUrl,
          sourceImageData: sourceData || undefined,
          preset,
          background,
          angles: requested,
        });
        const started = res.data.jobs as {
          angle: AiAngle;
          predictionId: string;
        }[];
        setJobs((prev) =>
          prev.map((job) => {
            const match = started.find((s) => s.angle === job.angle);
            return match
              ? { ...job, predictionId: match.predictionId, status: "processing" }
              : job;
          })
        );
        toast.success("بدأ التوليد، النتائج هتظهر هنا خلال ثواني");
      } catch (error) {
        const message =
          (axios.isAxiosError(error) && error.response?.data?.error) ||
          "تعذر بدء التوليد";
        toast.error(String(message));
        setJobs((prev) =>
          prev.map((job) =>
            requested.includes(job.angle) ? { ...job, status: "failed" } : job
          )
        );
      } finally {
        setGenerating(false);
      }
    },
    [background, preset, productId, sourceData, sourceUrl]
  );

  // Poll pending predictions until each completes or fails.
  useEffect(() => {
    const pending = jobs.filter(
      (j) => j.status === "processing" && j.predictionId
    );
    if (pending.length === 0) return;
    const timer = setInterval(async () => {
      for (const job of pending) {
        try {
          const res = await axios.get("/api/admin/ai-model/status", {
            params: { id: job.predictionId },
          });
          const { status, output } = res.data as {
            status: string;
            output: string[];
          };
          if (status === "completed" && output?.[0]) {
            setJobs((prev) =>
              prev.map((j) =>
                j.angle === job.angle
                  ? { ...j, status: "completed", outputUrl: output[0] }
                  : j
              )
            );
          } else if (status === "failed") {
            setJobs((prev) =>
              prev.map((j) =>
                j.angle === job.angle ? { ...j, status: "failed" } : j
              )
            );
            toast.error(
              `فشل توليد الزاوية ${aiAngleLabel(job.angle)} — لم يتم خصم كريديت`
            );
          }
        } catch {
          // Transient poll failure: keep polling, next tick retries.
        }
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [jobs]);

  const approve = async (job: AngleJob) => {
    if (!job.outputUrl) return;
    setJobs((prev) =>
      prev.map((j) => (j.angle === job.angle ? { ...j, approving: true } : j))
    );
    try {
      await axios.post("/api/admin/ai-model/approve", {
        productId,
        angle: job.angle,
        imageUrl: job.outputUrl,
        color: sourceData ? null : sourceColor,
      });
      setJobs((prev) =>
        prev.map((j) =>
          j.angle === job.angle ? { ...j, approved: true, approving: false } : j
        )
      );
      toast.success(`تم اعتماد صورة ${aiAngleLabel(job.angle)} وإضافتها للجاليري`);
      onApproved?.();
    } catch (error) {
      const message =
        (axios.isAxiosError(error) && error.response?.data?.error) ||
        "تعذر اعتماد الصورة";
      toast.error(String(message));
      setJobs((prev) =>
        prev.map((j) =>
          j.angle === job.angle ? { ...j, approving: false } : j
        )
      );
    }
  };

  const reject = (angle: AiAngle) =>
    setJobs((prev) => prev.filter((j) => j.angle !== angle));

  const chipClass = (active: boolean) =>
    `border-2 border-ink px-3 py-1.5 text-sm font-bold transition ${
      active ? "bg-brand text-white" : "bg-white text-ink hover:bg-paper"
    }`;

  if (enabled !== true) return null;

  return (
    <section className="mt-8 w-full max-w-3xl border-2 border-ink bg-paper p-4 shadow-hard sm:p-6">
      <h3 className="flex items-center gap-2 text-lg font-black">
        <Sparkles size={20} className="text-brand" />
        ولّد صور موديل بالذكاء الاصطناعي
      </h3>
      <p className="mt-1 text-sm text-neutral-600">
        ارفع صورة القطعة مفروشة أو على شماعة، وهنولّد صور موديل لابسها من
        زوايا مختلفة. مفيش صورة بتتنشر غير لما تعتمدها بنفسك.
      </p>

      {configured === false && (
        <div className="mt-4 border-2 border-brand bg-white p-3 text-sm font-bold">
          مفتاح FASHN غير مضبوط. هات مفتاح API من لوحة FASHN
          (app.fashn.ai/api) وحطه في متغير البيئة FASHN_API_KEY في ملف
          .env محليًا وفي Vercel للإنتاج، وبعدين حدّث الصفحة. المفتاح
          مبيتبعتش لحد ومبيظهرش في المتصفح.
        </div>
      )}

      <div className="mt-5 space-y-5">
        <div>
          <p className="mb-2 text-sm font-black">صورة المصدر (القطعة)</p>
          <div className="flex flex-wrap items-center gap-2">
            {gallery.map((img) => (
              <button
                key={img.url}
                type="button"
                onClick={() => {
                  setSourceUrl(img.url);
                  setSourceData("");
                  setSourcePreview("");
                }}
                className={`relative h-16 w-16 overflow-hidden border-2 ${
                  sourceUrl === img.url && !sourceData
                    ? "border-brand ring-2 ring-brand"
                    : "border-ink"
                }`}
                aria-label="اختيار صورة مصدر"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={resolveImageUrl(img.url) ?? ""}
                  alt="صورة مصدر"
                  className="h-full w-full object-cover"
                />
                {img.isAiGenerated && (
                  <span className="absolute bottom-0 right-0 bg-brand px-1 text-[10px] font-bold text-white">
                    AI
                  </span>
                )}
              </button>
            ))}
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="flex h-16 w-16 items-center justify-center border-2 border-dashed border-ink bg-white text-xs font-bold"
            >
              ارفع صورة
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => onPickFile(e.target.files?.[0])}
            />
            {sourcePreview && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={sourcePreview}
                alt="صورة المصدر المرفوعة"
                className="h-16 w-16 border-2 border-brand object-cover ring-2 ring-brand"
              />
            )}
          </div>
        </div>

        <div>
          <p className="mb-2 text-sm font-black">الموديل</p>
          <div className="flex flex-wrap gap-2">
            {AI_MODEL_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPreset(p.id)}
                className={chipClass(preset === p.id)}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="mb-2 text-sm font-black">الخلفية</p>
          <div className="flex flex-wrap gap-2">
            {AI_BACKGROUNDS.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => setBackground(b.id)}
                className={chipClass(background === b.id)}
              >
                {b.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="mb-2 text-sm font-black">
            الزوايا (3 زوايا أو أكتر تفعّل «اسحب للتدوير» في صفحة المنتج)
          </p>
          <div className="flex flex-wrap gap-2">
            {AI_ANGLES.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => toggleAngle(a.id)}
                className={chipClass(angles.includes(a.id))}
              >
                {a.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            disabled={generating || configured === false}
            onClick={() => startGeneration(angles)}
          >
            {generating ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <Sparkles size={16} />
            )}
            ولّد الصور
          </Button>
          <p className="text-sm font-bold text-neutral-600">
            التكلفة التقديرية: {credits} كريديت (حوالي ${costUsd.toFixed(2)})
            — الفشل لا يخصم كريديت
          </p>
        </div>

        {jobs.length > 0 && (
          <div className="space-y-3">
            <p className="border-2 border-ink bg-white p-3 text-sm font-bold">
              قبل الاعتماد: قارن كل صورة بالقطعة الحقيقية — اللون والطباعة
              واللوجو لازم يكونوا مطابقين. الصورة المعتمدة بس هي اللي
              هتظهر للعملاء.
            </p>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {[...jobs]
                .sort(
                  (a, b) =>
                    AI_ANGLES.findIndex((x) => x.id === a.angle) -
                    AI_ANGLES.findIndex((x) => x.id === b.angle)
                )
                .map((job) => (
                  <div
                    key={job.angle}
                    className="border-2 border-ink bg-white p-2"
                  >
                    <p className="mb-2 text-center text-sm font-black">
                      {aiAngleLabel(job.angle)}
                    </p>
                    <div className="relative aspect-[3/4] w-full overflow-hidden bg-paper">
                      {job.outputUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={job.outputUrl}
                          alt={`صورة موديل ${aiAngleLabel(job.angle)}`}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full flex-col items-center justify-center gap-2 text-sm font-bold text-neutral-500">
                          {job.status === "failed" ? (
                            "فشل التوليد"
                          ) : (
                            <>
                              <Loader2 size={22} className="animate-spin" />
                              جاري التوليد…
                            </>
                          )}
                        </div>
                      )}
                    </div>
                    {job.status === "completed" && !job.approved && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          disabled={job.approving}
                          onClick={() => approve(job)}
                        >
                          {job.approving ? "جاري الحفظ…" : "اعتمد"}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => reject(job.angle)}
                        >
                          ارفض
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={generating}
                          onClick={() => startGeneration([job.angle])}
                        >
                          أعد التوليد
                        </Button>
                      </div>
                    )}
                    {job.approved && (
                      <p className="mt-2 text-center text-sm font-black text-brand">
                        تم الاعتماد ✓
                      </p>
                    )}
                    {job.status === "failed" && (
                      <div className="mt-2 text-center">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={generating}
                          onClick={() => startGeneration([job.angle])}
                        >
                          أعد المحاولة
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};

export default AiModelPanel;
