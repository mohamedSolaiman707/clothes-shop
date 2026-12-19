"use client";

import { useEffect, useRef, useState } from "react";

import {
  BODY_SHAPE_LABELS,
  FIT_PREFERENCE_LABELS,
  USUAL_FIT_LABELS,
  validateFitProfile,
  type BodyShape,
  type FitPreference,
  type FitProfile,
  type FitProfileFieldErrors,
  type FitProfileMode,
  type UsualFit,
} from "@/lib/fit-engine";
import { compareSizeNames } from "@/lib/sizes";
import { kidsSizeForAge } from "@/lib/kids-theme";

// Fit Engine phase: the shared «مساعد المقاس» form — used by the
// product-page fit card and by «بياناتي» (/profile). Four paths:
// height+weight, usual size + how it fits, body-shape visual picker
// (SVG silhouettes, no numbers), and kids age+height. Validation is
// the same lib/fit-engine rules the server re-runs on save.

const MODES: { key: FitProfileMode; label: string }[] = [
  { key: "height_weight", label: "طولي ووزني" },
  { key: "usual_size", label: "مقاسي المعتاد" },
  { key: "body_shape", label: "شكل جسمي" },
  { key: "kids", label: "مقاس طفلي" },
];

const COMMON_SIZES = ["XS", "S", "M", "L", "XL", "XXL", "38", "40", "42", "44", "46"];
const SHAPES: BodyShape[] = ["slim", "balanced", "curvy", "full"];

/** Simple torso silhouette; width/waist vary per shape. No numbers. */
function Silhouette({ shape }: { shape: BodyShape }) {
  const dims: Record<BodyShape, { shoulder: number; waist: number; hip: number }> = {
    slim: { shoulder: 26, waist: 20, hip: 24 },
    balanced: { shoulder: 30, waist: 23, hip: 29 },
    curvy: { shoulder: 31, waist: 24, hip: 36 },
    full: { shoulder: 36, waist: 34, hip: 38 },
  };
  const { shoulder, waist, hip } = dims[shape];
  const cx = 50;
  const path = [
    `M ${cx - shoulder} 22`,
    `C ${cx - shoulder - 2} 40, ${cx - waist} 48, ${cx - waist} 58`,
    `C ${cx - waist} 70, ${cx - hip} 76, ${cx - hip} 92`,
    `L ${cx + hip} 92`,
    `C ${cx + hip} 76, ${cx + waist} 70, ${cx + waist} 58`,
    `C ${cx + waist} 48, ${cx + shoulder + 2} 40, ${cx + shoulder} 22`,
    `C ${cx + 10} 16, ${cx - 10} 16, ${cx - shoulder} 22 Z`,
  ].join(" ");
  return (
    <svg viewBox="0 0 100 104" className="h-20 w-14" aria-hidden>
      <circle cx={cx} cy={9} r={7} fill="currentColor" opacity={0.85} />
      <path d={path} fill="currentColor" opacity={0.85} />
    </svg>
  );
}

const inputClass = (hasError?: string) =>
  `flex h-12 w-full border-2 bg-white px-3 py-2 text-base font-bold outline-none transition focus:shadow-hard ${
    hasError ? "border-red-600" : "border-ink"
  }`;

const chipClass = (active: boolean) =>
  `min-h-11 border-2 border-ink px-3 py-2 text-sm font-extrabold transition ${
    active ? "bg-ink text-paper shadow-hard" : "bg-white hover:bg-paper"
  }`;

export interface FitProfileFormProps {
  initial?: FitProfile | null;
  /** Kids tab shows ONLY on kids products (default hidden). The
   *  profile page passes true so a parent can still save/edit a
   *  kids profile there. */
  showKidsTab?: boolean;
  /** ZOMA storefront: «مقاس طفلي» only — no adult tabs/body-shape. */
  kidsOnly?: boolean;
  /** Kids theme: open on this tab for a NEW profile (saved profile
   *  mode still wins). Kids products pass "kids". */
  defaultMode?: FitProfileMode;
  /** Fired on any field change / invalid submit so the parent can
   *  clear a now-stale recommendation instead of leaving it up. */
  onFormChange?: () => void;
  /** Product sizes offered as usual-size chips (merged with commons). */
  sizeOptions?: string[];
  submitLabel?: string;
  /** Show the «احفظ بياناتي» checkbox (product card). */
  showSaveToggle?: boolean;
  onSubmit: (profile: FitProfile, save: boolean) => void;
}

