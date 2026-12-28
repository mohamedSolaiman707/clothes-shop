"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";

import {
  COUPON_STATUS_LABELS,
  couponStatus,
  type CouponStatus,
} from "@/lib/coupons";
import { formatPrice } from "@/lib/format";

// Coupons phase: admin coupon management — create/edit/deactivate/
// delete with Arabic validation, real usage counts and attributed
// revenue from orders. Deleting a redeemed coupon is blocked by the
// API (deactivate instead) so history stays honest.

interface CouponRow {
  id: string;
  code: string;
  type: "percent" | "fixed";
  value: number;
  minSubtotal: number;
  maxDiscount: number | null;
  startsAt: string | null;
  endsAt: string | null;
  usageLimit: number | null;
  perCustomerLimit: number | null;
  usedCount: number;
  isActive: boolean;
  ordersCount: number;
  revenue: number;
  discountGiven: number;
}

const STATUS_STYLES: Record<CouponStatus, string> = {
  active: "bg-green-100 text-green-800",
  scheduled: "bg-blue-100 text-blue-800",
  expired: "bg-neutral-200 text-neutral-600",
  exhausted: "bg-amber-100 text-amber-800",
  inactive: "bg-red-100 text-red-700",
};

const emptyForm = {
  code: "",
  type: "percent" as "percent" | "fixed",
  value: "",
  minSubtotal: "",
  maxDiscount: "",
  startsAt: "",
  endsAt: "",
  usageLimit: "",
  perCustomerLimit: "",
  isActive: true,
};

