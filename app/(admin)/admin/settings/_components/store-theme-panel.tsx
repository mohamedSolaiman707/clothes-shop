"use client";

import { useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { Baby, Gift, Shirt, Sparkles } from "lucide-react";

// Kids theme «حضن الأم»: one simple identity switch + gift wrap fee.
// Street is the default; switching to kids re-skins the whole
// storefront (cream/mint/pastel, age-first homepage) without touching
// products or orders. Gift fee 0 = free wrap with card.
type Theme = "street" | "kids" | "zoma";

const parseTheme = (value: unknown): Theme =>
  value === "kids" || value === "zoma" ? value : "street";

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
      .catch(() => setTheme("street"));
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
          ? "اتفعّل وضع عرض ZOMA — الطلبات متوقفة في نسخة العرض"
          : nextTheme === "kids"
            ? "اتفعّلت هوية أطفال «حضن الأم» في المتجر"
            : "رجعت هوية المتجر الشبابية"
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
        هوية المتجر
      </h2>
      <p className="mt-2 text-sm font-semibold leading-relaxed text-neutral-600">
        اختر شكل المتجر اللي العميلة تشوفه. «شبابي» هو الشكل الحالي،
        و«أطفال حضن الأم» بيحوّل المتجر كله لهوية أطفال هادية: ألوان
        كريمي ونعناعي، تصفح بالعمر، وحزمة مولود وهدية جاهزة. و«ZOMA —
        عرض براند» نسخة عرض بهوية ZOMA وبيانات فرع طنطا، فيها شريط
        «تصور مقترح» والطلبات متوقفة تمامًا. بعد العرض ارجع لـ«شبابي»
        على طول. المنتجات والطلبات ما بتتغيرش.
      </p>
      <div className="mt-4 flex flex-wrap gap-3" role="group" aria-label="هوية المتجر">
        <button
          type="button"
          disabled={theme === null || saving}
          aria-pressed={theme === "street"}
          onClick={() => save("street")}
          className={optionClass(theme === "street")}
        >
          <Shirt size={18} aria-hidden />
          شبابي
        </button>
        <button
          type="button"
          disabled={theme === null || saving}
          aria-pressed={theme === "kids"}
          onClick={() => save("kids")}
          className={optionClass(theme === "kids")}
        >
          <Baby size={18} aria-hidden />
          أطفال حضن الأم
        </button>
        <button
          type="button"
          disabled={theme === null || saving}
          aria-pressed={theme === "zoma"}
          onClick={() => save("zoma")}
          className={optionClass(theme === "zoma")}
        >
          <Sparkles size={18} aria-hidden />
          ZOMA — عرض براند
        </button>
      </div>
      {theme === "zoma" && (
        <p className="mt-3 border-2 border-dashed border-brand bg-[#E3F2E9] px-3 py-2 text-sm font-bold leading-relaxed">
          وضع عرض ZOMA شغال دلوقتي: اللينك بيوري متجر أطفال بهوية ZOMA
          والطلبات متوقفة. ما تبعتش اللينك لبراندات كبار وهو كده، وبعد
          العرض ارجع لـ«شبابي» من هنا.
        </p>
      )}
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
            onClick={() => save(theme ?? "street")}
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