export default function FitProfileForm({
  initial,
  showKidsTab = false,
  kidsOnly = false,
  defaultMode,
  onFormChange,
  sizeOptions = [],
  submitLabel = "حساب المقاس",
  showSaveToggle = false,
  onSubmit,
}: FitProfileFormProps) {
  const [mode, setMode] = useState<FitProfileMode>(
    kidsOnly
      ? "kids"
      : initial?.mode === "kids" && !showKidsTab
        ? "height_weight"
        : initial?.mode ??
            (defaultMode === "kids" && !showKidsTab
              ? "height_weight"
              : defaultMode ?? "height_weight")
  );
  const visibleModes = kidsOnly
    ? MODES.filter((item) => item.key === "kids")
    : MODES.filter((item) => item.key !== "kids" || showKidsTab);
  const [heightCm, setHeightCm] = useState(
    initial?.heightCm ? String(initial.heightCm) : ""
  );
  const [weightKg, setWeightKg] = useState(
    initial?.weightKg ? String(initial.weightKg) : ""
  );
  const [usualSize, setUsualSize] = useState(initial?.usualSize ?? "");
  const [usualFit, setUsualFit] = useState<UsualFit | "">(
    initial?.usualFit ?? ""
  );
  const [bodyShape, setBodyShape] = useState<BodyShape | "">(
    initial?.bodyShape ?? ""
  );
  // Kids-fixes: age entered in months OR years (babies are months).
  const [kidAgeValue, setKidAgeValue] = useState(
    initial?.ageMonths != null
      ? initial.ageMonths < 24
        ? String(initial.ageMonths)
        : String(Math.round((initial.ageMonths / 12) * 10) / 10)
      : initial?.ageYears
        ? String(initial.ageYears)
        : ""
  );
  const [kidAgeUnit, setKidAgeUnit] = useState<"months" | "years">(
    initial?.ageMonths != null && initial.ageMonths < 24
      ? "months"
      : "years"
  );
  const [kidHeightCm, setKidHeightCm] = useState(
    initial?.kidHeightCm ? String(initial.kidHeightCm) : ""
  );
  const [kidWeightKg, setKidWeightKg] = useState(
    initial?.kidWeightKg ? String(initial.kidWeightKg) : ""
  );
  const [chestCircCm, setChestCircCm] = useState(
    initial?.chestCircCm ? String(initial.chestCircCm) : ""
  );
  const [waistCircCm, setWaistCircCm] = useState(
    initial?.waistCircCm ? String(initial.waistCircCm) : ""
  );
  const [moreAccuracyOpen, setMoreAccuracyOpen] = useState(
    Boolean(initial?.chestCircCm || initial?.waistCircCm)
  );
  const [preference, setPreference] = useState<FitPreference>(
    initial?.preference ?? "exact"
  );
  // Hardening (consent): saving body/fit data is opt-in — unchecked
  // by default and never re-ticked on edit; the customer must tick
  // it again every time they want the profile saved.
  const [save, setSave] = useState(false);
  const [errors, setErrors] = useState<FitProfileFieldErrors>({});
  // Review-fixes-2: saved profile may hydrate after mount (guest
  // localStorage / account fetch). Displayed values must equal state,
  // so sync once when initial arrives — unless typing already began.
  const dirtyRef = useRef(false);
  const initialKey = initial ? JSON.stringify(initial) : "";
  useEffect(() => {
    if (!initial || dirtyRef.current) return;
    setMode(
      kidsOnly
        ? "kids"
        : initial.mode === "kids" && !showKidsTab
          ? "height_weight"
          : initial.mode
    );
    setHeightCm(initial.heightCm ? String(initial.heightCm) : "");
    setWeightKg(initial.weightKg ? String(initial.weightKg) : "");
    setUsualSize(initial.usualSize ?? "");
    setUsualFit(initial.usualFit ?? "");
    setBodyShape(initial.bodyShape ?? "");
    if (initial.ageMonths != null) {
      setKidAgeUnit(initial.ageMonths < 24 ? "months" : "years");
      setKidAgeValue(
        initial.ageMonths < 24
          ? String(initial.ageMonths)
          : String(Math.round((initial.ageMonths / 12) * 10) / 10)
      );
    } else if (initial.ageYears) {
      setKidAgeUnit("years");
      setKidAgeValue(String(initial.ageYears));
    }
    setKidHeightCm(initial.kidHeightCm ? String(initial.kidHeightCm) : "");
    setKidWeightKg(initial.kidWeightKg ? String(initial.kidWeightKg) : "");
    setChestCircCm(initial.chestCircCm ? String(initial.chestCircCm) : "");
    setWaistCircCm(initial.waistCircCm ? String(initial.waistCircCm) : "");
    setMoreAccuracyOpen(Boolean(initial.chestCircCm || initial.waistCircCm));
    setPreference(initial.preference ?? "exact");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialKey]);

  const usualSizeOptions = Array.from(
    new Set([...sizeOptions, ...COMMON_SIZES].map((s) => s.trim()).filter(Boolean))
  )
    .sort(compareSizeNames)
    .slice(0, 18);

  const submit = () => {
    const candidate: Record<string, unknown> = { mode, preference };
    if (mode === "height_weight") {
      candidate.heightCm = heightCm ? Number(heightCm) : undefined;
      candidate.weightKg = weightKg ? Number(weightKg) : undefined;
      candidate.chestCircCm = chestCircCm ? Number(chestCircCm) : undefined;
      candidate.waistCircCm = waistCircCm ? Number(waistCircCm) : undefined;
    } else if (mode === "usual_size") {
      candidate.usualSize = usualSize;
      candidate.usualFit = usualFit || undefined;
    } else if (mode === "body_shape") {
      candidate.bodyShape = bodyShape || undefined;
    } else {
      candidate.ageMonths = kidAgeValue
        ? Math.round(
            Number(kidAgeValue) * (kidAgeUnit === "years" ? 12 : 1)
          )
        : undefined;
      candidate.kidHeightCm = kidHeightCm ? Number(kidHeightCm) : undefined;
      candidate.kidWeightKg = kidWeightKg ? Number(kidWeightKg) : undefined;
    }
    const checked = validateFitProfile(candidate);
    if (!checked.ok) {
      setErrors(checked.fieldErrors);
      onFormChange?.();
      return;
    }
    setErrors({});
    onSubmit(checked.profile, save);
  };

  const errorLine = (message?: string) =>
    message ? (
      <p role="alert" className="mt-1 text-sm font-bold text-red-600">
        {message}
      </p>
    ) : null;

  return (
    <div
      onChange={() => {
        dirtyRef.current = true;
        onFormChange?.();
      }}
      onClick={() => {
        dirtyRef.current = true;
      }}
    >
      {/* Path tabs — hidden in ZOMA kids-only mode (one path). */}
      {!kidsOnly && (
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="طريقة حساب المقاس">
        {visibleModes.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={mode === item.key}
            onClick={() => { setMode(item.key); onFormChange?.(); }}
            className={chipClass(mode === item.key)}
          >
            {item.label}
          </button>
        ))}
      </div>
      )}

      <div className={kidsOnly ? "" : "mt-4"}>
        {mode === "height_weight" ? (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="fitHeight" className="mb-1 block text-sm font-extrabold">
                طولك (سم)
              </label>
              <input
                id="fitHeight"
                inputMode="numeric"
                dir="ltr"
                placeholder="مثال: 165"
                className={`${inputClass(errors.heightCm)} text-left`}
                value={heightCm}
                onChange={(e) => setHeightCm(e.target.value.replace(/[^\d.]/g, ""))}
              />
              <p className="mt-1 text-xs font-semibold text-neutral-500">
                من 120 لـ220 سم
              </p>
              {errorLine(errors.heightCm)}
            </div>
            <div>
              <label htmlFor="fitWeight" className="mb-1 block text-sm font-extrabold">
                وزنك (كيلو)
              </label>
              <input
                id="fitWeight"
                inputMode="numeric"
                dir="ltr"
                placeholder="مثال: 60"
                className={`${inputClass(errors.weightKg)} text-left`}
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value.replace(/[^\d.]/g, ""))}
              />
              <p className="mt-1 text-xs font-semibold text-neutral-500">
                من 35 لـ220 كيلو
              </p>
              {errorLine(errors.weightKg)}
            </div>
          </div>
        ) : null}

        {mode === "height_weight" ? (
          <div className="mt-3">
            <button
              type="button"
              aria-expanded={moreAccuracyOpen}
              onClick={() => setMoreAccuracyOpen((value) => !value)}
              className="text-sm font-extrabold text-brand-dark underline decoration-2 underline-offset-4"
            >
              دقة أعلى (اختياري) {moreAccuracyOpen ? "▴" : "▾"}
            </button>
            {moreAccuracyOpen ? (
              <div className="mt-3">
                <p className="mb-3 text-sm font-semibold leading-relaxed text-neutral-600">
                  إدخال محيط الصدر والوسط بالمازورة بيخلي الترشيح أدق.
                  الحقلين اختياريين، والطول والوزن كفاية.
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="fitChest" className="mb-1 block text-sm font-extrabold">
                      محيط الصدر (سم) — اختياري
                    </label>
                    <input
                      id="fitChest"
                      inputMode="numeric"
                      dir="ltr"
                      placeholder="مثال: 92"
                      className={`${inputClass(errors.chestCircCm)} text-left`}
                      value={chestCircCm}
                      onChange={(e) =>
                        setChestCircCm(e.target.value.replace(/[^\d.]/g, ""))
                      }
                    />
                    {errorLine(errors.chestCircCm)}
                  </div>
                  <div>
                    <label htmlFor="fitWaist" className="mb-1 block text-sm font-extrabold">
                      محيط الوسط (سم) — اختياري
                    </label>
                    <input
                      id="fitWaist"
                      inputMode="numeric"
                      dir="ltr"
                      placeholder="مثال: 74"
                      className={`${inputClass(errors.waistCircCm)} text-left`}
                      value={waistCircCm}
                      onChange={(e) =>
                        setWaistCircCm(e.target.value.replace(/[^\d.]/g, ""))
                      }
                    />
                    {errorLine(errors.waistCircCm)}
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {mode === "usual_size" ? (
          <div>
            <span className="mb-2 block text-sm font-extrabold">
              مقاسك المعتاد في أغلب المحلات
            </span>
            <div className="flex flex-wrap gap-2">
              {usualSizeOptions.map((size) => (
                <button
                  key={size}
                  type="button"
                  onClick={() => setUsualSize(size)}
                  className={`${chipClass(usualSize === size)} min-w-[48px]`}
                >
                  {size}
                </button>
              ))}
            </div>
            {errorLine(errors.usualSize)}
            <span className="mb-2 mt-4 block text-sm font-extrabold">
              والمقاس ده بيبقى إزاي؟
            </span>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(USUAL_FIT_LABELS) as UsualFit[]).map((fit) => (
                <button
                  key={fit}
                  type="button"
                  onClick={() => setUsualFit(fit)}
                  className={chipClass(usualFit === fit)}
                >
                  {USUAL_FIT_LABELS[fit]}
                </button>
              ))}
            </div>
            {errorLine(errors.usualFit)}
          </div>
        ) : null}

        {mode === "body_shape" ? (
          <div>
            <span className="mb-2 block text-sm font-extrabold">
              الشكل الأقرب — من غير أرقام خالص
            </span>
            <div className="grid grid-cols-4 gap-2">
              {SHAPES.map((shape) => (
                <button
                  key={shape}
                  type="button"
                  aria-pressed={bodyShape === shape}
                  onClick={() => setBodyShape(shape)}
                  className={`flex flex-col items-center gap-1 border-2 border-ink px-1 py-2 transition ${
                    bodyShape === shape
                      ? "bg-ink text-paper shadow-hard"
                      : "bg-white text-neutral-500 hover:bg-paper"
                  }`}
                >
                  <Silhouette shape={shape} />
                  <span className="text-xs font-black sm:text-sm">
                    {BODY_SHAPE_LABELS[shape]}
                  </span>
                </button>
              ))}
            </div>
            {errorLine(errors.bodyShape)}
          </div>
        ) : null}

        {mode === "kids" ? (
          <div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="fitKidAge" className="mb-1 block text-sm font-extrabold">
                  عمر طفلك
                </label>
                <div className="flex gap-2">
                  <input
                    id="fitKidAge"
                    inputMode="numeric"
                    dir="ltr"
                    placeholder={kidAgeUnit === "months" ? "مثال: 6" : "مثال: 3"}
                    className={`${inputClass(errors.ageMonths)} text-left`}
                    value={kidAgeValue}
                    onChange={(e) =>
                      setKidAgeValue(e.target.value.replace(/[^\d.]/g, ""))
                    }
                  />
                  <select
                    aria-label="وحدة العمر"
                    className="h-12 shrink-0 border-2 border-ink bg-white px-2 font-extrabold"
                    value={kidAgeUnit}
                    onChange={(e) =>
                      setKidAgeUnit(e.target.value as "months" | "years")
                    }
                  >
                    <option value="months">شهور</option>
                    <option value="years">سنين</option>
                  </select>
                </div>
                <p className="mt-1 text-xs font-semibold text-neutral-500">
                  من حديثي الولادة لحد 8 سنين
                </p>
                {errorLine(errors.ageMonths)}
              </div>
              <div>
                <label htmlFor="fitKidHeight" className="mb-1 block text-sm font-extrabold">
                  طول طفلك (سم)
                </label>
                <input
                  id="fitKidHeight"
                  inputMode="numeric"
                  dir="ltr"
                  placeholder="مثال: 68"
                  className={`${inputClass(errors.kidHeightCm)} text-left`}
                  value={kidHeightCm}
                  onChange={(e) => setKidHeightCm(e.target.value.replace(/[^\d.]/g, ""))}
                />
                <p className="mt-1 text-xs font-semibold text-neutral-500">
                  من 40 لـ185 سم
                </p>
                {errorLine(errors.kidHeightCm)}
              </div>
              <div>
                <label htmlFor="fitKidWeight" className="mb-1 block text-sm font-extrabold">
                  وزن طفلك (كيلو) — اختياري
                </label>
                <input
                  id="fitKidWeight"
                  inputMode="numeric"
                  dir="ltr"
                  placeholder="مثال: 9"
                  className={`${inputClass(errors.kidWeightKg)} text-left`}
                  value={kidWeightKg}
                  onChange={(e) =>
                    setKidWeightKg(e.target.value.replace(/[^\d.]/g, ""))
                  }
                />
                <p className="mt-1 text-xs font-semibold text-neutral-500">
                  بيساعدنا نرشح مقاس يكفيه وهو بيكبر
                </p>
                {errorLine(errors.kidWeightKg)}
              </div>
            </div>
            {(() => {
              const months = kidAgeValue
                ? Number(kidAgeValue) * (kidAgeUnit === "years" ? 12 : 1)
                : NaN;
              const rec = Number.isFinite(months)
                ? kidsSizeForAge(
                    months,
                    kidHeightCm ? Number(kidHeightCm) : null
                  )
                : null;
              return rec ? (
                <p className="mt-3 rounded-2xl bg-[#E3F2E9] px-3 py-2 text-sm font-extrabold text-[#1F7A5C]">
                  المقاس المرشح لطفلك: {rec.label}
                  {rec.sizedUpForHeight
                    ? " — طلعنا مقاس عشان طوله أكبر من المعتاد لعمره"
                    : ""}
                  <span className="mt-0.5 block text-xs font-semibold text-neutral-600">
                    {rec.note}
                  </span>
                </p>
              ) : null;
            })()}
          </div>
        ) : null}
      </div>

      {/* Fit preference */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="text-sm font-extrabold">تفضيل المقاس:</span>
        {(Object.keys(FIT_PREFERENCE_LABELS) as FitPreference[]).map((pref) => (
          <button
            key={pref}
            type="button"
            aria-pressed={preference === pref}
            onClick={() => setPreference(pref)}
            className={chipClass(preference === pref)}
          >
            {FIT_PREFERENCE_LABELS[pref]}
          </button>
        ))}
      </div>

      {showSaveToggle ? (
        <label className="mt-4 flex cursor-pointer items-start gap-2 text-sm font-bold text-neutral-700">
          <input
            type="checkbox"
            checked={save}
            onChange={(e) => setSave(e.target.checked)}
            className="mt-0.5 h-5 w-5 accent-[#35B26F]"
          />
          <span>
            حفظ البيانات لترشيح المقاس في كل منتج — التعديل أو المسح
            متاح في أي وقت من «بياناتي».
          </span>
        </label>
      ) : null}

      <button
        type="button"
        onClick={submit}
        className="mt-4 h-12 w-full border-2 border-ink bg-brand px-6 font-extrabold text-white shadow-hard transition hover:bg-ink hover:text-paper"
      >
        {submitLabel}
      </button>
    </div>
  );
}
