"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { Loader2, Ruler, Wand2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  FABRIC_STRETCH_LABELS,
  GARMENT_FIT_TYPE_LABELS,
  cleanGarmentMeasurements,
  sortFitSizes,
  type FabricStretch,
  type GarmentFitType,
  type GarmentMeasurement,
} from "@/lib/fit-engine";

// Fit Engine phase («مقاسك مضمون»): admin panel on the product edit
// page — cut type, fabric stretch and the REAL garment measurements
// per size, so the storefront can recommend a size from this
// product's own numbers instead of a general table. Visual pickers
// (shirt silhouettes), one row per size the product is sold in, and a
// one-tap auto-fill (+2cm per size from the first filled row) because
// measuring every size by hand is the part owners skip. Saves through
// its own admin route; the main edit form never touches these fields.

type Props = {
  productId: string;
  /** Size labels this product is sold in. */
  sizes: string[];
  fitType?: string | null;
  fabricStretch?: string | null;
  garmentMeasurements?: GarmentMeasurement[] | null;
  onSaved?: () => void;
};

type RowDraft = { size: string; chestCm: string; waistCm: string; lengthCm: string };

const chipClass = (active: boolean) =>
  `border-2 border-ink px-3 py-1.5 text-sm font-bold transition ${
    active ? "bg-brand text-white" : "bg-white text-ink hover:bg-paper"
  }`;

/** Shirt silhouette whose body width shows the cut. */
function ShirtSilhouette({ fitType }: { fitType: GarmentFitType }) {
  const half = fitType === "slim" ? 16 : fitType === "oversize" ? 30 : 22;
  const cx = 50;
  const path = [
    `M ${cx - 12} 14`,
    `L ${cx - half - 14} 30`,
    `L ${cx - half - 4} 44`,
    `L ${cx - half} 40`,
    `L ${cx - half} 88`,
    `L ${cx + half} 88`,
    `L ${cx + half} 40`,
    `L ${cx + half + 4} 44`,
    `L ${cx + half + 14} 30`,
    `L ${cx + 12} 14`,
    `C ${cx + 6} 20, ${cx - 6} 20, ${cx - 12} 14 Z`,
  ].join(" ");
  return (
    <svg viewBox="0 0 100 96" className="h-16 w-16" aria-hidden>
      <path d={path} fill="currentColor" opacity={0.85} />
    </svg>
  );
}

