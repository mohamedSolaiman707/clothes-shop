"use client";

import { useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { MessageCircle } from "lucide-react";

import useCart from "@/hooks/use-cart";
import { Button } from "@/components/ui/button";

// Smart-recovery phase: «إرسال سلة الشراء واتساب» opt-in on the cart
// page. Explicit consent by design: she types her number and taps the
// button — nothing is saved before that. The snapshot is resolved
// server-side; the admin later sends ONE polite WhatsApp reminder
// with a signed link that restores this exact cart.
const SaveCartBox = () => {
  const items = useCart((state) => state.items);
  const [phone, setPhone] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  if (items.length === 0) return null;

  const onSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await axios.post("/api/saved-cart", {
        phone: phone.trim(),
        consent: true,
        source: "cart",
        items: items.map((item) => ({
          productId: item.id,
          color: item.color ?? null,
          size: item.size ?? null,
          quantity: item.quantity,
        })),
      });
      setSaved(true);
      toast.success("اتحفظت السلة، واللينك هيتبعت واتساب.");
    } catch (error: any) {
      toast.error(
        error?.response?.data?.error ??
          "معرفناش نحفظ السلة دلوقتي. حاول مرة أخرى."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mt-6 border-2 border-ink bg-white p-4 shadow-hard">
      <p className="flex items-center gap-2 font-extrabold">
        <MessageCircle size={20} className="text-brand" aria-hidden />
        إكمال الطلب لاحقًا؟
      </p>
      <p className="mt-1 text-sm font-semibold text-neutral-600">
        تسجيل رقم الموبايل لإرسال سلة الشراء واتساب بلينك يرجعها زي ما هي،
        إكمال الطلب في أي وقت. من غير إزعاج، وإيقاف التنبيهات متاح في أي لحظة.
      </p>
      {saved ? (
        <p className="mt-3 font-extrabold text-green-700" aria-live="polite">
          تمام، السلة محفوظة ✓
        </p>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          <input
            type="tel"
            inputMode="tel"
            dir="ltr"
            placeholder="01xxxxxxxxx"
            aria-label="رقم الموبايل"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="h-12 min-w-[180px] flex-1 border-2 border-ink bg-white px-3 text-base font-semibold outline-none focus:shadow-hard"
          />
          <Button
            onClick={onSave}
            disabled={saving || phone.trim().length < 11}
            className="h-12 border-2 border-ink bg-brand px-5 font-extrabold text-white shadow-hard hover:bg-ink"
          >
            إرسال سلة الشراء واتساب
          </Button>
        </div>
      )}
    </div>
  );
};

export default SaveCartBox;
