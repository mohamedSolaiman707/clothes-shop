"use client";

import { useEffect, useState } from "react";
import { http as axios } from "@/lib/http";
import { useAuthState } from "@/providers/clerk-gate";
import { Pencil, Ruler, Trash2 } from "lucide-react";
import { toast } from "@/lib/toast";

import FitProfileForm from "./fit-profile-form";
import { useStoreTheme } from "@/components/store-theme-context";
import { isKidsLikeTheme } from "@/lib/kids-theme";
import useFitProfile from "@/hooks/use-fit-profile";
import {
  fitProfileSummary,
  isValidFitProfile,
  type FitProfile,
} from "@/lib/fit-engine";

// Fit Engine phase: «بيانات مقاسي» inside /profile («بياناتي») — view,
// edit and DELETE the saved fit profile. Signed-in: account row via
// /api/fit-profile. Guest: this device's localStorage only. Body data
// is optional; deleting removes it entirely.

export default function FitProfileSection() {
  const kidsOnly = isKidsLikeTheme(useStoreTheme());
  const { isLoaded, isSignedIn, userId } = useAuthState();
  const storedProfile = useFitProfile((state) => state.profile);
  const [mounted, setMounted] = useState(false);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => setMounted(true), []);

  // Signed-in: refresh the authoritative account copy on mount.
  useEffect(() => {
    if (!isLoaded || !isSignedIn || !userId) return;
    let cancelled = false;
    axios
      .get("/api/fit-profile")
      .then(({ data }) => {
        if (cancelled) return;
        const account = isValidFitProfile(data?.profile)
          ? (data.profile as FitProfile)
          : null;
        useFitProfile.getState().setAccountProfile(userId, account);
      })
      .catch(() => {
        // Keep the local mirror; degraded, not broken.
      });
    return () => {
      cancelled = true;
    };
  }, [isLoaded, isSignedIn, userId]);

  const profile =
    mounted && isValidFitProfile(storedProfile) ? storedProfile : null;

  const save = async (next: FitProfile) => {
    setBusy(true);
    try {
      if (isSignedIn && userId) {
        await axios.put("/api/fit-profile", next);
        useFitProfile.getState().setAccountProfile(userId, next);
      } else {
        useFitProfile.getState().setGuestProfile(next);
      }
      setEditing(false);
      toast.success("اتحفظت بيانات مقاسك");
    } catch (error: any) {
      toast.error(
        error?.response?.data?.error ??
          "حصلت مشكلة واحنا بنحفظ بيانات مقاسك. حاول مرة أخرى."
      );
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      if (isSignedIn && userId) {
        await axios.delete("/api/fit-profile");
        useFitProfile.getState().setAccountProfile(userId, null);
      } else {
        useFitProfile.getState().setGuestProfile(null);
      }
      setEditing(false);
      toast.success("اتمسحت بيانات مقاسك نهائيًا");
    } catch {
      toast.error("حصلت مشكلة واحنا بنمسح بياناتك. حاول مرة أخرى.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      aria-label="بيانات مقاسي"
      className="mt-6 rounded-[1.5rem] border border-[#BFE3D2] bg-white p-4 shadow-hard sm:mt-8 sm:p-7"
    >
      <h2 className="flex items-center gap-2 text-lg font-extrabold sm:text-xl">
        <Ruler size={22} strokeWidth={2.6} className="text-brand" aria-hidden />
        بيانات مقاس طفلي — «مقاس طفلي»
      </h2>
      <p className="mt-2 font-semibold text-neutral-600">
        {profile
          ? "دي البيانات اللي بنرشّح بيها المقاس في كل منتج. التعديل أو المسح متاح في أي وقت."
          : "حفظ بيانات المقاس مرة واحدة لترشيح المقاس الأنسب في كل منتج — البيانات اختيارية والمسح متاح في أي وقت."}
        {!isSignedIn
          ? " للزوار، البيانات بتتحفظ على الجهاز بس."
          : ""}
      </p>

      {profile && !editing ? (
        <div className="mt-5">
          <p className="border-2 border-ink bg-paper px-4 py-3 font-extrabold">
            {fitProfileSummary(profile)}
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => setEditing(true)}
              className="inline-flex h-11 items-center gap-2 border-2 border-ink bg-ink px-5 font-extrabold text-paper shadow-hard transition hover:bg-brand hover:text-white disabled:opacity-60"
            >
              <Pencil size={16} aria-hidden />
              تعديل البيانات
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={remove}
              className="inline-flex h-11 items-center gap-2 border-2 border-ink bg-white px-5 font-extrabold shadow-hard transition hover:bg-red-50 hover:text-red-700 disabled:opacity-60"
            >
              <Trash2 size={16} aria-hidden />
              حذف البيانات نهائيًا
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-5">
          <FitProfileForm
            key={editing ? "edit" : "new"}
            initial={editing ? profile : null}
            submitLabel={busy ? "جاري الحفظ…" : "حفظ بيانات المقاس"}
            showKidsTab
            kidsOnly={kidsOnly}
            defaultMode={kidsOnly ? "kids" : undefined}
            onSubmit={(next) => void save(next)}
          />
          {editing ? (
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="mt-3 font-extrabold text-neutral-500 underline decoration-2 underline-offset-4"
            >
              إلغاء التعديل
            </button>
          ) : null}
        </div>
      )}
    </section>
  );
}
