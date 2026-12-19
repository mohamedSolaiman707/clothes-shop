"use client";

import { useState } from "react";
import { http as axios } from "@/lib/http";
import { toast } from "@/lib/toast";
import { BellRing } from "lucide-react";

import { Button } from "@/components/ui/button";

// Smart-recovery phase: «إرسال تنبيه عند الرجوع» for sold-out sizes of the
// selected color. One size tap + phone + explicit consent checkbox.
// The alert is stored server-side; when that exact variant has stock
// again it surfaces in the admin queue for a one-tap WhatsApp message.
interface RestockAlertProps {
  productId: string;
  color: string;
  /** Sold-out size labels for the selected color. */
  soldOutSizes: string[];
}

const RestockAlert: React.FC<RestockAlertProps> = ({
  productId,
  color,
  soldOutSizes,
}) => {
  const [open, setOpen] = useState(false);
  const [size, setSize] = useState("");
  const [phone, setPhone] = useState("");
  const [consent, setConsent] = useState(false);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  if (soldOutSizes.length === 0) return null;

  const onSubmit = async () => {
    if (saving) return;
    if (!size) {
      toast.error("اختر المقاس اللي مستنيه الأول.");
      return;
    }
    if (!consent) {
      toast.error("وافق على التنبيه الأول.");
      return;
    }
    setSaving(true);
    try {
      const { data } = await axios.post("/api/stock-alerts", {
        productId,
        color,
        size,
        phone: phone.trim(),
        consent: true,
      });
      setDone(true);
      toast.success(data?.message ?? "تمام، هنعلمك أول ما المقاس يرجع.");
    } catch (error: any) {
      toast.error(
        error?.response?.data?.error ??
          "معرفناش نسجل التنبيه دلوقتي. حاول مرة أخرى."
      );
    } finally {
      setSaving(false);
    }
  };

  if (done) {
    return (
      <p className="mt-3 font-extrabold text-green-700" aria-live="polite">
        تمام، هنعلمك على واتساب أول ما المقاس يرجع ✓
      </p>
    );
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-3 flex items-center gap-1.5 text-sm font-extrabold text-brand-dark underline decoration-2 underline-offset-4 hover:text-ink"
      >
        <BellRing size={17} strokeWidth={2.6} aria-hidden />
        المقاس خلص؟ تنبيه عند الرجوع
      </button>
    );
  }

  return (
    <div className="mt-3 border-2 border-ink bg-white p-4 shadow-hard">
      <p className="font-extrabold">تنبيه عند رجوع المقاس</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {soldOutSizes.map((label) => (
          <button
            key={label}
            type="button"
            aria-pressed={size === label}
            onClick={() => setSize(label)}
            className={`flex min-h-11 min-w-[48px] items-center justify-center border-2 border-ink px-3 text-sm font-extrabold ${
              size === label ? "bg-ink text-paper shadow-hard" : "bg-white"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      <input
        type="tel"
        inputMode="tel"
        dir="ltr"
        placeholder="01xxxxxxxxx"
        aria-label="رقم الموبايل"
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
        className="mt-3 h-12 w-full border-2 border-ink bg-white px-3 text-base font-semibold outline-none focus:shadow-hard"
      />
      <label className="mt-3 flex cursor-pointer items-start gap-2 text-sm font-semibold text-neutral-700">
        <input
          type="checkbox"
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
          className="mt-0.5 h-5 w-5 shrink-0 accent-[#35B26F]"
        />
        موافقة تبعتولي رسالة واتساب واحدة لما المقاس ده يرجع.
      </label>
      <Button
        onClick={onSubmit}
        disabled={saving}
        className="mt-3 h-12 w-full border-2 border-ink bg-brand font-extrabold text-white shadow-hard hover:bg-ink"
      >
        إرسال تنبيه عند الرجوع
      </Button>
    </div>
  );
};

export default RestockAlert;
