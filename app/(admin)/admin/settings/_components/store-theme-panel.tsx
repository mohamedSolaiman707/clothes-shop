"use client";

import { useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { Baby, Gift, Sparkles } from "lucide-react";

// ZOMA-ready: ZOMA is the default and only storefront identity.
// There is no street option anymore — a legacy stored "street"
// value resolves to ZOMA on the storefront. The generic kids
// identity stays only as an advanced fallback behind a disclosure.
type Theme = "kids" | "zoma";

const parseTheme = (value: unknown): Theme =>
  value === "kids" ? "kids" : "zoma";

const StoreThemePanel = () => {
  const [theme, setTheme] = useState<Theme | null>(null);
  const [giftEnabled, setGiftEnabled] = useState(false);
  const [giftFee, setGiftFee] = useState<string>("0");
  const [giftFreeAbove, setGiftFreeAbove] = useState<string>("0");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    axios
      .get("/api/admin/store-theme")
      .then((res) => {
        setTheme(parseTheme(res.data?.theme));
        setGiftEnabled(res.data?.giftWrapEnabled === true);
        setGiftFee(String(res.data?.giftWrapFee ?? 0));
        setGiftFreeAbove(String(res.data?.giftWrapFreeAbove ?? 0));
      })
      .catch(() => setTheme("zoma"));
  }, []);

  const save = async (nextTheme: Theme, giftOnly = false) => {
    if (saving) return;
    setSaving(true);
    try {
      const fee = Number(giftFee);
      const freeAbove = Number(giftFreeAbove);
      const res = await axios.put("/api/admin/store-theme", {
        theme: nextTheme,
        giftWrapEnabled: giftEnabled,
        giftWrapFee: Number.isFinite(fee) ? fee : 0,
        giftWrapFreeAbove: Number.isFinite(freeAbove) ? freeAbove : 0,
      });
      setTheme(parseTheme(res.data?.theme));
      setGiftEnabled(res.data?.giftWrapEnabled === true);
      setGiftFee(String(res.data?.giftWrapFee ?? 0));
      setGiftFreeAbove(String(res.data?.giftWrapFreeAbove ?? 0));
      toast.success(
        giftOnly
          ? giftEnabled
            ? "اتحفظت إعدادات التغليف — الخيار ظاهر للعميلة دلوقتي"
            : "اتحفظت إعدادات التغليف — الخيار مخفي عن العميلة"
          : nextTheme === "zoma"
            ? "هوية ZOMA شغالة — المتجر جاهز للتشغيل واستقبال الطلبات"
            : "اتفعّلت هوية أطفال «حضن الأم» كخيار متقدم"
      );
    } catch {
      toast.error("تعذر الحفظ — حاول مرة أخرى");
    } finally {
      setSaving(false);
    }
  };

  const optionClass = (active: boolean) =>
    `flex min-h-11 flex-1 items-center justify-center gap-2 border-2 px-3 py-2 font-extrabold transition disabled:opacity-50 ${
      active
        ? "border-ink bg-ink text-paper shadow-hard"
        : "border-ink bg-white hover:bg-paper"
    }`;

  return (
    <section className="w-full max-w-3xl border-2 border-ink bg-white p-5 shadow-hard">
      <h2 className="flex items-center gap-2 text-lg font-black">
        <Baby size={20} className="text-brand-dark" aria-hidden />
        هوية المتجر — ZOMA
      </h2>
      <p className="mt-2 text-sm font-semibold leading-relaxed text-neutral-600">
        المتجر بهوية ZOMA افتراضيًا وجاهز للتشغيل واستقبال الطلبات
        والدفع عند الاستلام. مفيش هوية تانية للواجهة؛ أي قيمة قديمة
        محفوظة بتتحول لـZOMA تلقائيًا. المنتجات والطلبات ما بتتغيرش.
      </p>
      <div className="mt-4 flex flex-wrap gap-3" role="group" aria-label="هوية المتجر">
        <button
          type="button"
          disabled={theme === null || saving}
          aria-pressed={theme === "zoma"}
          onClick={() => save("zoma")}
          className={optionClass(theme === "zoma")}
        >
          <Sparkles size={18} aria-hidden />
          ZOMA — الهوية الافتراضية
        </button>
      </div>
      {theme === "zoma" && (
        <p className="mt-3 border-2 border-dashed border-brand bg-[#E3F2E9] px-3 py-2 text-sm font-bold leading-relaxed">
          وضع ZOMA شغال دلوقتي: متجر أطفال حقيقي بهوية ZOMA وبيانات
          فرع طنطا، جاهز لاستقبال الطلبات. قبل الإطلاق سعّري شحن كل
          المحافظات من إعدادات الشحن واعملي طلب تجريبي.
        </p>
      )}
      <details className="mt-4 border-t-2 border-dashed border-neutral-200 pt-3">
        <summary className="cursor-pointer text-sm font-extrabold text-neutral-500">
          خيارات متقدمة
        </summary>
        <div className="mt-3 flex flex-wrap gap-3">
          <button
            type="button"
            disabled={theme === null || saving}
            aria-pressed={theme === "kids"}
            onClick={() => save("kids")}
            className={optionClass(theme === "kids")}
          >
            <Baby size={18} aria-hidden />
            أطفال حضن الأم (احتياطي متقدم)
          </button>
        </div>
        <p className="mt-2 text-sm font-semibold text-neutral-500">
          خيار احتياطي بس — الواجهة الأساسية للعميلة هي ZOMA.
        </p>
      </details>
      <div className="mt-5 border-t-2 border-dashed border-neutral-200 pt-4">
        <h3 className="flex items-center gap-2 font-extrabold">
          <Gift size={18} className="text-brand-dark" aria-hidden />
          تغليف هدية مولود وكارت إهداء
        </h3>
        <p className="mt-1 text-sm font-semibold leading-relaxed text-neutral-600">
          فعّليه بس لو بتغلفوا فعلًا. طول ما هو مقفول، خيار التغليف
          مش هيظهر للعميلة خالص في إتمام الطلب.
        </p>
        <label className="mt-3 flex min-h-11 cursor-pointer items-center gap-3 font-extrabold">
          <input
            type="checkbox"
            checked={giftEnabled}
            onChange={(e) => setGiftEnabled(e.target.checked)}
            className="h-5 w-5 accent-[#2FA37C]"
          />
          إظهار خيار التغليف للعميلة
          <span className="text-sm font-bold text-neutral-500">
            {giftEnabled ? "ظاهر دلوقتي" : "مخفي دلوقتي"}
          </span>
        </label>
        <div className="mt-3 flex flex-wrap items-end gap-4">
          <div>
            <label htmlFor="gift-wrap-fee" className="font-bold">
              رسوم التغليف للطلب (جنيه)
            </label>
            <input
              id="gift-wrap-fee"
              type="number"
              min={0}
              max={1000}
              step={1}
              inputMode="numeric"
              disabled={!giftEnabled}
              value={giftFee}
              onChange={(e) => setGiftFee(e.target.value)}
              className="mt-1 block min-h-11 w-32 border-2 border-ink px-3 py-2 font-bold disabled:opacity-40"
            />
            <p className="mt-1 text-xs font-semibold text-neutral-500">
              سيبيها 0 لو التغليف مجاني دايمًا.
            </p>
          </div>
          <div>
            <label htmlFor="gift-wrap-free-above" className="font-bold">
              مجاني للطلبات فوق (جنيه)
            </label>
            <input
              id="gift-wrap-free-above"
              type="number"
              min={0}
              max={100000}
              step={1}
              inputMode="numeric"
              disabled={!giftEnabled}
              value={giftFreeAbove}
              onChange={(e) => setGiftFreeAbove(e.target.value)}
              className="mt-1 block min-h-11 w-36 border-2 border-ink px-3 py-2 font-bold disabled:opacity-40"
            />
            <p className="mt-1 text-xs font-semibold text-neutral-500">
              سيبيها 0 لو مفيش حد مجاني.
            </p>
          </div>
          <button
            type="button"
            disabled={theme === null || saving}
            onClick={() => save(theme ?? "zoma", true)}
            className="min-h-11 border-2 border-ink bg-brand px-4 py-2 font-extrabold text-white shadow-hard transition disabled:opacity-50"
          >
            حفظ إعدادات التغليف
          </button>
        </div>
      </div>
    </section>
  );
};

export default StoreThemePanel;
