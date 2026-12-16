"use client";

import { useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { Sparkles } from "lucide-react";

// Hardening (Group B): the PAID FASHN AI panel is OFF by default.
// This toggle (StoreSetting "ai_model_panel_enabled") is the only
// way to show it on product pages — enabling is a knowing decision
// because every generation spends paid FASHN credits.
const AiPanelToggle = () => {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    axios
      .get("/api/admin/ai-model/config")
      .then((res) => setEnabled(res.data?.enabled === true))
      .catch(() => setEnabled(false));
  }, []);

  const toggle = async () => {
    if (enabled === null || saving) return;
    const next = !enabled;
    setSaving(true);
    try {
      await axios.put("/api/admin/ai-model/config", { enabled: next });
      setEnabled(next);
      toast.success(
        next
          ? "اتفعّلت لوحة توليد صور الذكاء الاصطناعي في صفحات المنتجات"
          : "اتقفلت لوحة توليد صور الذكاء الاصطناعي"
      );
    } catch {
      toast.error("تعذر حفظ الإعداد — حاول مرة أخرى");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="w-full max-w-3xl border-2 border-ink bg-white p-5 shadow-hard">
      <h2 className="flex items-center gap-2 text-lg font-black">
        <Sparkles size={20} className="text-brand-dark" aria-hidden />
        لوحة توليد صور الموديل بالذكاء الاصطناعي (FASHN)
      </h2>
      <p className="mt-2 text-sm font-semibold leading-relaxed text-neutral-600">
        اللوحة دي <strong>مدفوعة</strong>: كل توليد صورة بيخصم كريديت من
        حساب FASHN بالدولار، فهي مقفولة افتراضيًا ومش بتظهر في صفحات
        المنتجات. فعّلها بس لما تكون جاهز تدفع تكلفة التوليد، واقفلها
        في أي وقت عشان محدش يولّد بالغلط.
      </p>
      <div className="mt-4 flex items-center gap-3">
        <button
          type="button"
          role="switch"
          aria-checked={enabled === true}
          aria-label="تفعيل لوحة توليد صور الذكاء الاصطناعي المدفوعة"
          disabled={enabled === null || saving}
          onClick={toggle}
          className={`relative h-8 w-14 shrink-0 rounded-full border-2 border-ink transition-colors disabled:opacity-50 ${
            enabled ? "bg-brand-dark" : "bg-neutral-300"
          }`}
        >
          <span
            className="absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all"
            style={{ insetInlineStart: enabled ? "26px" : "2px" }}
          />
        </button>
        <span className="font-black">
          {enabled === null
            ? "جاري التحميل…"
            : enabled
              ? "مفعّلة — اللوحة ظاهرة في صفحات المنتجات"
              : "مقفولة — اللوحة مخفية ومفيش توليد"}
        </span>
      </div>
    </section>
  );
};

export default AiPanelToggle;
