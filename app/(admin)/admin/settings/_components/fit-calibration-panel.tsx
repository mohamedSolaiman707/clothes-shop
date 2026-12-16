"use client";

import { useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { Loader2, Scale } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DEFAULT_BRAND_CALIBRATION,
  type BrandCalibrationEntry,
} from "@/lib/fit-engine";

// Fit-simple phase: «معايرة مقاسات البراند» — the admin answers ONE
// question per size, in the language he already sells in: «المقاس ده
// بيلبس لحد كام كيلو؟». Set once here, inherited by every product;
// the storefront then recommends sizes from the shopper's height and
// weight. No cm, no measuring garments. Prefilled with Egyptian-
// market defaults he edits to his own brand.

const SIZES = DEFAULT_BRAND_CALIBRATION.map((entry) => entry.size);

const FitCalibrationPanel = () => {
  const [weights, setWeights] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      DEFAULT_BRAND_CALIBRATION.map((entry) => [
        entry.size,
        String(entry.maxWeightKg),
      ])
    )
  );
  const [isDefault, setIsDefault] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    axios
      .get("/api/admin/fit-calibration")
      .then((res) => {
        if (cancelled) return;
        const calibration = (res.data?.calibration ??
          []) as BrandCalibrationEntry[];
        setWeights(
          Object.fromEntries(
            SIZES.map((size) => [
              size,
              String(
                calibration.find((entry) => entry.size === size)
                  ?.maxWeightKg ?? ""
              ),
            ])
          )
        );
        setIsDefault(Boolean(res.data?.isDefault));
      })
      .catch(() => {
        // Keep the defaults visible; saving still works.
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const save = async () => {
    setSaving(true);
    try {
      await axios.put("/api/admin/fit-calibration", {
        calibration: SIZES.map((size) => ({
          size,
          maxWeightKg: weights[size] ? Number(weights[size]) : null,
        })),
      });
      setIsDefault(false);
      toast.success("اتحفظت معايرة مقاسات البراند — هتتطبق على كل المنتجات");
    } catch (error: any) {
      toast.error(
        error?.response?.data?.error ?? "حدث خطأ أثناء حفظ المعايرة"
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="w-full max-w-3xl border-2 border-ink bg-paper p-4 shadow-hard sm:p-6">
      <h2 className="flex items-center gap-2 text-lg font-black">
        <Scale size={22} strokeWidth={2.6} className="text-brand" aria-hidden />
        معايرة مقاسات البراند
      </h2>
      <p className="mt-2 text-sm font-semibold leading-relaxed text-neutral-600">
        دي أهم خطوة في «مساعد المقاس» وبتتعمل <b>مرة واحدة بس</b>: كل مقاس
        عندك بيلبس لحد كام كيلو؟ اكتب الرقم اللي انت عارفه من شغلك،
        والموقع هيستخدمه عشان يقول لكل عميلة مقاسها من طولها ووزنها —
        في كل منتجاتك، من غير ما تقيس أي قطعة.
      </p>
      {isDefault && !loading ? (
        <p className="mt-2 border-2 border-ink bg-white p-3 text-sm font-bold">
          الأرقام اللي تحت دي أرقام تقريبية من السوق المصري — عدّلها على
          مقاسات براندك انت وبعدين دوس حفظ.
        </p>
      ) : null}

      <div className="mt-4 overflow-hidden border-2 border-ink bg-white">
        {SIZES.map((size) => (
          <label
            key={size}
            className="flex items-center justify-between gap-3 border-b border-ink/10 px-4 py-2.5 last:border-b-0"
          >
            <span className="font-black">
              مقاس {size} <span className="font-bold text-neutral-500">بيلبس لحد</span>
            </span>
            <span className="flex items-center gap-2">
              <input
                inputMode="numeric"
                dir="ltr"
                aria-label={`مقاس ${size} بيلبس لحد كام كيلو`}
                className="h-11 w-24 border-2 border-ink bg-white px-2 text-left text-base font-black outline-none focus:shadow-hard"
                value={weights[size] ?? ""}
                onChange={(e) =>
                  setWeights((current) => ({
                    ...current,
                    [size]: e.target.value.replace(/[^\d.]/g, ""),
                  }))
                }
              />
              <span className="font-black">كيلو</span>
            </span>
          </label>
        ))}
      </div>
      <p className="mt-2 text-sm font-semibold text-neutral-600">
        مثال: لو الـ L عندك بيلبس لحد 75 كيلو والـ XL لحد 85، اكتب كده
        بالظبط. سيب أي مقاس مش بتبيعه فاضي. ولو موديل معين تلبيسه مختلف
        عن باقي البراند، هتلاقي اختيار بسيط في صفحة المنتج نفسه:
        «تلبيس الموديل ده؟ صغير / مظبوط / واسع».
      </p>

      <Button
        type="button"
        disabled={saving || loading}
        onClick={save}
        className="mt-5 h-12 border-2 border-ink bg-brand px-8 font-black text-white shadow-hard hover:bg-ink hover:text-paper disabled:opacity-60"
      >
        {saving ? (
          <>
            <Loader2 size={18} className="ms-2 animate-spin" aria-hidden />
            جاري الحفظ…
          </>
        ) : (
          "حفظ المعايرة"
        )}
      </Button>
    </section>
  );
};

export default FitCalibrationPanel;
