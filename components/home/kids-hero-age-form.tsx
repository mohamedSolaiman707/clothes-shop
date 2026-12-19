"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { agePresetIdForAgeMonths, kidsSizeForAge } from "@/lib/kids-theme";

// Kids-fixes phase: hero promise made real — mother enters age +
// height, gets the approximate size label, and lands on the matching
// /shop?age= preset. Pure client logic, no backend, no fake precision.
export default function KidsHeroAgeForm({ idPrefix = "kids-hero", compact = false }: { idPrefix?: string; compact?: boolean } = {}) {
  const router = useRouter();
  const [ageValue, setAgeValue] = useState("");
  const [ageUnit, setAgeUnit] = useState<"months" | "years">("months");
  const [heightCm, setHeightCm] = useState("");
  const [error, setError] = useState("");

  const submit = () => {
    const age = Number(ageValue);
    if (!ageValue || !Number.isFinite(age) || age < 0) {
      setError("اكتبي عمر طفلك الأول");
      return;
    }
    const ageMonths = ageUnit === "years" ? age * 12 : age;
    if (ageMonths > 96) {
      setError("المقاسات هنا لحد 8 سنين — شوفي كل المنتجات من المتجر");
      return;
    }
    const height = heightCm ? Number(heightCm) : null;
    const recommendation = kidsSizeForAge(
      ageMonths,
      height != null && Number.isFinite(height) ? height : null
    );
    const presetId =
      recommendation?.presetId ?? agePresetIdForAgeMonths(ageMonths);
    setError("");
    router.push(presetId ? `/shop?age=${presetId}` : "/shop");
  };

  const inputClass =
    "min-h-11 w-full rounded-full border-2 border-ink bg-white px-3 py-2 text-center font-extrabold outline-none";

  return (
    <div className={`mx-auto max-w-xl rounded-[1.5rem] bg-white/80 p-3 shadow-hard sm:p-4 ${compact ? "mt-3" : "mt-5"}`}>
      <p className="text-sm font-extrabold text-neutral-600">
        قوليلنا عمره وطوله ونرشح لك المقاس:
      </p>
      <div className="mt-2 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        <label className="sr-only" htmlFor={`${idPrefix}-age`}>
          عمر الطفل
        </label>
        <input
          id={`${idPrefix}-age`}
          inputMode="numeric"
          dir="ltr"
          placeholder="العمر"
          className={inputClass}
          value={ageValue}
          onChange={(e) => setAgeValue(e.target.value.replace(/[^\d.]/g, ""))}
        />
        <label className="sr-only" htmlFor={`${idPrefix}-age-unit`}>
          وحدة العمر
        </label>
        <select
          id={`${idPrefix}-age-unit`}
          className="min-h-11 rounded-full border-2 border-ink bg-white px-2 py-2 font-extrabold"
          value={ageUnit}
          onChange={(e) => setAgeUnit(e.target.value as "months" | "years")}
        >
          <option value="months">شهور</option>
          <option value="years">سنين</option>
        </select>
        <label className="sr-only" htmlFor={`${idPrefix}-height`}>
          طول الطفل بالسم
        </label>
        <input
          id={`${idPrefix}-height`}
          inputMode="numeric"
          dir="ltr"
          placeholder="الطول (سم)"
          className={inputClass}
          value={heightCm}
          onChange={(e) => setHeightCm(e.target.value.replace(/[^\d.]/g, ""))}
        />
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm font-bold text-red-600">
          {error}
        </p>
      )}
      <button
        type="button"
        onClick={submit}
        className="mt-3 min-h-11 w-full rounded-full bg-brand px-6 py-2.5 font-extrabold text-white shadow-hard-brand transition hover:brightness-95"
      >
        شوفي مقاس طفلك
      </button>
      <p className="mt-2 text-xs font-semibold text-neutral-500">
        ترشيح تقريبي بالعمر والطول — ولو بين مقاسين اختيار الأكبر أأمن.
      </p>
    </div>
  );
}
