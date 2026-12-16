"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import TitleHeader from "../../_components/title-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import Spinner from "@/components/Spinner";
import { isOverridePrice } from "@/lib/shipping";

type RateState = {
  governorate: string;
  price: string;
  enabled: boolean;
  zoneKey: string;
  zoneName: string;
};

type ZoneState = {
  key: string;
  name: string;
  price: string;
  deliveryEstimate: string;
  governorates: string[];
};

// Shipping-upgrade phase: zones with reference price + delivery
// estimate, per-governorate overrides (exception badge + reset),
// disable toggle, search, bulk apply and one save with a dirty-state
// warning. Effective price is always the governorate's own price;
// «تطبيق سعر المنطقة» writes the zone price into its governorates
// (clearing their overrides), then «حفظ» persists everything at once.
const ShippingSettingsPage = () => {
  const [rates, setRates] = useState<RateState[]>([]);
  const [zones, setZones] = useState<ZoneState[]>([]);
  const [threshold, setThreshold] = useState<string>("0");
  const [exchangeDays, setExchangeDays] = useState<string>("14");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkPrice, setBulkPrice] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const savedSnapshotRef = useRef<string>("");

  const snapshot = (r: RateState[], z: ZoneState[], t: string, e: string) =>
    JSON.stringify({ rates: r, zones: z, threshold: t, exchangeDays: e });

  const applyServerData = (data: any) => {
    const nextRates: RateState[] = (data.rates ?? []).map((rate: any) => ({
      governorate: rate.governorate,
      price: String(rate.price ?? 0),
      enabled: rate.enabled !== false,
      zoneKey: rate.zoneKey,
      zoneName: rate.zoneName,
    }));
    const nextZones: ZoneState[] = (data.zones ?? []).map((zone: any) => ({
      key: zone.key,
      name: zone.name,
      price: String(zone.price ?? 0),
      deliveryEstimate: zone.deliveryEstimate ?? "",
      governorates: zone.governorates ?? [],
    }));
    const nextThreshold = String(data.freeShippingThreshold ?? 0);
    const nextExchangeDays = String(data.exchangeDays ?? 14);
    setRates(nextRates);
    setZones(nextZones);
    setThreshold(nextThreshold);
    setExchangeDays(nextExchangeDays);
    savedSnapshotRef.current = snapshot(
      nextRates,
      nextZones,
      nextThreshold,
      nextExchangeDays
    );
  };

  useEffect(() => {
    const fetchShipping = async () => {
      try {
        const { data } = await axios.get("/api/shipping");
        applyServerData(data);
      } catch (error) {
        toast.error("حدث خطأ أثناء تحميل إعدادات الشحن.");
      } finally {
        setIsLoading(false);
      }
    };
    fetchShipping();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isDirty =
    !isLoading &&
    snapshot(rates, zones, threshold, exchangeDays) !==
      savedSnapshotRef.current;

  // Hardening: governorates that cannot take orders right now
  // (disabled or unpriced/0) — checkout rejects them, so warn loudly.
  const unavailableRates = rates.filter(
    (rate) => !rate.enabled || !(Number(rate.price) > 0)
  );

  useEffect(() => {
    if (!isDirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isDirty]);

  const zoneByKey = useMemo(
    () => new Map(zones.map((zone) => [zone.key, zone])),
    [zones]
  );

  const visibleRates = useMemo(() => {
    const query = search.trim();
    if (!query) return rates;
    return rates.filter(
      (rate) =>
        rate.governorate.includes(query) || rate.zoneName.includes(query)
    );
  }, [rates, search]);

  const updateRate = (governorate: string, patch: Partial<RateState>) =>
    setRates((prev) =>
      prev.map((rate) =>
        rate.governorate === governorate ? { ...rate, ...patch } : rate
      )
    );

  const updateZone = (key: string, patch: Partial<ZoneState>) =>
    setZones((prev) =>
      prev.map((zone) => (zone.key === key ? { ...zone, ...patch } : zone))
    );

  const applyZonePrice = (zone: ZoneState) => {
    setRates((prev) =>
      prev.map((rate) =>
        rate.zoneKey === zone.key ? { ...rate, price: zone.price } : rate
      )
    );
    toast.success(
      `اتطبق سعر ${zone.name} على محافظاتها — اضغط حفظ عشان يثبت.`
    );
  };

  const applyBulkPrice = (target: "selected" | "all") => {
    const price = Number(bulkPrice);
    if (bulkPrice.trim() === "" || Number.isNaN(price) || price < 0) {
      toast.error("اكتب سعر صحيح الأول.");
      return;
    }
    if (target === "selected" && selected.size === 0) {
      toast.error("اختر محافظة واحدة على الأقل.");
      return;
    }
    setRates((prev) =>
      prev.map((rate) =>
        target === "all" || selected.has(rate.governorate)
          ? { ...rate, price: String(price) }
          : rate
      )
    );
    toast.success("اتطبق السعر — اضغط حفظ عشان يثبت.");
  };

  const toggleSelected = (governorate: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(governorate)) next.delete(governorate);
      else next.add(governorate);
      return next;
    });

  const allVisibleSelected =
    visibleRates.length > 0 &&
    visibleRates.every((rate) => selected.has(rate.governorate));

  const toggleSelectVisible = () =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        visibleRates.forEach((rate) => next.delete(rate.governorate));
      } else {
        visibleRates.forEach((rate) => next.add(rate.governorate));
      }
      return next;
    });

  const handleSave = async () => {
    const invalidRate = rates.find(
      (rate) =>
        rate.price.trim() === "" ||
        Number.isNaN(Number(rate.price)) ||
        Number(rate.price) < 0
    );
    if (invalidRate) {
      toast.error(`سعر شحن غير صالح لمحافظة ${invalidRate.governorate}.`);
      return;
    }
    const invalidZone = zones.find(
      (zone) =>
        zone.price.trim() === "" ||
        Number.isNaN(Number(zone.price)) ||
        Number(zone.price) < 0
    );
    if (invalidZone) {
      toast.error(`سعر غير صالح لمنطقة ${invalidZone.name}.`);
      return;
    }
    setIsSaving(true);
    try {
      const { data } = await axios.put("/api/shipping", {
        rates: rates.map((rate) => ({
          governorate: rate.governorate,
          price: Number(rate.price),
          enabled: rate.enabled,
        })),
        zones: zones.map((zone) => ({
          key: zone.key,
          price: Number(zone.price),
          deliveryEstimate: zone.deliveryEstimate.trim(),
        })),
        freeShippingThreshold: Number(threshold) || 0,
        exchangeDays: Number(exchangeDays),
      });
      applyServerData(data);
      toast.success("تم حفظ إعدادات الشحن بنجاح.");
    } catch (error: any) {
      toast.error(
        error?.response?.data?.error ?? "حدث خطأ أثناء الحفظ."
      );
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return <Spinner />;
  }

  return (
    <div className="p-4 mt-2 w-full max-w-5xl mx-auto">
      <TitleHeader
        title="إعدادات الشحن"
        description="مناطق الشحن وأسعار المحافظات وحد الشحن المجاني"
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
        <label htmlFor="exchangeDays" className="font-semibold">
          مدة استبدال المقاس (يوم)
        </label>
        <Input
          id="exchangeDays"
          type="number"
          min={1}
          max={60}
          value={exchangeDays}
          onChange={(e) => setExchangeDays(e.target.value)}
        />
        <p className="text-sm text-gray-500">
          الرقم ده هو اللي بيظهر للعميل في المتجر وسياسة الاستبدال.
        </p>
      </div>

      {unavailableRates.length > 0 ? (
        <div
          role="alert"
          className="mb-6 border-2 border-red-600 bg-red-50 p-4 font-bold text-red-800"
        >
          <p>
            تنبيه: {unavailableRates.length} محافظة مش هتقدر تستقبل طلبات
            حاليًا (معطّلة أو سعر شحنها صفر/مش متسعّر) — العميل هيشوفها
            غير متاحة عند إتمام الطلب:
          </p>
          <p className="mt-1 text-sm">
            {unavailableRates
              .map(
                (rate) =>
                  `${rate.governorate}${rate.enabled ? " (بدون سعر)" : " (معطّلة)"}`
              )
              .join("، ")}
          </p>
        </div>
      ) : null}

      <h2 className="text-lg font-bold mb-1">مناطق الشحن</h2>
      <p className="text-sm text-gray-500 mb-3">
        حدد سعر المنطقة واضغط «تطبيق على محافظات المنطقة» فيتكتب على كل
        محافظاتها. أي محافظة تعدل سعرها لوحدها بعد كده بتتوسم «استثناء»
        وتقدر ترجعها لسعر المنطقة. مدة التوصيل بتظهر للعميل زي ما تكتبها،
        وسيبها فاضية لو مش عايز تعرض مدة.
      </p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 mb-8">
        {zones.map((zone) => {
          const zoneRates = rates.filter((rate) => rate.zoneKey === zone.key);
          const exceptions = zoneRates.filter((rate) =>
            isOverridePrice(Number(rate.price) || 0, Number(zone.price) || 0)
          ).length;
          return (
            <div key={zone.key} className="border rounded-md p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-bold">{zone.name}</h3>
                <span className="text-xs text-gray-500">
                  {zone.governorates.length} محافظة
                  {exceptions > 0 ? ` — ${exceptions} استثناء` : ""}
                </span>
              </div>
              <p className="text-xs text-gray-500 mt-1 leading-5">
                {zone.governorates.join("، ")}
              </p>
              <label className="block mt-3 text-sm font-semibold">
                سعر المنطقة (ج.م)
                <Input
                  type="number"
                  min={0}
                  value={zone.price}
                  onChange={(e) => updateZone(zone.key, { price: e.target.value })}
                  className="mt-1"
                />
              </label>
              <label className="block mt-3 text-sm font-semibold">
                مدة التوصيل التقديرية
                <Input
                  type="text"
                  placeholder="مثال: 1-2 أيام"
                  maxLength={80}
                  value={zone.deliveryEstimate}
                  onChange={(e) =>
                    updateZone(zone.key, { deliveryEstimate: e.target.value })
                  }
                  className="mt-1"
                />
              </label>
              <Button
                type="button"
                variant="outline"
                className="mt-3 w-full"
                onClick={() => applyZonePrice(zone)}
              >
                تطبيق السعر على محافظات المنطقة
              </Button>
            </div>
          );
        })}
      </div>

      <h2 className="text-lg font-bold mb-3">أسعار المحافظات</h2>
      <div className="flex flex-wrap items-end gap-3 mb-3">
        <label className="text-sm font-semibold">
          بحث عن محافظة أو منطقة
          <Input
            type="search"
            placeholder="ابحث…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="mt-1 w-56"
          />
        </label>
        <label className="text-sm font-semibold">
          سعر جماعي (ج.م)
          <Input
            type="number"
            min={0}
            value={bulkPrice}
            onChange={(e) => setBulkPrice(e.target.value)}
            className="mt-1 w-32"
          />
        </label>
        <Button
          type="button"
          variant="outline"
          onClick={() => applyBulkPrice("selected")}
        >
          تطبيق على المحدد ({selected.size})
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => applyBulkPrice("all")}
        >
          تطبيق على الكل
        </Button>
        {selected.size > 0 ? (
          <button
            type="button"
            className="text-sm font-semibold underline"
            onClick={() => setSelected(new Set())}
          >
            إلغاء التحديد
          </button>
        ) : null}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm border">
          <thead>
            <tr className="border-b bg-gray-50 text-start">
              <th className="p-2 text-start">
                <input
                  type="checkbox"
                  aria-label="تحديد كل المحافظات الظاهرة"
                  checked={allVisibleSelected}
                  onChange={toggleSelectVisible}
                  className="h-4 w-4"
                />
              </th>
              <th className="p-2 text-start">المحافظة</th>
              <th className="p-2 text-start">المنطقة</th>
              <th className="p-2 text-start">سعر الشحن (ج.م)</th>
              <th className="p-2 text-start">الحالة</th>
              <th className="p-2 text-start">الشحن متاح</th>
            </tr>
          </thead>
          <tbody>
            {visibleRates.map((rate) => {
              const zone = zoneByKey.get(rate.zoneKey);
              const override = zone
                ? isOverridePrice(
                    Number(rate.price) || 0,
                    Number(zone.price) || 0
                  )
                : false;
              return (
                <tr
                  key={rate.governorate}
                  className={`border-b ${rate.enabled ? "" : "opacity-55"}`}
                >
                  <td className="p-2">
                    <input
                      type="checkbox"
                      aria-label={`تحديد ${rate.governorate}`}
                      checked={selected.has(rate.governorate)}
                      onChange={() => toggleSelected(rate.governorate)}
                      className="h-4 w-4"
                    />
                  </td>
                  <td className="p-2 font-semibold">
                    {rate.governorate}
                    {!rate.enabled ? (
                      <span className="ms-2 rounded bg-red-100 px-1.5 py-0.5 text-xs font-bold text-red-700">
                        معطّلة
                      </span>
                    ) : null}
                  </td>
                  <td className="p-2 text-gray-600">{rate.zoneName}</td>
                  <td className="p-2">
                    <Input
                      type="number"
                      min={0}
                      value={rate.price}
                      onChange={(e) =>
                        updateRate(rate.governorate, { price: e.target.value })
                      }
                      className="max-w-[140px]"
                      aria-label={`سعر شحن ${rate.governorate}`}
                    />
                  </td>
                  <td className="p-2">
                    {override && zone ? (
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-xs font-bold text-amber-800">
                          استثناء عن المنطقة
                        </span>
                        <button
                          type="button"
                          className="text-xs font-bold underline"
                          onClick={() =>
                            updateRate(rate.governorate, { price: zone.price })
                          }
                        >
                          رجوع لسعر المنطقة
                        </button>
                      </span>
                    ) : (
                      <span className="text-xs text-gray-500">سعر المنطقة</span>
                    )}
                  </td>
                  <td className="p-2">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={rate.enabled}
                      aria-label={`الشحن إلى ${rate.governorate}`}
                      onClick={() =>
                        updateRate(rate.governorate, {
                          enabled: !rate.enabled,
                        })
                      }
                      className={`relative h-6 w-11 rounded-full transition-colors ${
                        rate.enabled ? "bg-green-600" : "bg-gray-300"
                      }`}
                    >
                      <span
                        className="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all"
                        style={{
                          insetInlineStart: rate.enabled ? "22px" : "2px",
                        }}
                      />
                    </button>
                  </td>
                </tr>
              );
            })}
            {visibleRates.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-4 text-center text-gray-500">
                  مفيش محافظة مطابقة للبحث.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="sticky bottom-0 mt-6 flex flex-wrap items-center gap-3 border-t bg-white/95 py-3">
        <Button
          disabled={isSaving}
          onClick={handleSave}
          className="bg-green-600"
        >
          {isSaving ? "جاري الحفظ…" : "حفظ إعدادات الشحن"}
        </Button>
        {isDirty ? (
          <span role="status" className="text-sm font-bold text-amber-700">
            عندك تغييرات مش محفوظة — اضغط حفظ قبل ما تسيب الصفحة.
          </span>
        ) : (
          <span className="text-sm text-gray-500">كل التغييرات محفوظة.</span>
        )}
      </div>
    </div>
  );
};

export default ShippingSettingsPage;