const FitMeasurementsPanel = ({
  productId,
  sizes,
  fitType: initialFitType,
  fabricStretch: initialStretch,
  garmentMeasurements,
  onSaved,
}: Props) => {
  const orderedSizes = useMemo(
    () => sortFitSizes(Array.from(new Set(sizes.map((s) => s.trim()).filter(Boolean)))),
    [sizes]
  );

  const [fitType, setFitType] = useState<GarmentFitType>(
    initialFitType === "slim" || initialFitType === "oversize"
      ? initialFitType
      : "regular"
  );
  const [stretch, setStretch] = useState<FabricStretch>(
    initialStretch === "low" || initialStretch === "high"
      ? initialStretch
      : "none"
  );
  const [rows, setRows] = useState<RowDraft[]>(() => {
    const saved = new Map(
      cleanGarmentMeasurements(garmentMeasurements).map((m) => [m.size, m])
    );
    return orderedSizes.map((size) => {
      const row = saved.get(size);
      return {
        size,
        chestCm: row?.chestCm != null ? String(row.chestCm) : "",
        waistCm: row?.waistCm != null ? String(row.waistCm) : "",
        lengthCm: row?.lengthCm != null ? String(row.lengthCm) : "",
      };
    });
  });
  const [saving, setSaving] = useState(false);
  // Draft protection: refetches (after saving the main form, which may
  // change the size list) re-sync rows only while the admin has not
  // typed anything here — a half-filled table is never wiped.
  const dirtyRef = useRef(false);
  const sizesKey = orderedSizes.join("|");
  const savedKey = JSON.stringify(garmentMeasurements ?? null);
  useEffect(() => {
    if (dirtyRef.current) return;
    const saved = new Map(
      cleanGarmentMeasurements(garmentMeasurements).map((m) => [m.size, m])
    );
    setRows(
      orderedSizes.map((size) => {
        const row = saved.get(size);
        return {
          size,
          chestCm: row?.chestCm != null ? String(row.chestCm) : "",
          waistCm: row?.waistCm != null ? String(row.waistCm) : "",
          lengthCm: row?.lengthCm != null ? String(row.lengthCm) : "",
        };
      })
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sizesKey, savedKey]);

  const filledCount = rows.filter(
    (row) => row.chestCm || row.waistCm || row.lengthCm
  ).length;

  const updateRow = (index: number, field: keyof RowDraft, value: string) => {
    dirtyRef.current = true;
    setRows((current) =>
      current.map((row, i) =>
        i === index
          ? { ...row, [field]: value.replace(/[^\d.]/g, "") }
          : row
      )
    );
  };

  // Auto-fill: from the first row with a chest value, +2cm chest/waist
  // and +1cm length per size up (and the reverse below it). The owner
  // edits any row afterwards — this is a starting point, and the panel
  // says to verify with a tape measure before saving.
  const autoFill = () => {
    const baseIndex = rows.findIndex((row) => row.chestCm);
    if (baseIndex === -1) {
      toast.error("اكتب عرض صدر مقاس واحد الأول وبعدين دوس تعبئة تلقائية");
      return;
    }
    const base = rows[baseIndex];
    const stepped = (value: string, step: number, perStep: number) =>
      value
        ? String(Math.round((Number(value) + step * perStep) * 10) / 10)
        : "";
    dirtyRef.current = true;
    setRows(
      rows.map((row, index) => {
        const step = index - baseIndex;
        return {
          size: row.size,
          chestCm: stepped(base.chestCm, step, 2),
          waistCm: base.waistCm ? stepped(base.waistCm, step, 2) : row.waistCm,
          lengthCm: base.lengthCm
            ? stepped(base.lengthCm, step, 1)
            : row.lengthCm,
        };
      })
    );
    toast.success("اتعبّت القياسات — راجعها بالمازورة قبل الحفظ");
  };

  const save = async () => {
    setSaving(true);
    try {
      await axios.put(`/api/admin/products/${productId}/fit`, {
        fitType,
        fabricStretch: stretch,
        measurements: rows.map((row) => ({
          size: row.size,
          chestCm: row.chestCm ? Number(row.chestCm) : null,
          waistCm: row.waistCm ? Number(row.waistCm) : null,
          lengthCm: row.lengthCm ? Number(row.lengthCm) : null,
        })),
      });
      toast.success(
        filledCount > 0
          ? "اتحفظت قياسات القطعة — الترشيح هيبقى على قياساتها الحقيقية"
          : "اتحفظ نوع القصّة — من غير قياسات الترشيح هيبقى تقريبي"
      );
      dirtyRef.current = false;
      onSaved?.();
    } catch (error: any) {
      toast.error(
        error?.response?.data?.error ?? "حدث خطأ أثناء حفظ قياسات القطعة"
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="mt-8 w-full max-w-3xl border-2 border-ink bg-paper p-4 shadow-hard sm:p-6">
      <h2 className="flex items-center gap-2 text-lg font-black">
        <Ruler size={22} strokeWidth={2.6} className="text-brand" aria-hidden />
        مقاسك مضمون — قياسات القطعة
      </h2>
      <p className="mt-2 text-sm font-semibold text-neutral-600">
        القياسات دي هي اللي بنرشّح بيها المقاس للعميلة. كل ما كانت حقيقية
        ومقاسة بالمازورة، كل ما الترشيح بقى أدق وقلّت الاستبدالات. من
        غيرها الترشيح بيبقى على جدول عام وبثقة أقل — وهنقول كده للعميلة
        بصراحة.
      </p>

      {/* Cut type — visual picker */}
      <h3 className="mt-5 font-black">نوع القصّة</h3>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {(Object.keys(GARMENT_FIT_TYPE_LABELS) as GarmentFitType[]).map(
          (type) => (
            <button
              key={type}
              type="button"
              aria-pressed={fitType === type}
              onClick={() => { dirtyRef.current = true; setFitType(type); }}
              className={`flex flex-col items-center gap-1 border-2 border-ink px-2 py-2 transition ${
                fitType === type
                  ? "bg-ink text-paper shadow-hard"
                  : "bg-white text-neutral-500 hover:bg-paper"
              }`}
            >
              <ShirtSilhouette fitType={type} />
              <span className="text-sm font-black">
                {GARMENT_FIT_TYPE_LABELS[type]}
              </span>
            </button>
          )
        )}
      </div>

      {/* Fabric stretch */}
      <h3 className="mt-5 font-black">مطاطية القماش</h3>
      <div className="mt-2 flex flex-wrap gap-2">
        {(Object.keys(FABRIC_STRETCH_LABELS) as FabricStretch[]).map(
          (value) => (
            <button
              key={value}
              type="button"
              aria-pressed={stretch === value}
              onClick={() => { dirtyRef.current = true; setStretch(value); }}
              className={chipClass(stretch === value)}
            >
              {FABRIC_STRETCH_LABELS[value]}
            </button>
          )
        )}
      </div>

      {/* Measurements table */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-black">
          قياسات كل مقاس (سم) — {filledCount} من {rows.length} مقاس متعبّي
        </h3>
        <button
          type="button"
          onClick={autoFill}
          className="inline-flex items-center gap-1.5 border-2 border-ink bg-white px-3 py-1.5 text-sm font-black shadow-hard transition hover:bg-paper"
        >
          <Wand2 size={16} aria-hidden />
          تعبئة تلقائية (+2 سم لكل مقاس)
        </button>
      </div>
      <p className="mt-1 text-sm font-semibold text-neutral-600">
        عرض الصدر والوسط: قيس القطعة وهي مفرودة على الترابيزة من تحت
        الإبط للإبط التاني (مش المحيط كله). الطول: من الكتف لآخر القطعة.
        سيب أي خانة فاضية لو مش عارفها — الصف الفاضي بيتمسح.
      </p>

      {rows.length === 0 ? (
        <p className="mt-3 border-2 border-ink bg-white p-3 text-sm font-bold">
          المنتج ده لسه ملوش مقاسات — ضيف المقاسات من فورم المنتج الأول
          وبعدين ارجع عبّي القياسات هنا.
        </p>
      ) : (
        <div className="mt-3 overflow-x-auto border-2 border-ink bg-white">
          <table className="w-full min-w-[480px] text-sm">
            <thead>
              <tr className="border-b-2 border-ink bg-paper text-start">
                <th className="px-3 py-2 text-start font-black">المقاس</th>
                <th className="px-3 py-2 text-start font-black">عرض الصدر</th>
                <th className="px-3 py-2 text-start font-black">عرض الوسط</th>
                <th className="px-3 py-2 text-start font-black">الطول</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={row.size} className="border-b border-ink/10">
                  <td className="px-3 py-2 font-black">{row.size}</td>
                  {(
                    [
                      ["chestCm", "50"],
                      ["waistCm", "42"],
                      ["lengthCm", "70"],
                    ] as [keyof RowDraft, string][]
                  ).map(([field, placeholder]) => (
                    <td key={field} className="px-2 py-1.5">
                      <input
                        inputMode="decimal"
                        dir="ltr"
                        placeholder={placeholder}
                        aria-label={`${field} مقاس ${row.size}`}
                        className="h-10 w-24 border-2 border-ink bg-white px-2 text-left font-bold outline-none focus:shadow-hard"
                        value={row[field]}
                        onChange={(e) => updateRow(index, field, e.target.value)}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Button
        type="button"
        disabled={saving}
        onClick={save}
        className="mt-5 h-12 border-2 border-ink bg-brand px-8 font-black text-white shadow-hard hover:bg-ink hover:text-paper disabled:opacity-60"
      >
        {saving ? (
          <>
            <Loader2 size={18} className="ms-2 animate-spin" aria-hidden />
            جاري الحفظ…
          </>
        ) : (
          "حفظ قياسات القطعة"
        )}
      </Button>
    </section>
  );
};

export default FitMeasurementsPanel;
