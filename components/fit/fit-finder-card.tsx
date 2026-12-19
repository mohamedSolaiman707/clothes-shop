"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { http as axios } from "@/lib/http";
import { useAuthState } from "@/providers/clerk-gate";
import { Check, ChevronDown, Pencil, Ruler, Trash2 } from "lucide-react";
import { toast } from "@/lib/toast";

import FitProfileForm from "./fit-profile-form";
import useFitProfile from "@/hooks/use-fit-profile";
import {
  CONFIDENCE_LEVEL_LABELS,
  confidenceLevel,
  fitProfileSummary,
  isValidFitProfile,
  recommendSize,
  type FitProfile,
  type GarmentFitData,
} from "@/lib/fit-engine";
import type { FitCounts } from "@/lib/reviews";
import { useStoreTheme } from "@/components/store-theme-context";
import { isKidsLikeTheme } from "@/lib/kids-theme";

// Fit Engine phase: «المقاس المناسب؟» card above the size
// selector. A saved profile (account or guest localStorage) auto-
// recommends on every product; otherwise the shopper picks a path
// (height/weight, usual size, body shape, kids) and may save it.
// The recommendation, confidence and basis are always shown honestly
// — garment measurements vs size guide vs general table.

export interface FitFinderCardProps {
  garment: GarmentFitData;
  /** Kids product (category/name) — only then the kids tab shows. */
  isKids?: boolean;
  /** Clear the «مقاسك ✓» badge when the recommendation goes stale. */
  onClearRecommendation?: () => void;
  /** Real approved-review fit counts; null/empty = hidden entirely. */
  fitCounts?: FitCounts | null;
  /** Called with the recommended (or alternative-picked) size label. */
  onRecommend: (size: string) => void;
}

