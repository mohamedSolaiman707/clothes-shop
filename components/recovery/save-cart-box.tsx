"use client";

import { useState } from "react";
import { http as axios } from "@/lib/http";
import { toast } from "@/lib/toast";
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
  const [open, setOpen] = useState(false);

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
    <div className="mt-4 text-center lg:text-start">
      {!open && !saved ? (
        <button type="button" onClick={() => setOpen(true)} className="inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-sm font-extrabold text-[#1F7A5C] underline decoration-[#BFE3D2] decoration-2 underline-offset-4">
          <MessageCircle size={17} aria-hidden />
          هكمّل بعدين؟ ابعتي السلة لنفسك واتساب
        </button>
      ) : (
        <div className="rounded-3xl bg-white p-4 text-start ring-1 ring-[#DDEEE5]">
          <p className="flex items-center gap-2 font-extrabold">
            <MessageCircle size={19} className="text-[#2FA37C]" aria-hidden />
            إكمال الطلب لاحقًا؟
          </p>
          <p className="mt-1 text-sm font-semibold text-neutral-600">
            اكتبي رقمك وهنبعت لك لينك واتساب يرجّع سلتك زي ما هي. تذكير واحد بس، من غير إزعاج.
          </p>
          {saved ? (
            <p className="mt-3 font-extrabold text-[#1F7A5C]" aria-live="polite">تمام، السلة محفوظة ✓</p>
          ) : (
            <div className="mt-3 flex flex-wrap gap-2">
              <input type="tel" inputMode="tel" dir="ltr" placeholder="01xxxxxxxxx" aria-label="رقم الموبايل" value={phone} onChange={(e) => setPhone(e.target.value)} className="h-11 min-w-[170px] flex-1 rounded-full border border-[#BFE3D2] bg-white px-4 text-base font-semibold outline-none focus:ring-2 focus:ring-[#2FA37C]/40" />
              <Button onClick={onSave} disabled={saving || phone.trim().length < 11} className="h-11 rounded-full bg-[#2FA37C] px-5 font-extrabold text-white hover:bg-[#278A6A]">إرسال واتساب</Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default SaveCartBox;
