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
  const [giftFee, setGiftFee] = useState<string>("0");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    axios
      .get("/api/admin/store-theme")
      .then((res) => {
        setTheme(parseTheme(res.data?.theme));
        setGiftFee(String(res.data?.giftWrapFee ?? 0));
      })
      .catch(() => setTheme("zoma"));
  }, []);

  const save = async (nextTheme: Theme) => {
    if (saving) return;
    setSaving(true);
    try {
      const fee = Number(giftFee);
      const res = await axios.put("/api/admin/store-theme", {
        theme: nextTheme,
        giftWrapFee: Number.isFinite(fee) ? fee : 0,
      });
      setTheme(parseTheme(res.data?.theme));
      setGiftFee(String(res.data?.giftWrapFee ?? 0));
      toast.success(
        nextTheme === "zoma"
          ? "هوية ZOMA شغالة — المتجر جاهز للتشغيل واستقبال الطلبات"
          : "اتفعّلت هوية أطفال «حضن الأم» كخيار متقدم"
      );
    } catch {
      toast.error("تعذر حفظ الهوية — حاول مرة أخرى");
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
        <label
          htmlFor="gift-wrap-fee"
          className="flex items-center gap-2 font-extrabold"
        >
          <Gift size={18} className="text-brand-dark" aria-hidden />
          رسوم تغليف الهدية (جنيه)
        </label>
        <p className="mt-1 text-sm font-semibold text-neutral-600">
          العميلة تقدر تختار تغليف هدية وكارت إهداء عند إتمام الطلب.
          سيبها 0 لو التغليف مجاني.
        </p>
        <div className="mt-3 flex items-center gap-3">
          <input
            id="gift-wrap-fee"
            type="number"
            min={0}
            max={1000}
            step={1}
            inputMode="numeric"
            value={giftFee}
            onChange={(e) => setGiftFee(e.target.value)}
            className="min-h-11 w-32 border-2 border-ink px-3 py-2 font-bold"
          />
          <button
            type="button"
            disabled={theme === null || saving}
            onClick={() => save(theme ?? "zoma")}
            className="min-h-11 border-2 border-ink bg-brand px-4 py-2 font-extrabold text-white shadow-hard transition disabled:opacity-50"
          >
            حفظ الرسوم
          </button>
        </div>
      </div>
    </section>
  );
};

export default StoreThemePanel;
