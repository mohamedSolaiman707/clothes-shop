"use client";

import { useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { Copy, Truck } from "lucide-react";

import { GOVERNORATES } from "@/lib/governorates";

// Bosta prep: shipping integration settings. The API key and
// webhook secret live in server env vars only — this panel shows
// configured-or-not and the webhook URL to paste into Bosta, never
// a secret value. Dormant until enabled + key configured.
type Pickup = {
  governorate: string;
  district: string;
  address: string;
  contactName: string;
  contactPhone: string;
};

const emptyPickup: Pickup = {
  governorate: "",
  district: "",
  address: "",
  contactName: "",
  contactPhone: "",
};

const BostaPanel = () => {
  const [enabled, setEnabled] = useState(false);
  const [pickup, setPickup] = useState<Pickup>(emptyPickup);
  const [keyConfigured, setKeyConfigured] = useState<boolean | null>(null);
  const [secretConfigured, setSecretConfigured] = useState<boolean | null>(
    null
  );
  const [mode, setMode] = useState<string>("live");
  const [webhookUrl, setWebhookUrl] = useState("");
  const [secretHeader, setSecretHeader] = useState("x-bosta-secret");
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    axios
      .get("/api/admin/bosta")
      .then((res) => {
        setEnabled(res.data?.enabled === true);
        setPickup({ ...emptyPickup, ...(res.data?.pickup ?? {}) });
        setKeyConfigured(res.data?.keyConfigured === true);
        setSecretConfigured(res.data?.secretConfigured === true);
        setMode(String(res.data?.mode ?? "live"));
        setWebhookUrl(String(res.data?.webhookUrl ?? ""));
        setSecretHeader(String(res.data?.webhookSecretHeader ?? "x-bosta-secret"));
      })
      .catch(() => toast.error("تعذر تحميل إعدادات Bosta"))
      .finally(() => setLoaded(true));
  }, []);

  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const res = await axios.put("/api/admin/bosta", { enabled, pickup });
      setEnabled(res.data?.enabled === true);
      setPickup({ ...emptyPickup, ...(res.data?.pickup ?? {}) });
      toast.success(
        enabled
          ? keyConfigured
            ? "ربط Bosta شغال — زرار إنشاء الشحنة ظاهر في الطلبات المؤكدة"
            : "اتحفظت الإعدادات — فاضل مفتاح Bosta يتحط في السيرفر"
          : "اتحفظت الإعدادات — ربط Bosta مقفول"
      );
    } catch (err) {
      toast.error(
        (err as { response?: { data?: { error?: string } } })?.response?.data
          ?.error ?? "تعذر الحفظ — حاول مرة أخرى"
      );
    } finally {
      setSaving(false);
    }
  };

  const copyWebhook = async () => {
    try {
      await navigator.clipboard.writeText(webhookUrl);
      toast.success("اتنسخ رابط الويب هوك");
    } catch {
      toast.error("انسخ الرابط يدويًا من الخانة");
    }
  };

  const fieldClass =
    "mt-1 block min-h-11 w-full border-2 border-ink px-3 py-2 font-bold disabled:opacity-40";
  const statusPill = (ok: boolean | null, yes: string, no: string) => (
    <span
      className={`inline-block rounded-full border px-2.5 py-1 text-xs font-extrabold ${
        ok
          ? "border-emerald-300 bg-emerald-100 text-emerald-800"
          : "border-amber-300 bg-amber-100 text-amber-800"
      }`}
    >
      {ok === null ? "جاري التحقق…" : ok ? yes : no}
    </span>
  );

  return (
    <section className="w-full max-w-3xl border-2 border-ink bg-white p-5 shadow-hard">
      <h2 className="flex items-center gap-2 text-lg font-black">
        <Truck size={20} className="text-brand-dark" aria-hidden />
        ربط Bosta للشحن
      </h2>
      <p className="mt-2 text-sm font-semibold leading-relaxed text-neutral-600">
        لما الربط يشتغل، الطلب المؤكد يتحول لشحنة Bosta بضغطة واحدة من
        صفحة الطلبات، وحالة الشحنة ترجع للمتجر لوحدها. المفتاح السري
        بيتحط في إعدادات السيرفر بس ومش بيظهر هنا أبدًا.
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {statusPill(keyConfigured, "المفتاح مضبوط في السيرفر", "المفتاح مش مضبوط لسه")}
        {statusPill(
          secretConfigured,
          "سر الويب هوك مضبوط",
          "سر الويب هوك مش مضبوط لسه"
        )}
        <span className="inline-block rounded-full border border-neutral-300 bg-neutral-100 px-2.5 py-1 text-xs font-extrabold text-neutral-700">
          {mode === "staging" ? "وضع التجربة (staging)" : "الوضع الحقيقي"}
        </span>
      </div>

      <label className="mt-4 flex min-h-11 cursor-pointer items-center gap-3 font-extrabold">
        <input
          type="checkbox"
          checked={enabled}
          disabled={!loaded}
          onChange={(e) => setEnabled(e.target.checked)}
          className="h-5 w-5 accent-[#2FA37C]"
        />
        تفعيل ربط Bosta
        <span className="text-sm font-bold text-neutral-500">
          {enabled ? "مفعّل" : "مقفول — الشحن يدوي زي دلوقتي"}
        </span>
      </label>

      <div className="mt-3 grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="bosta-pickup-governorate" className="font-bold">
            محافظة الاستلام
          </label>
          <select
            id="bosta-pickup-governorate"
            disabled={!enabled}
            value={pickup.governorate}
            onChange={(e) =>
              setPickup((p) => ({ ...p, governorate: e.target.value }))
            }
            className={fieldClass}
          >
            <option value="">اختار المحافظة</option>
            {GOVERNORATES.map((gov) => (
              <option key={gov} value={gov}>
                {gov}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="bosta-pickup-district" className="font-bold">
            منطقة/حي الاستلام
          </label>
          <input
            id="bosta-pickup-district"
            disabled={!enabled}
            value={pickup.district}
            onChange={(e) =>
              setPickup((p) => ({ ...p, district: e.target.value }))
            }
            placeholder="مثال: طنطا أول"
            className={fieldClass}
          />
          <p className="mt-1 text-xs font-semibold text-neutral-500">
            اكتبها زي اسم المنطقة الرسمي عند Bosta بالظبط.
          </p>
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="bosta-pickup-address" className="font-bold">
            عنوان الاستلام بالتفصيل
          </label>
          <input
            id="bosta-pickup-address"
            disabled={!enabled}
            value={pickup.address}
            onChange={(e) =>
              setPickup((p) => ({ ...p, address: e.target.value }))
            }
            placeholder="الشارع، رقم العمارة، وأقرب علامة مميزة"
            className={fieldClass}
          />
        </div>
        <div>
          <label htmlFor="bosta-pickup-contact" className="font-bold">
            اسم مسؤول الاستلام
          </label>
          <input
            id="bosta-pickup-contact"
            disabled={!enabled}
            value={pickup.contactName}
            onChange={(e) =>
              setPickup((p) => ({ ...p, contactName: e.target.value }))
            }
            className={fieldClass}
          />
        </div>
        <div>
          <label htmlFor="bosta-pickup-phone" className="font-bold">
            موبايل مسؤول الاستلام
          </label>
          <input
            id="bosta-pickup-phone"
            dir="ltr"
            inputMode="tel"
            disabled={!enabled}
            value={pickup.contactPhone}
            onChange={(e) =>
              setPickup((p) => ({ ...p, contactPhone: e.target.value }))
            }
            placeholder="01xxxxxxxxx"
            className={`${fieldClass} text-start`}
          />
        </div>
      </div>

      <div className="mt-4 border-t-2 border-dashed border-neutral-200 pt-4">
        <h3 className="font-extrabold">رابط تحديثات الحالة (Webhook)</h3>
        <p className="mt-1 text-sm font-semibold leading-relaxed text-neutral-600">
          في لوحة Bosta: Settings ثم API Integration، اطلب OTP، وحط الرابط
          ده، وضيف هيدر تحقق اسمه{" "}
          <span dir="ltr" className="font-bold">
            {secretHeader}
          </span>{" "}
          وقيمته نفس سر الويب هوك اللي في السيرفر.
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <input
            dir="ltr"
            readOnly
            value={webhookUrl}
            aria-label="رابط ويب هوك Bosta"
            className="min-h-11 min-w-0 flex-1 border-2 border-ink bg-neutral-50 px-3 py-2 text-start text-sm font-bold"
          />
          <button
            type="button"
            onClick={copyWebhook}
            className="flex min-h-11 items-center gap-1.5 border-2 border-ink bg-white px-4 py-2 font-extrabold transition hover:bg-paper"
          >
            <Copy size={16} aria-hidden />
            نسخ
          </button>
        </div>
      </div>

      <button
        type="button"
        disabled={!loaded || saving}
        onClick={save}
        className="mt-5 min-h-11 border-2 border-ink bg-brand px-4 py-2 font-extrabold text-white shadow-hard transition disabled:opacity-50"
      >
        {saving ? "جاري الحفظ…" : "حفظ إعدادات Bosta"}
      </button>
    </section>
  );
};

export default BostaPanel;
