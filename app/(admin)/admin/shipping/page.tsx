"use client";

import React, { useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import TitleHeader from "../../_components/title-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import Spinner from "@/components/Spinner";

type ShippingRateItem = {
  governorate: string;
  price: number;
};

// Phase 2: admin screen for per-governorate shipping prices and the
// free-shipping threshold. Values are stored server-side via
// /api/shipping (PUT is admin-only).
const ShippingSettingsPage = () => {
  const [rates, setRates] = useState<ShippingRateItem[]>([]);
  const [threshold, setThreshold] = useState<string>("0");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    const fetchShipping = async () => {
      try {
        const { data } = await axios.get("/api/shipping");
        setRates(data.rates ?? []);
        setThreshold(String(data.freeShippingThreshold ?? 0));
      } catch (error) {
        toast.error("حدث خطأ أثناء تحميل إعدادات الشحن.");
      } finally {
        setIsLoading(false);
      }
    };

    fetchShipping();
  }, []);

  const handlePriceChange = (governorate: string, value: string) => {
    setRates((prev) =>
      prev.map((rate) =>
        rate.governorate === governorate
          ? { ...rate, price: value === "" ? 0 : Number(value) }
          : rate
      )
    );
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const { data } = await axios.put("/api/shipping", {
        rates,
        freeShippingThreshold: Number(threshold) || 0,
      });
      setRates(data.rates ?? []);
      setThreshold(String(data.freeShippingThreshold ?? 0));
      toast.success("تم حفظ إعدادات الشحن بنجاح.");
    } catch (error) {
      toast.error("حدث خطأ أثناء الحفظ.");
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return <Spinner />;
  }

  return (
    <div className="p-4 mt-2 w-3/4 max-md:w-full mx-auto">
      <TitleHeader
        title="إعدادات الشحن"
        description="أسعار الشحن لكل محافظة وحد الشحن المجاني"
      />

      <div className="border rounded-md p-4 mb-6 flex flex-col gap-y-2 max-w-md">
        <label htmlFor="freeShippingThreshold" className="font-semibold">
          حد الشحن المجاني (ج.م)
        </label>
        <Input
          id="freeShippingThreshold"
          type="number"
          min={0}
          value={threshold}
          onChange={(e) => setThreshold(e.target.value)}
        />
        <p className="text-sm text-gray-500">
          الطلبات التي تصل قيمتها إلى هذا المبلغ أو أكثر يكون شحنها مجانيًا.
          اتركه صفرًا لتعطيل الشحن المجاني.
        </p>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm border max-w-2xl">
          <thead>
            <tr className="border-b bg-gray-50 text-start">
              <th className="p-2 text-start">المحافظة</th>
              <th className="p-2 text-start">سعر الشحن (ج.م)</th>
            </tr>
          </thead>
          <tbody>
            {rates.map((rate) => (
              <tr key={rate.governorate} className="border-b">
                <td className="p-2">{rate.governorate}</td>
                <td className="p-2">
                  <Input
                    type="number"
                    min={0}
                    value={rate.price}
                    onChange={(e) =>
                      handlePriceChange(rate.governorate, e.target.value)
                    }
                    className="max-w-[160px]"
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Button
        disabled={isSaving}
        onClick={handleSave}
        className="mt-6 bg-green-600"
      >
        حفظ إعدادات الشحن
      </Button>
    </div>
  );
};

export default ShippingSettingsPage;
