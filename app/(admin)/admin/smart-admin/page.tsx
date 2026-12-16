"use client";

import { useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";

import {
  FORECAST_STATE_LABELS,
  reorderCsv,
  reorderWhatsAppText,
  type ForecastSettings,
  type ProductForecast,
} from "@/lib/inventory-forecast";
import {
  BRACKET_PLACEHOLDER_ERROR,
  hasBracketPlaceholder,
  type GeneratedCopy,
} from "@/lib/auto-copy";

// Smart-admin phase: «المخزون الذكي» — what to reorder and when,
// from real sales velocity, plus the missing-copy review queue.
// Plain Egyptian Arabic, one clear action per row.

interface MissingCopyRow {
  id: string;
  title: string;
  category: string;
  image: string | null;
  generated: GeneratedCopy;
}

const STATE_STYLE: Record<string, string> = {
  sold_out_selling: "bg-red-600 text-white",
  order_now: "bg-red-100 text-red-800",
  order_soon: "bg-amber-100 text-amber-900",
  stagnant: "bg-neutral-200 text-neutral-700",
  ok: "bg-emerald-100 text-emerald-800",
};

export default function SmartAdminPage() {
  const [settings, setSettings] = useState<ForecastSettings>({
    leadTimeDays: 7,
    coverDays: 30,
  });
  const [forecasts, setForecasts] = useState<ProductForecast[]>([]);
  const [missing, setMissing] = useState<MissingCopyRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [drafts, setDrafts] = useState<Record<string, GeneratedCopy>>({});
  const [openId, setOpenId] = useState<string | null>(null);

  const load = async () => {
    try {
      const { data } = await axios.get("/api/admin/smart-admin");
      setSettings(data.settings);
      setForecasts(data.forecasts ?? []);
      setMissing(data.missingCopy ?? []);
    } catch {
      toast.error("معرفناش نجيب البيانات، حاول تاني");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const saveSettings = async () => {
    try {
      await axios.put("/api/admin/smart-admin", settings);
      toast.success("اتحفظت الإعدادات، بنعيد الحساب");
      setLoading(true);
      await load();
    } catch (e) {
      const msg =
        (e as { response?: { data?: { error?: string } } })?.response?.data
          ?.error ?? "حصل خطأ";
      toast.error(msg);
    }
  };

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(label);
    } catch {
      toast.error("النسخ ما نفعش من المتصفح ده");
    }
  };

  const downloadCsv = () => {
    const blob = new Blob([reorderCsv(forecasts)], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "reorder-list.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const approveCopy = async (row: MissingCopyRow) => {
    const draft = drafts[row.id] ?? row.generated;
    if (
      hasBracketPlaceholder(draft.description) ||
      hasBracketPlaceholder(draft.seoTitle) ||
      hasBracketPlaceholder(draft.seoDescription)
    ) {
      toast.error(BRACKET_PLACEHOLDER_ERROR);
      return;
    }
    try {
      await axios.post("/api/admin/smart-admin", {
        productId: row.id,
        description: draft.description,
        seoTitle: draft.seoTitle,
        seoDescription: draft.seoDescription,
      });
      toast.success(`اتحفظ وصف «${row.title}»`);
      setMissing((m) => m.filter((x) => x.id !== row.id));
      setOpenId(null);
    } catch {
      toast.error("الحفظ ما نفعش، حاول تاني");
    }
  };

  if (loading) return <div className="p-6 font-bold">بنحسب المخزون…</div>;

  return (
    <div className="p-4 md:p-6 w-full max-w-5xl">
      <h1 className="text-2xl font-black">المخزون الذكي</h1>
      <p className="text-sm text-neutral-600 mt-1">
        بنحسب سرعة بيع كل منتج من طلباتك الحقيقية، ونقولك تطلب إيه وإمتى
        قبل ما يخلص.
      </p>

      <section className="mt-5 border-2 border-neutral-800 bg-white p-4">
        <h2 className="font-black">إعدادات مرة واحدة</h2>
        <div className="mt-3 flex flex-wrap gap-4 items-end">
          <label className="text-sm font-bold">
            المصنع بياخد كام يوم عشان يسلّم؟
            <input
              type="number"
              min={1}
              max={90}
              value={settings.leadTimeDays}
              onChange={(e) =>
                setSettings((s) => ({ ...s, leadTimeDays: Number(e.target.value) }))
              }
              className="mt-1 block w-28 border-2 border-neutral-300 px-3 py-2"
            />
          </label>
          <label className="text-sm font-bold">
            الطلبية تكفي كام يوم؟
            <input
              type="number"
              min={7}
              max={180}
              value={settings.coverDays}
              onChange={(e) =>
                setSettings((s) => ({ ...s, coverDays: Number(e.target.value) }))
              }
              className="mt-1 block w-28 border-2 border-neutral-300 px-3 py-2"
            />
          </label>
          <button
            onClick={saveSettings}
            className="bg-neutral-900 text-white font-black px-5 py-2.5"
          >
            احفظ وأعد الحساب
          </button>
        </div>
      </section>

      <div className="mt-5 flex flex-wrap gap-3">
        <button
          onClick={() =>
            copyText(reorderWhatsAppText(forecasts), "اتنسخت طلبية الواتساب، الصقها للمصنع")
          }
          className="bg-emerald-600 text-white font-black px-5 py-2.5"
        >
          انسخ طلبية واتساب للمصنع
        </button>
        <button
          onClick={downloadCsv}
          className="border-2 border-neutral-800 font-black px-5 py-2.5 bg-white"
        >
          نزّل قائمة الطلب Excel
        </button>
      </div>

      <section className="mt-5 space-y-3">
        {forecasts.length === 0 && (
          <p className="text-neutral-500 font-bold">مفيش منتجات لسه.</p>
        )}
        {forecasts.map((f) => (
          <article key={f.productId} className="border-2 border-neutral-200 bg-white p-4">
            <div className="flex flex-wrap items-center gap-3">
              <h3 className="font-black">{f.title}</h3>
              <span className={`px-2 py-0.5 text-xs font-black ${STATE_STYLE[f.state]}`}>
                {FORECAST_STATE_LABELS[f.state]}
                {f.state === "order_soon" && f.orderWithinDays
                  ? ` — خلال ${f.orderWithinDays} يوم`
                  : ""}
              </span>
              {f.lowData && f.sold30 > 0 && (
                <span className="text-xs font-bold text-neutral-500">بيانات قليلة</span>
              )}
            </div>
            <p className="mt-2 text-sm">
              المخزون <b>{f.stock}</b> • اتباع آخر 30 يوم <b>{f.sold30}</b>
              {f.daysLeft !== null && (
                <>
                  {" "}• يكفي حوالي <b>{f.daysLeft} يوم</b>
                </>
              )}
              {f.suggestedQty > 0 && (
                <>
                  {" "}• اطلب <b>{f.suggestedQty} قطعة</b>
                </>
              )}
            </p>
            <p className="mt-1 text-sm text-neutral-600">{f.note}</p>
            {f.sizes.some((s) => s.suggestedQty > 0) && (
              <p className="mt-1 text-sm">
                المقاسات اللي هتخلص الأول:{" "}
                {f.sizes
                  .filter((s) => s.suggestedQty > 0)
                  .map((s) => `${s.size} (اطلب ${s.suggestedQty})`)
                  .join("، ")}
              </p>
            )}
          </article>
        ))}
      </section>

      <section className="mt-8">
        <h2 className="text-xl font-black">
          منتجات ناقصها وصف ({missing.length})
        </h2>
        <p className="text-sm text-neutral-600 mt-1">
          الوصف بيتكتب من بيانات المنتج الحقيقية بس. راجع وعدّل، ومفيش حاجة
          بتتحفظ غير بموافقتك.
        </p>
        <div className="mt-4 space-y-3">
          {missing.length === 0 && (
            <p className="font-bold text-emerald-700">كل المنتجات ليها وصف وSEO ✓</p>
          )}
          {missing.map((row) => {
            const draft = drafts[row.id] ?? row.generated;
            const open = openId === row.id;
            const set = (patch: Partial<GeneratedCopy>) =>
              setDrafts((d) => ({ ...d, [row.id]: { ...draft, ...patch } }));
            return (
              <article key={row.id} className="border-2 border-neutral-200 bg-white p-4">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="font-black">{row.title}</h3>
                  <button
                    onClick={() => setOpenId(open ? null : row.id)}
                    className="border-2 border-neutral-800 font-black px-4 py-1.5 bg-white"
                  >
                    {open ? "اقفل" : "راجع الوصف"}
                  </button>
                </div>
                {open && (
                  <div className="mt-3 space-y-3">
                    <label className="block text-sm font-bold">
                      وصف المنتج
                      <textarea
                        value={draft.description}
                        onChange={(e) => set({ description: e.target.value })}
                        rows={6}
                        className="mt-1 w-full border-2 border-neutral-300 p-3 font-normal"
                      />
                    </label>
                    <label className="block text-sm font-bold">
                      عنوان SEO
                      <input
                        value={draft.seoTitle}
                        onChange={(e) => set({ seoTitle: e.target.value })}
                        className="mt-1 w-full border-2 border-neutral-300 px-3 py-2 font-normal"
                      />
                    </label>
                    <label className="block text-sm font-bold">
                      وصف SEO
                      <textarea
                        value={draft.seoDescription}
                        onChange={(e) => set({ seoDescription: e.target.value })}
                        rows={2}
                        className="mt-1 w-full border-2 border-neutral-300 p-3 font-normal"
                      />
                    </label>
                    <p className="text-xs text-neutral-500">
                      كلمات مفتاحية مقترحة: {draft.keywords.join("، ")} • نص
                      الصورة البديل: {draft.altText}
                    </p>
                    <button
                      onClick={() => approveCopy(row)}
                      className="bg-neutral-900 text-white font-black px-5 py-2.5"
                    >
                      اعتمد واحفظ
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
