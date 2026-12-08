"use client";

import useCart from "@/hooks/use-cart";
import { Button } from "@/components/ui/button";
import { formatPrice } from "@/lib/format";
import axios from "axios";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import LoadingDots from "./loading-dots";
import { useAuth } from "@clerk/nextjs";
import { useRouter } from "next/navigation";

type ShippingRateItem = {
  governorate: string;
  price: number;
};

const Summary = () => {
  const [loading, setLoading] = useState<boolean>(false);

  const { userId } = useAuth();
  const router = useRouter();

  const searchParams = useSearchParams();
  const items = useCart((state) => state.items);
  const removeAllCart = useCart((state) => state.removeAllCart);

  // Phase 2: shipping by governorate (display only — the final shipping
  // cost is recalculated on the server when ordering is built in Phase 3).
  const [rates, setRates] = useState<ShippingRateItem[]>([]);
  const [freeShippingThreshold, setFreeShippingThreshold] = useState(0);
  const [selectedGovernorate, setSelectedGovernorate] = useState("");

  useEffect(() => {
    if (searchParams.get("success")) {
      toast.success("تم الدفع بنجاح.");
      removeAllCart();
    }

    if (searchParams.get("canceled")) {
      toast.error("حدث خطأ ما.");
    }
  }, [searchParams, removeAllCart]);

  useEffect(() => {
    const fetchShipping = async () => {
      try {
        const { data } = await axios.get("/api/shipping");
        setRates(data.rates ?? []);
        setFreeShippingThreshold(Number(data.freeShippingThreshold) || 0);
      } catch (error) {
        console.error("Error getting shipping rates", error);
      }
    };

    fetchShipping();
  }, []);

  const totalPrice = items.reduce((total, item) => {
    return total + Number(item.totalPrice);
  }, 0);

  const selectedRate = rates.find(
    (rate) => rate.governorate === selectedGovernorate
  );
  const isFreeShipping =
    freeShippingThreshold > 0 && totalPrice >= freeShippingThreshold;
  const shippingPrice = !selectedRate
    ? 0
    : isFreeShipping
    ? 0
    : selectedRate.price;
  const grandTotal = totalPrice + shippingPrice;

  const onCheckout = async () => {
    setLoading(true);
    if (!userId) {
      setLoading(false);
      return router.push("/sign-in");
    }
    const response = await axios.post(
      `${process.env.NEXT_PUBLIC_API_URL}/api/checkout`,
      {
        items,
      }
    );
    setLoading(false);
    window.location = response.data.url;
  };

  return (
    <div className="mt-16 rounded-lg bg-gray-50 px-4 py-6 sm:p-6 lg:col-span-5 lg:mt-0 lg:p-8">
      <h2 className="text-lg font-medium text-gray-900">ملخص الطلب</h2>
      <div className="mt-6 space-y-4">
        <div className="flex flex-col gap-y-2 border-t border-gray-200 pt-4">
          <label htmlFor="governorate" className="text-base font-medium text-gray-900">
            محافظة الشحن
          </label>
          <select
            id="governorate"
            name="governorate"
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            value={selectedGovernorate}
            onChange={(e) => setSelectedGovernorate(e.target.value)}
          >
            <option value="">اختر المحافظة</option>
            {rates.map((rate) => (
              <option key={rate.governorate} value={rate.governorate}>
                {rate.governorate}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-center justify-between">
          <div className="text-base font-medium text-gray-900">المجموع الفرعي</div>
          <p className="text-lg text-gray-900 font-semibold">
            {formatPrice(totalPrice)}
          </p>
        </div>
        <div className="flex items-center justify-between">
          <div className="text-base font-medium text-gray-900">الشحن</div>
          {!selectedRate ? (
            <p className="text-sm text-gray-500">اختر المحافظة لعرض رسوم الشحن</p>
          ) : isFreeShipping ? (
            <p className="text-lg font-semibold text-green-600">شحن مجاني</p>
          ) : (
            <p className="text-lg text-gray-900 font-semibold">
              {formatPrice(shippingPrice)}
            </p>
          )}
        </div>
        {freeShippingThreshold > 0 && !isFreeShipping && (
          <p className="text-sm text-gray-500">
            الشحن مجاني للطلبات بقيمة {formatPrice(freeShippingThreshold)} أو أكثر
          </p>
        )}
        <div className="flex items-center justify-between border-t border-gray-200 pt-4">
          <div className="text-base font-medium text-gray-900">الإجمالي</div>
          <p className="text-lg text-gray-900 font-semibold">
            {formatPrice(grandTotal)}
          </p>
        </div>
      </div>
      <Button disabled={loading} onClick={onCheckout} className="w-full mt-6">
        {loading ? <LoadingDots /> : "إتمام الشراء"}
      </Button>
    </div>
  );
};

export default Summary;
