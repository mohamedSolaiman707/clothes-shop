"use client";

import useCart from "@/hooks/use-cart";
import { Button } from "@/components/ui/button";
import { formatPrice } from "@/lib/format";
import { formatDeliveryEstimate } from "@/lib/shipping";
import axios from "axios";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import FreeShippingProgress from "@/components/free-shipping-progress";
import { DISABLED_GOVERNORATE_MESSAGE } from "@/lib/shipping";

type ShippingRateItem = {
  governorate: string;
  price: number;
  enabled?: boolean;
  deliveryEstimate?: string;
};

// Checkout COD phase: the cart no longer calls any payment endpoint and
// never bounces guests to sign-in. «إتمام الطلب» validates the governorate
// inline, persists it with the cart, and carries it into /checkout where
// the order is placed (guest or signed-in) with cash on delivery. Prices
// shown here are display-only — the server recomputes everything.
const Summary = () => {
  const router = useRouter();
  const items = useCart((state) => state.items);
  const selectedGovernorate = useCart((state) => state.governorate);
  const setGovernorate = useCart((state) => state.setGovernorate);

  const [rates, setRates] = useState<ShippingRateItem[]>([]);
  const [freeShippingThreshold, setFreeShippingThreshold] = useState(0);
  const [governorateError, setGovernorateError] = useState("");

  useEffect(() => {
    const fetchShipping = async () => {
      try {
        const { data } = await axios.get("/api/shipping");
        setRates(Array.isArray(data?.rates) ? data.rates.filter((r: ShippingRateItem) => r && typeof r.governorate === "string" && Number.isFinite(Number(r.price))) : []);
        setFreeShippingThreshold(Number(data?.freeShippingThreshold) || 0);
      } catch (error) {
        console.error("Error getting shipping rates", error);
      }
    };

    fetchShipping();
  }, []);

  const safeItems = Array.isArray(items) ? items.filter(Boolean) : [];
  const totalPrice = safeItems.reduce((total, item) => {
    const line = Number(item.totalPrice);
    const fallback =
      Number(item.finalPrice ?? item.price ?? 0) *
      Math.max(1, Math.floor(Number(item.quantity)) || 1);
    const value = Number.isFinite(line) && line >= 0 ? line : fallback;
    return total + (Number.isFinite(value) && value > 0 ? value : 0);
  }, 0);

  const enabledRates = rates.filter((rate) => rate.enabled !== false);
  const selectedRate = enabledRates.find(
    (rate) => rate.governorate === selectedGovernorate
  );
  // A governorate saved in the cart may have been disabled since.
  const selectedDisabled =
    !!selectedGovernorate &&
    rates.some(
      (rate) =>
        rate.governorate === selectedGovernorate && rate.enabled === false
    );
  const isFreeShipping =
    freeShippingThreshold > 0 && totalPrice >= freeShippingThreshold;
  const shippingPrice = !selectedRate
    ? 0
    : isFreeShipping
    ? 0
    : selectedRate.price;
  const grandTotal = totalPrice + shippingPrice;

  const onCheckout = () => {
    if (selectedDisabled) {
      setGovernorateError(DISABLED_GOVERNORATE_MESSAGE);
      document
        .getElementById("governorate")
        ?.focus({ preventScroll: false });
      return;
    }
    if (!selectedGovernorate) {
      setGovernorateError("اختر محافظة الشحن الأول عشان نكمل الطلب.");
      document
        .getElementById("governorate")
        ?.focus({ preventScroll: false });
      return;
    }
    setGovernorateError("");
    router.push("/checkout");
  };

  return (
    <div className="mt-16 bg-white border-2 border-ink shadow-hard px-4 py-6 sm:p-6 lg:col-span-5 lg:mt-0 lg:p-8">
      <h2 className="text-xl font-extrabold">ملخص الطلب</h2>
      <div className="mt-6 space-y-4">
        <div className="flex flex-col gap-y-2 border-t-2 border-ink/10 pt-4">
          <label htmlFor="governorate" className="text-base font-bold">
            محافظة الشحن
          </label>
          <select
            id="governorate"
            name="governorate"
            aria-invalid={!!governorateError}
            className={`flex h-11 w-full border-2 bg-white px-3 py-2 text-sm font-bold ${
              governorateError ? "border-red-600" : "border-ink"
            }`}
            value={selectedGovernorate}
            onChange={(e) => {
              setGovernorate(e.target.value);
              if (e.target.value) setGovernorateError("");
            }}
          >
            <option value="">اختر المحافظة</option>
            {enabledRates.map((rate) => (
              <option key={rate.governorate} value={rate.governorate}>
                {rate.governorate}
              </option>
            ))}
          </select>
          {governorateError ? (
            <p role="alert" className="text-sm font-bold text-red-600">
              {governorateError}
            </p>
          ) : selectedDisabled ? (
            <p role="alert" className="text-sm font-bold text-red-600">
              {DISABLED_GOVERNORATE_MESSAGE}
            </p>
          ) : selectedRate?.deliveryEstimate ? (
            <p className="text-sm font-semibold text-neutral-500">
              {`مدة التوصيل التقديرية: ${formatDeliveryEstimate(selectedRate.deliveryEstimate)}`}
            </p>
          ) : null}
        </div>
        <div className="flex items-center justify-between">
          <div className="text-base font-bold">المجموع الفرعي</div>
          <p className="text-lg font-extrabold">
            {formatPrice(totalPrice)}
          </p>
        </div>
        <div className="flex items-center justify-between">
          <div className="text-base font-bold">الشحن</div>
          {!selectedRate ? (
            <p className="text-sm text-gray-500">اختر المحافظة لعرض رسوم الشحن</p>
          ) : isFreeShipping ? (
            <p className="text-lg font-extrabold text-green-700">شحن مجاني</p>
          ) : (
            <p className="text-lg font-extrabold">
              {formatPrice(shippingPrice)}
            </p>
          )}
        </div>
        <FreeShippingProgress
          threshold={freeShippingThreshold}
          subtotal={totalPrice}
        />
        <div className="flex items-center justify-between border-t-2 border-ink pt-4">
          <div className="text-base font-extrabold">الإجمالي</div>
          <p className="text-xl font-extrabold text-brand-dark">
            {formatPrice(grandTotal)}
          </p>
        </div>
        <p className="text-sm font-semibold text-neutral-500">
          الدفع عند الاستلام — الإجمالي النهائي بيتأكد وقت تأكيد الطلب.
          تغليف الهدية وكارت الإهداء متاحين عند إتمام الطلب.
        </p>
      </div>
      <Button
        onClick={onCheckout}
        className="w-full mt-6 h-12 bg-ink text-paper font-extrabold text-base border-2 border-ink rounded-none shadow-hard hover:bg-brand hover:text-white"
      >
        إتمام الطلب
      </Button>
    </div>
  );
};

export default Summary;