function toDateInput(value: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

const inputClass =
  "w-full border-2 border-neutral-300 bg-white px-3 py-2 font-semibold outline-none focus:border-[#23404D]";

export default function CouponsManager() {
  const [coupons, setCoupons] = useState<CouponRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const { data } = await axios.get("/api/admin/coupons");
      setCoupons(Array.isArray(data) ? data : []);
    } catch {
      toast.error("حدث خطأ أثناء تحميل الكوبونات.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const resetForm = () => {
    setForm(emptyForm);
    setEditingId(null);
    setFieldErrors({});
  };

  const startEdit = (coupon: CouponRow) => {
    setEditingId(coupon.id);
    setFieldErrors({});
    setForm({
      code: coupon.code,
      type: coupon.type,
      value: String(coupon.value),
      minSubtotal: coupon.minSubtotal ? String(coupon.minSubtotal) : "",
      maxDiscount: coupon.maxDiscount != null ? String(coupon.maxDiscount) : "",
      startsAt: toDateInput(coupon.startsAt),
      endsAt: toDateInput(coupon.endsAt),
      usageLimit: coupon.usageLimit != null ? String(coupon.usageLimit) : "",
      perCustomerLimit:
        coupon.perCustomerLimit != null ? String(coupon.perCustomerLimit) : "",
      isActive: coupon.isActive,
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setFieldErrors({});
    const payload = {
      code: form.code.trim().toUpperCase(),
      type: form.type,
      value: form.value === "" ? null : Number(form.value),
      minSubtotal: form.minSubtotal === "" ? 0 : Number(form.minSubtotal),
      maxDiscount:
        form.type === "percent" && form.maxDiscount !== ""
          ? Number(form.maxDiscount)
          : null,
      startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : null,
      endsAt: form.endsAt ? new Date(form.endsAt).toISOString() : null,
      usageLimit: form.usageLimit === "" ? null : Number(form.usageLimit),
      perCustomerLimit:
        form.perCustomerLimit === "" ? null : Number(form.perCustomerLimit),
      isActive: form.isActive,
    };
    try {
      if (editingId) {
        await axios.patch(`/api/admin/coupons/${editingId}`, payload);
        toast.success("تم تعديل الكوبون.");
      } else {
        await axios.post("/api/admin/coupons", payload);
        toast.success("تم إنشاء الكوبون 🎉");
      }
      resetForm();
      await load();
    } catch (error: any) {
      const serverErrors = error?.response?.data?.fieldErrors;
      if (serverErrors && typeof serverErrors === "object") {
        setFieldErrors(serverErrors);
      }
      toast.error(error?.response?.data?.error ?? "حدث خطأ. حاول مرة أخرى.");
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (coupon: CouponRow) => {
    try {
      await axios.patch(`/api/admin/coupons/${coupon.id}`, {
        isActive: !coupon.isActive,
      });
      toast.success(coupon.isActive ? "تم إيقاف الكوبون." : "تم تفعيل الكوبون.");
      await load();
    } catch (error: any) {
      toast.error(error?.response?.data?.error ?? "حدث خطأ. حاول مرة أخرى.");
    }
  };

  const remove = async (coupon: CouponRow) => {
    if (!window.confirm(`حذف الكوبون ${coupon.code} نهائيًا؟`)) return;
    try {
      await axios.delete(`/api/admin/coupons/${coupon.id}`);
      toast.success("تم حذف الكوبون.");
      if (editingId === coupon.id) resetForm();
      await load();
    } catch (error: any) {
      toast.error(error?.response?.data?.error ?? "حدث خطأ. حاول مرة أخرى.");
    }
  };

  const editingCoupon = editingId
    ? coupons.find((c) => c.id === editingId)
    : undefined;
  const codeLocked = (editingCoupon?.usedCount ?? 0) > 0;

  const field = (
    label: string,
    key: keyof typeof emptyForm,
    input: React.ReactNode,
    hint?: string
  ) => (
    <div className="flex flex-col gap-1.5">
      <label className="font-bold text-sm">{label}</label>
      {input}
      {hint ? <p className="text-xs text-neutral-500">{hint}</p> : null}
      {fieldErrors[key] ? (
        <p role="alert" className="text-sm font-bold text-red-600">
          {fieldErrors[key]}
        </p>
      ) : null}
    </div>
  );

  return (
    <div>
      <h1 className="text-2xl font-black">كوبونات الخصم</h1>
      <p className="mt-1 font-semibold text-neutral-600">
        أنشئ أكواد خصم للعروض والحملات. العميل يدخل الكود عند إتمام الطلب،
        والخصم يتحسب ويتأكد على السيرفر — وحد الاستخدام مستحيل يتجاوز حتى
        لو طلبين اتعملوا في نفس اللحظة.
      </p>

      <form
        onSubmit={onSubmit}
        noValidate
        className="mt-6 border-2 border-[#23404D] bg-white p-5 shadow-hard"
      >
        <h2 className="text-lg font-black">
          {editingId ? "تعديل كوبون" : "كوبون جديد"}
        </h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {field(
            "الكود",
            "code",
            <input
              dir="ltr"
              placeholder="WELCOME10"
              className={`${inputClass} text-left uppercase disabled:cursor-not-allowed disabled:bg-neutral-100 disabled:text-neutral-500`}
              value={form.code}
              disabled={codeLocked}
              onChange={(e) =>
                setForm({ ...form, code: e.target.value.toUpperCase() })
              }
            />,
            codeLocked
              ? "الكود ما يتغيرش بعد أول استخدام — اعمل كوبون جديد لو عايز كود مختلف."
              : "حروف وأرقام إنجليزية، العميل يقدر يكتبه بأي حالة حروف."
          )}
          {field(
            "نوع الخصم",
            "type",
            <select
              className={inputClass}
              value={form.type}
              onChange={(e) =>
                setForm({ ...form, type: e.target.value as "percent" | "fixed" })
              }
            >
              <option value="percent">نسبة مئوية %</option>
              <option value="fixed">مبلغ ثابت (جنيه)</option>
            </select>
          )}
          {field(
            form.type === "percent" ? "النسبة %" : "المبلغ (جنيه)",
            "value",
            <input
              type="number"
              min="0"
              step="any"
              dir="ltr"
              className={`${inputClass} text-left`}
              value={form.value}
              onChange={(e) => setForm({ ...form, value: e.target.value })}
            />
          )}
          {form.type === "percent"
            ? field(
                "الحد الأقصى للخصم (جنيه)",
                "maxDiscount",
                <input
                  type="number"
                  min="0"
                  step="any"
                  dir="ltr"
                  placeholder="بدون حد"
                  className={`${inputClass} text-left`}
                  value={form.maxDiscount}
                  onChange={(e) =>
                    setForm({ ...form, maxDiscount: e.target.value })
                  }
                />,
                "مثال: 10% بحد أقصى 200 جنيه. سيبه فاضي لخصم بلا سقف."
              )
            : null}
          {field(
            "الحد الأدنى لقيمة الطلب (جنيه)",
            "minSubtotal",
            <input
              type="number"
              min="0"
              step="any"
              dir="ltr"
              placeholder="0"
              className={`${inputClass} text-left`}
              value={form.minSubtotal}
              onChange={(e) => setForm({ ...form, minSubtotal: e.target.value })}
            />,
            "المجموع الفرعي قبل الخصم. صفر = يشتغل على أي طلب."
          )}
          {field(
            "حد الاستخدام الكلي",
            "usageLimit",
            <input
              type="number"
              min="1"
              step="1"
              dir="ltr"
              placeholder="غير محدود"
              className={`${inputClass} text-left`}
              value={form.usageLimit}
              onChange={(e) => setForm({ ...form, usageLimit: e.target.value })}
            />,
            "عدد مرات استخدام الكوبون لكل العملاء."
          )}
          {field(
            "حد الاستخدام للعميل الواحد",
            "perCustomerLimit",
            <input
              type="number"
              min="1"
              step="1"
              dir="ltr"
              placeholder="غير محدود"
              className={`${inputClass} text-left`}
              value={form.perCustomerLimit}
              onChange={(e) =>
                setForm({ ...form, perCustomerLimit: e.target.value })
              }
            />,
            "بيتحسب برقم الموبايل للزائر، وبالحساب للمسجل."
          )}
          {field(
            "يبدأ في",
            "startsAt",
            <input
              type="datetime-local"
              dir="ltr"
              className={`${inputClass} text-left`}
              value={form.startsAt}
              onChange={(e) => setForm({ ...form, startsAt: e.target.value })}
            />,
            "سيبه فاضي ليبدأ فورًا."
          )}
          {field(
            "ينتهي في",
            "endsAt",
            <input
              type="datetime-local"
              dir="ltr"
              className={`${inputClass} text-left`}
              value={form.endsAt}
              onChange={(e) => setForm({ ...form, endsAt: e.target.value })}
            />,
            "سيبه فاضي ليعمل بلا تاريخ انتهاء."
          )}
          <label className="flex items-center gap-2 font-bold">
            <input
              type="checkbox"
              className="h-5 w-5 accent-[#35B26F]"
              checked={form.isActive}
              onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
            />
            الكوبون مفعّل
          </label>
        </div>
        <div className="mt-5 flex gap-3">
          <button
            type="submit"
            disabled={saving}
            className="border-2 border-[#23404D] bg-[#23404D] px-6 py-2.5 font-black text-white shadow-hard hover:bg-brand disabled:opacity-50"
          >
            {saving ? "جاري الحفظ…" : editingId ? "حفظ التعديل" : "إنشاء الكوبون"}
          </button>
          {editingId ? (
            <button
              type="button"
              onClick={resetForm}
              className="border-2 border-neutral-300 px-6 py-2.5 font-black"
            >
              إلغاء التعديل
            </button>
          ) : null}
        </div>
      </form>

      <div className="mt-8 overflow-x-auto border-2 border-[#23404D] bg-white shadow-hard">
        <table className="w-full min-w-[820px] text-sm">
          <thead>
            <tr className="border-b-2 border-[#23404D] bg-neutral-100 text-start">
              <th className="p-3 text-start">الكود</th>
              <th className="p-3 text-start">الخصم</th>
              <th className="p-3 text-start">الحالة</th>
              <th className="p-3 text-start">الاستخدام</th>
              <th className="p-3 text-start">طلبات</th>
              <th className="p-3 text-start">إيراد منسوب</th>
              <th className="p-3 text-start">خصومات ممنوحة</th>
              <th className="p-3 text-start">إجراءات</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={8} className="p-6 text-center font-bold">
                  جاري التحميل…
                </td>
              </tr>
            ) : coupons.length === 0 ? (
              <tr>
                <td colSpan={8} className="p-6 text-center font-bold">
                  لسه مفيش كوبونات. أنشئ أول كوبون من النموذج اللي فوق.
                </td>
              </tr>
            ) : (
              coupons.map((coupon) => {
                const status = couponStatus(coupon);
                return (
                  <tr key={coupon.id} className="border-b border-neutral-200">
                    <td className="p-3 font-black" dir="ltr">
                      {coupon.code}
                    </td>
                    <td className="p-3 font-semibold">
                      {coupon.type === "percent"
                        ? `${coupon.value}%${
                            coupon.maxDiscount != null
                              ? ` (بحد أقصى ${formatPrice(coupon.maxDiscount)})`
                              : ""
                          }`
                        : formatPrice(coupon.value)}
                      {coupon.minSubtotal > 0
                        ? ` — لطلبات ${formatPrice(coupon.minSubtotal)}+`
                        : ""}
                    </td>
                    <td className="p-3">
                      <span
                        className={`px-2 py-1 text-xs font-black ${STATUS_STYLES[status]}`}
                      >
                        {COUPON_STATUS_LABELS[status]}
                      </span>
                    </td>
                    <td className="p-3 font-semibold">
                      {coupon.usedCount}
                      {coupon.usageLimit != null
                        ? ` / ${coupon.usageLimit}`
                        : " / غير محدود"}
                    </td>
                    <td className="p-3 font-semibold">{coupon.ordersCount}</td>
                    <td className="p-3 font-semibold">
                      {formatPrice(coupon.revenue)}
                    </td>
                    <td className="p-3 font-semibold">
                      {formatPrice(coupon.discountGiven)}
                    </td>
                    <td className="p-3">
                      <div className="flex flex-wrap gap-2 font-black">
                        <button
                          type="button"
                          onClick={() => startEdit(coupon)}
                          className="text-blue-700 underline"
                        >
                          تعديل
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleActive(coupon)}
                          className="text-amber-700 underline"
                        >
                          {coupon.isActive ? "إيقاف" : "تفعيل"}
                        </button>
                        <button
                          type="button"
                          onClick={() => remove(coupon)}
                          className="text-red-600 underline"
                        >
                          حذف
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