export default function FitFinderCard({
  garment,
  fitCounts,
  onRecommend,
  isKids = false,
  onClearRecommendation,
}: FitFinderCardProps) {
  const { isLoaded, isSignedIn, userId } = useAuthState();
  // Kids-fixes: in kids theme «مقاس طفلي» is ALWAYS available and the
  // default tab — even when this product has no age data yet.
  const isKidsTheme = isKidsLikeTheme(useStoreTheme());
  const showKidsTab = isKids || isKidsTheme;
  const storedProfile = useFitProfile((state) => state.profile);
  const [mounted, setMounted] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [sessionProfile, setSessionProfile] = useState<FitProfile | null>(
    null
  );
  // Stale-recommendation guard: once the shopper starts changing the
  // form (or submits something invalid), the old recommendation is
  // hidden and its size badge cleared until they recalculate — a
  // stale «مقاسك» next to edited inputs is worse than none.
  const [recommendationStale, setRecommendationStale] = useState(false);
  const markStale = () => {
    setRecommendationStale(true);
    onClearRecommendation?.();
  };

  useEffect(() => setMounted(true), []);

  const rawProfile =
    sessionProfile ??
    (mounted && isValidFitProfile(storedProfile) ? storedProfile : null);
  // ZOMA kids-only: an old adult profile never drives a recommendation.
  const profile =
    isKidsTheme && rawProfile?.mode !== "kids" ? null : rawProfile;

  const sizesKey = garment.sizes.join("|");
  const measurementsKey = JSON.stringify(garment.measurements ?? null);
  const sizeGuideKey = JSON.stringify(garment.sizeGuide ?? null);
  const calibrationKey = JSON.stringify(garment.calibration ?? null);
  const biasKey = JSON.stringify(garment.bias ?? null);
  const recommendation = useMemo(
    () =>
      profile && !recommendationStale
        ? recommendSize(profile, garment)
        : null,
    // garment identity changes per render in the parent; sizesKey +
    // the measurement fields are the real inputs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      profile,
      recommendationStale,
      sizesKey,
      garment.fitType,
      garment.fabricStretch,
      garment.deviation,
      measurementsKey,
      sizeGuideKey,
      calibrationKey,
      biasKey,
    ]
  );

  // Auto-select the recommended size once per product/profile combo;
  // the shopper can always tap another size afterwards.
  const appliedFor = useRef<string>("");
  useEffect(() => {
    if (!recommendation) return;
    // Only a strong recommendation auto-selects; weaker levels wait
    // for the shopper's explicit tap (honest confidence).
    if (confidenceLevel(recommendation.confidence) !== "strong") return;
    const key = `${sizesKey}:${recommendation.size}:${profile?.mode}`;
    if (appliedFor.current === key) return;
    appliedFor.current = key;
    onRecommend(recommendation.size);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recommendation?.size, sizesKey]);

  if (garment.sizes.length === 0) return null;

  const handleSubmit = async (next: FitProfile, save: boolean) => {
    setRecommendationStale(false);
    appliedFor.current = "";
    setSessionProfile(next);
    setEditing(false);
    setExpanded(false);
    if (!save) return;
    try {
      if (isLoaded && isSignedIn && userId) {
        await axios.put("/api/fit-profile", next);
        useFitProfile.getState().setAccountProfile(userId, next);
      } else {
        useFitProfile.getState().setGuestProfile(next);
      }
      toast.success("اتحفظت بيانات مقاسك — هنستخدمها في كل منتج");
    } catch {
      // Saving failed (offline etc.): keep it on this device so the
      // recommendation still works; never block the shopper.
      useFitProfile.getState().setGuestProfile(next);
      toast.error("معرفناش نحفظها على حسابك، حفظناها على جهازك بس");
    }
  };

  const handleDelete = async () => {
    markStale();
    setSessionProfile(null);
    setEditing(false);
    try {
      if (isLoaded && isSignedIn && userId) {
        await axios.delete("/api/fit-profile");
        useFitProfile.getState().setAccountProfile(userId, null);
      } else {
        useFitProfile.getState().setGuestProfile(null);
      }
      toast.success("اتمسحت بيانات مقاسك");
    } catch {
      toast.error("حصلت مشكلة واحنا بنمسح بياناتك. حاول مرة أخرى.");
    }
  };

  const showForm = expanded && (!profile || editing);

  return (
    <section
      aria-label="حاسبة المقاس"
      className="mt-3 border-2 border-ink bg-white shadow-hard lg:mt-5"
    >
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((value) => !value)}
        className="flex w-full items-center gap-2.5 px-3 py-2.5 text-start lg:gap-3 lg:px-4 lg:py-3"
      >
        <span className="flex h-9 w-9 shrink-0 lg:h-10 lg:w-10 items-center justify-center border-2 border-ink bg-brand text-white">
          <Ruler size={20} strokeWidth={2.6} aria-hidden />
        </span>
        <span className="flex-1">
          <span className="block text-sm font-extrabold lg:text-base">
            {isKidsTheme ? "مقاس طفلي؟" : "المقاس المناسب؟"}
          </span>
          <span className="block text-[13px] font-bold leading-snug text-neutral-600 lg:text-sm">
            {recommendation
              ? `${isKidsTheme ? "مقاس طفلك المرشّح" : "مقاسك المرشّح"}: ${recommendation.size} — ${CONFIDENCE_LEVEL_LABELS[confidenceLevel(recommendation.confidence)]}`
              : isKidsTheme
                ? "قوليلنا عمر طفلك وطوله ووزنه ونرشح لك مقاسه في القطعة دي"
                : "سؤالين بس لترشيح المقاس الأنسب في القطعة دي"}
          </span>
        </span>
        <ChevronDown
          size={20}
          aria-hidden
          className={`shrink-0 transition ${expanded ? "rotate-180" : ""}`}
        />
      </button>

      {recommendation &&
      profile &&
      (expanded || confidenceLevel(recommendation.confidence) !== "strong") ? (
        <div className="border-t-2 border-ink px-4 py-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="inline-flex items-center gap-1 bg-ink px-2.5 py-1 font-extrabold text-paper">
              <Check size={16} strokeWidth={3} aria-hidden />
              مقاسك: {recommendation.size}
            </span>
            <span className="text-sm font-extrabold">
              {CONFIDENCE_LEVEL_LABELS[confidenceLevel(recommendation.confidence)]}
            </span>
            {confidenceLevel(recommendation.confidence) !== "strong" ? (
              <button
                type="button"
                onClick={() => onRecommend(recommendation.size)}
                className="border-2 border-ink bg-brand px-3 py-1 text-sm font-extrabold text-white shadow-hard"
              >
                اختيار مقاس {recommendation.size}
              </button>
            ) : null}
          </div>
          <div
            className="mt-2 h-3 border-2 border-ink bg-paper"
            role="progressbar"
            aria-valuenow={recommendation.confidence}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={CONFIDENCE_LEVEL_LABELS[confidenceLevel(recommendation.confidence)]}
          >
            <div
              className="h-full bg-brand transition-all"
              style={{
                width:
                  confidenceLevel(recommendation.confidence) === "strong"
                    ? "100%"
                    : confidenceLevel(recommendation.confidence) === "medium"
                      ? "66%"
                      : "33%",
              }}
            />
          </div>
          <p className="mt-2 text-sm font-bold leading-relaxed">
            {recommendation.reason}
          </p>
          <p className="mt-1 text-xs font-semibold text-neutral-500">
            {recommendation.basisNote}
          </p>
          {recommendation.biasNote ? (
            <p className="mt-1 text-xs font-bold text-neutral-600">
              {recommendation.biasNote}
            </p>
          ) : null}
          {recommendation.alternativeSize ? (
            <p className="mt-2 text-sm font-bold text-neutral-700">
              لو التفضيل أوسع/أضيق شوية، البديل هو{" "}
              <button
                type="button"
                onClick={() => onRecommend(recommendation.alternativeSize!)}
                className="font-extrabold text-brand-dark underline decoration-2 underline-offset-4"
              >
                مقاس {recommendation.alternativeSize}
              </button>
            </p>
          ) : null}

          {fitCounts && fitCounts.total > 0 ? (
            <p className="mt-3 border-t border-ink/10 pt-2 text-sm font-bold text-neutral-700">
              من تقييمات عملاء استلموا فعلًا ({fitCounts.total}): مظبوط{" "}
              {fitCounts.trueToSize} • واسع {fitCounts.large} • ضيق{" "}
              {fitCounts.small}
            </p>
          ) : null}

          {!showForm ? (
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
              <span className="font-semibold text-neutral-500">
                {fitProfileSummary(profile)}
              </span>
              <button
                type="button"
                onClick={() => {
                  setExpanded(true);
                  setEditing(true);
                }}
                className="inline-flex items-center gap-1 font-extrabold text-brand-dark underline decoration-2 underline-offset-4"
              >
                <Pencil size={14} aria-hidden />
                تعديل البيانات
              </button>
              <button
                type="button"
                onClick={handleDelete}
                className="inline-flex items-center gap-1 font-extrabold text-neutral-500 underline decoration-2 underline-offset-4 hover:text-red-600"
              >
                <Trash2 size={14} aria-hidden />
                مسح البيانات
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {showForm ? (
        <div className="border-t-2 border-ink px-4 py-4">
          <FitProfileForm
            key={editing ? "edit" : "new"}
            initial={editing ? profile : null}
            sizeOptions={garment.sizes}
            submitLabel="حساب المقاس"
            showSaveToggle
            showKidsTab={showKidsTab}
            kidsOnly={isKidsTheme}
            defaultMode={showKidsTab ? "kids" : undefined}
            onFormChange={markStale}
            onSubmit={handleSubmit}
          />
          <p className="mt-3 text-xs font-semibold text-neutral-500">
            البيانات اختيارية وبتتستخدم بس لترشيح المقاس — المسح متاح
            في أي وقت، ومش بتتشارك مع حد.
          </p>
        </div>
      ) : null}
    </section>
  );
}
