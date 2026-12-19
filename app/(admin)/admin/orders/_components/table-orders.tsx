"use client";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Paper from "@mui/material/Paper";
import axios from "axios";
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import Spinner from "@/components/Spinner";
import formatDate, { sortByDate } from "@/app/utils/formateDate";
import ReactPaginate from "react-paginate";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import TitleHeader from "@/app/(admin)/_components/title-header";
import { formatPrice } from "@/lib/format";
import {
  FULFILLMENT_STATUSES,
  FULFILLMENT_STATUS_BADGE_CLASSES,
  FULFILLMENT_STATUS_LABELS,
  fulfillmentStatus,
  isFulfillmentStatus,
  isOrderPaid,
  type FulfillmentStatus,
} from "@/lib/order-status";
import { PAYMENT_METHOD_LABELS } from "@/lib/checkout";
import { RISK_FLAG_LABELS } from "@/lib/resilience";
import {
  EXCHANGE_STATUS_BADGE_CLASSES,
  EXCHANGE_STATUS_LABELS,
  isExchangeStatus,
  type ExchangeStatus,
} from "@/lib/exchange";
import {
  INVALID_DATE_RANGE_MESSAGE,
  isInvertedDateRange,
  isValidDateKey,
} from "@/lib/orders-date-filter";

// Phase 4: a real orders-management screen — status filter chips, an
// expandable detail panel (customer, items, totals as stored), a status
// change control backed by PATCH /api/orders/[id], and a print-friendly
// shipping slip.
//
// Checkout COD phase: orders now capture the full checkout data —
// customer name/phone, governorate, address, notes, subtotal/shipping/
// total, payment method, public order number, and per-line quantity /
// color / size / unit-price snapshot. Legacy orders (before this phase)
// fall back to phone/address and current product prices where needed.

type OrderItem = {
  id: string;
  orderId: string;
  productName: string;
  quantity?: number;
  color?: string | null;
  size?: string | null;
  unitPrice?: number;
  product?: {
    id: string;
    title: string;
    price: number;
  } | null;
};

type ExchangeRequest = {
  id: string;
  orderItemId: string;
  productName: string;
  color?: string | null;
  fromSize?: string | null;
  toSize: string;
  note?: string | null;
  status: string;
  createdAt: string;
};

type Order = {
  id: string;
  isPaid: boolean;
  phone: string;
  address: string;
  status: string | null;
  createdAt: string;
  orderItems: OrderItem[];
  customerName?: string;
  customerPhone?: string;
  governorate?: string;
  notes?: string | null;
  subtotal?: number;
  couponCode?: string | null;
  discountAmount?: number;
  giftWrap?: boolean;
  giftWrapFee?: number;
  giftMessage?: string | null;
  shippingCost?: number;
  total?: number;
  paymentMethod?: string;
  statusChangedAt?: string | null;
  orderNumber?: string;
  userId?: string | null;
  exchangeRequests?: ExchangeRequest[];
  riskScore?: number; riskFlags?: string[]; needsWhatsAppConfirmation?: boolean;
};

const itemUnitPrice = (item: OrderItem) =>
  item.unitPrice && item.unitPrice > 0
    ? item.unitPrice
    : item.product?.price ?? 0;

const itemLineTotal = (item: OrderItem) =>
  itemUnitPrice(item) * (item.quantity ?? 1);

const orderTotal = (order: Order) =>
  order.total && order.total > 0
    ? order.total
    : order.orderItems.reduce((sum, item) => sum + itemLineTotal(item), 0);

const customerPhoneOf = (order: Order) =>
  order.customerPhone || order.phone || "";

const whatsAppHref = (phone: string) => {
  const digits = phone.replace(/\D/g, "");
  const international = digits.startsWith("0") ? `20${digits.slice(1)}` : digits;
  return `https://wa.me/${international}`;
};

// Payment is its own axis (isPaid + method), never a fulfillment
// status. Legacy rows stored as status="paid" still read as paid.
const paymentLabel = (order: Order) =>
  `${PAYMENT_METHOD_LABELS[order.paymentMethod ?? "cod"] ?? order.paymentMethod} — ${
    isOrderPaid(order) ? "مدفوع" : "غير مدفوع"
  }`;

const TableOrders = () => {
  // Orders date-filter phase: status + date range live in the URL
  // (?status=&from=&to=) so the view is shareable and back-button
  // safe. Dates filter the on-screen list AND the chip counts (the
  // server returns only in-range orders) and the CSV export — one
  // range, same Cairo-day semantics everywhere.
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const initialStatus = searchParams.get("status");
  const initialFrom = searchParams.get("from") ?? "";
  const initialTo = searchParams.get("to") ?? "";

  const [currentPage, setCurrentPage] = useState(0);
  const [statusFilter, setStatusFilter] = useState<
    "all" | "exchange" | FulfillmentStatus
  >(
    initialStatus === "exchange"
      ? "exchange"
      : initialStatus && isFulfillmentStatus(initialStatus)
        ? initialStatus
        : "all"
  );
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [statusDraft, setStatusDraft] =
    useState<FulfillmentStatus>("pending_confirmation");
  const [savingPayment, setSavingPayment] = useState(false);
  const [savingStatus, setSavingStatus] = useState(false);
  const [dateFrom, setDateFrom] = useState(
    isValidDateKey(initialFrom) ? initialFrom : ""
  );
  const [dateTo, setDateTo] = useState(
    isValidDateKey(initialTo) ? initialTo : ""
  );
  const productsPerPage = 5;
  const queryClient = useQueryClient();

  const invertedRange = isInvertedDateRange(dateFrom, dateTo);
  const datesSet = Boolean(dateFrom || dateTo);

  const { error, data, isLoading } = useQuery({
    queryKey: ["orders", dateFrom, dateTo],
    // Inverted range: keep showing the last valid list under the
    // warning instead of a confusing silent empty table.
    enabled: !invertedRange,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const params = new URLSearchParams();
      if (dateFrom) params.set("from", dateFrom);
      if (dateTo) params.set("to", dateTo);
      const query = params.toString();
      const { data } = await axios.get(
        `/api/orders${query ? `?${query}` : ""}`
      );
      const sortedData = sortByDate(data);
      return sortedData as Order[];
    },
  });

  useEffect(() => {
    setCurrentPage(0);
  }, [statusFilter, dateFrom, dateTo]);

  // Mirror filters into the URL (replace — no history spam).
  useEffect(() => {
    const params = new URLSearchParams();
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (dateFrom) params.set("from", dateFrom);
    if (dateTo) params.set("to", dateTo);
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, {
      scroll: false,
    });
  }, [statusFilter, dateFrom, dateTo, pathname, router]);

  const pendingExchangeCount =
    data?.reduce(
      (sum, order) =>
        sum +
        (order.exchangeRequests ?? []).filter((r) => r.status === "pending")
          .length,
      0
    ) ?? 0;

  const filtered =
    data?.filter((order) => {
      if (statusFilter === "all") return true;
      if (statusFilter === "exchange")
        return (order.exchangeRequests ?? []).some(
          (r) => r.status === "pending"
        );
      return fulfillmentStatus(order.status) === statusFilter;
    }) ?? [];

  const offset = currentPage * productsPerPage;
  const currentOrders = filtered.slice(offset, offset + productsPerPage);

  const handlePageClick = (selectedPage: { selected: number }) => {
    setCurrentPage(selectedPage.selected);
  };

  const toggleDetails = (order: Order) => {
    if (expandedId === order.id) {
      setExpandedId(null);
    } else {
      setExpandedId(order.id);
      setStatusDraft(fulfillmentStatus(order.status));
    }
  };

  const saveStatus = async (order: Order) => {
    setSavingStatus(true);
    try {
      await axios.patch(`/api/orders/${order.id}`, { status: statusDraft });
      await queryClient.invalidateQueries({ queryKey: ["orders"] });
      toast.success("تم تحديث حالة الطلب");
    } catch (err) {
      toast.error(
        (err as any)?.response?.data?.error ?? "حدث خطأ أثناء تحديث الحالة"
      );
    } finally {
      setSavingStatus(false);
    }
  };

  // COD collection toggle — independent of fulfillment status.
  const togglePayment = async (order: Order) => {
    setSavingPayment(true);
    try {
      await axios.patch(`/api/orders/${order.id}`, {
        isPaid: !isOrderPaid(order),
      });
      await queryClient.invalidateQueries({ queryKey: ["orders"] });
      toast.success(
        isOrderPaid(order)
          ? "اتلغى تسجيل تحصيل المبلغ"
          : "اتسجل تحصيل المبلغ"
      );
    } catch (err) {
      toast.error(
        (err as any)?.response?.data?.error ?? "حدث خطأ أثناء تحديث الدفع"
      );
    } finally {
      setSavingPayment(false);
    }
  };

  // Fit Engine: admin decision on a «بدّل المقاس» request. Records the
  // decision only — stock is never mutated by this flow; the physical
  // swap and any manual stock adjustment stay with the admin.
  const [savingExchangeId, setSavingExchangeId] = useState<string | null>(
    null
  );
  const decideExchange = async (
    request: ExchangeRequest,
    status: ExchangeStatus
  ) => {
    setSavingExchangeId(request.id);
    try {
      await axios.patch(`/api/admin/exchange-requests/${request.id}`, {
        status,
      });
      await queryClient.invalidateQueries({ queryKey: ["orders"] });
      toast.success("اتسجل قرار طلب التبديل");
    } catch (err) {
      toast.error(
        (err as any)?.response?.data?.error ??
          "حدث خطأ أثناء تسجيل قرار التبديل"
      );
    } finally {
      setSavingExchangeId(null);
    }
  };

  if (isLoading) {
    return <Spinner />;
  }

  if (error) {
    return <p>حدث خطأ ما!</p>;
  }

  return (
    <>
      {/* Print rules for the shipping slip: only the slip of the expanded
          order is visible on paper. */}
      <style>{`
        .order-print-area { display: none; }
        @media print {
          body * { visibility: hidden; }
          .order-print-area {
            display: block;
            visibility: visible;
            position: absolute;
            top: 0;
            inset-inline: 0;
            padding: 24px;
            color: #000;
            background: #fff;
          }
          .order-print-area * { visibility: visible; }
        }
      `}</style>

      <TitleHeader
        title="الطلبات"
        count={filtered.length}
        description="إدارة طلبات متجرك: فلترة بالحالة والتاريخ، تغيير الحالة، وطباعة بوليصة الشحن"
      />

      {/* Status filter chips */}
      <div className="flex flex-wrap gap-2 mb-4">
        <button
          onClick={() => setStatusFilter("all")}
          className={`px-3 py-1.5 rounded-full border text-sm font-medium transition ${
            statusFilter === "all"
              ? "bg-neutral-800 text-white border-neutral-800"
              : "bg-white text-gray-700 border-gray-300 hover:border-neutral-500"
          }`}
        >
          الكل ({data?.length ?? 0})
        </button>
        {FULFILLMENT_STATUSES.map((status) => {
          const count =
            data?.filter(
              (order) => fulfillmentStatus(order.status) === status
            ).length ?? 0;
          return (
            <button
              key={status}
              onClick={() => setStatusFilter(status)}
              className={`px-3 py-1.5 rounded-full border text-sm font-medium transition ${
                statusFilter === status
                  ? "bg-neutral-800 text-white border-neutral-800"
                  : "bg-white text-gray-700 border-gray-300 hover:border-neutral-500"
              }`}
            >
              {FULFILLMENT_STATUS_LABELS[status]} ({count})
            </button>
          );
        })}
        {/* Fit Engine: orders with a pending «بدّل المقاس» request. */}
        <button
          onClick={() => setStatusFilter("exchange")}
          className={`px-3 py-1.5 rounded-full border text-sm font-medium transition ${
            statusFilter === "exchange"
              ? "bg-amber-500 text-white border-amber-500"
              : "bg-amber-50 text-amber-900 border-amber-300 hover:border-amber-500"
          }`}
        >
          طلبات تبديل مقاس ({pendingExchangeCount})
        </button>
      </div>

      {/* Date range filters the list + chip counts above and the CSV
          export (inclusive Cairo days; empty = all orders). */}
      <div className="flex flex-wrap items-end gap-2 mb-4 text-sm">
        <label className="flex flex-col gap-1">
          <span className="text-gray-600">من تاريخ</span>
          <input
            type="date"
            value={dateFrom}
            max={dateTo || undefined}
            onChange={(e) => setDateFrom(e.target.value)}
            className="border rounded px-2 py-1.5 bg-white"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-gray-600">إلى تاريخ</span>
          <input
            type="date"
            value={dateTo}
            min={dateFrom || undefined}
            onChange={(e) => setDateTo(e.target.value)}
            className="border rounded px-2 py-1.5 bg-white"
          />
        </label>
        {datesSet && (
          <button
            onClick={() => {
              setDateFrom("");
              setDateTo("");
            }}
            className="px-4 py-2 rounded border border-neutral-800 font-medium hover:bg-neutral-100"
          >
            مسح التواريخ
          </button>
        )}
        {invertedRange ? (
          <span
            aria-disabled="true"
            className="px-4 py-2 rounded bg-neutral-300 text-neutral-500 font-medium cursor-not-allowed"
          >
            تصدير CSV لشركة الشحن
          </span>
        ) : (
          <a
            href={`/api/admin/orders/export?status=${statusFilter}${dateFrom ? `&from=${dateFrom}` : ""}${dateTo ? `&to=${dateTo}` : ""}`}
            className="px-4 py-2 rounded bg-neutral-800 text-white font-medium hover:bg-neutral-700"
          >
            تصدير CSV لشركة الشحن
          </a>
        )}
      </div>
      {invertedRange && (
        <p
          role="alert"
          className="mb-4 rounded border border-red-300 bg-red-50 px-3 py-2 text-sm font-medium text-red-700"
        >
          ⚠ {INVALID_DATE_RANGE_MESSAGE} — القائمة المعروضة دلوقتي بآخر
          فترة صحيحة، والتصدير متوقف لحد ما تعدّل التواريخ.
        </p>
      )}

      <TableContainer component={Paper}>
        <Table sx={{ minWidth: 650 }} aria-label="orders table">
          <TableHead>
            <TableRow>
              <TableCell>
                <p className="text-gray-700">التاريخ</p>
              </TableCell>
              <TableCell>
                <p className="text-gray-700">الطلب / العميل</p>
              </TableCell>
              <TableCell>
                <p className="text-gray-700">المنتجات</p>
              </TableCell>
              <TableCell align="center">
                <p className="text-gray-700">الإجمالي</p>
              </TableCell>
              <TableCell align="center">
                <p className="text-gray-700">الحالة</p>
              </TableCell>
              <TableCell align="center">
                <p className="text-gray-700">الدفع</p>
              </TableCell>
              <TableCell align="center">
                <p className="text-gray-700">إجراءات</p>
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {currentOrders.map((order) => {
              const status = fulfillmentStatus(order.status);
              const expanded = expandedId === order.id;
              return [
                <TableRow
                  key={order.id}
                  sx={{ "&:last-child td, &:last-child th": { border: 0 } }}
                >
                  <TableCell>{formatDate(order.createdAt)}</TableCell>
                  <TableCell>
                    <p dir="ltr" className="text-start font-bold">
                      {order.orderNumber || order.id}
                    </p>
                    <p className="text-sm text-gray-700">
                      {order.customerName || "—"}
                      {order.governorate ? ` — ${order.governorate}` : ""}
                    </p>
                    {customerPhoneOf(order) ? (
                      <a
                        dir="ltr"
                        href={`tel:${customerPhoneOf(order)}`}
                        className="text-sm font-semibold text-blue-700 hover:underline"
                      >
                        {customerPhoneOf(order)}
                      </a>
                    ) : null}
                    {order.needsWhatsAppConfirmation ? <span className="mt-1 block w-fit rounded-full border border-red-300 bg-red-100 px-2 py-0.5 text-xs font-bold text-red-900">⚠️ يحتاج تأكيد واتساب قبل الشحن{(order.riskFlags??[]).length?` — ${(order.riskFlags??[]).map(f=>RISK_FLAG_LABELS[f]??f).join("، ")}`:""}</span>:null}
                    {(order.exchangeRequests ?? []).some(
                      (r) => r.status === "pending"
                    ) ? (
                      <span className="mt-1 block w-fit rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-900">
                        🔄 طلب تبديل مقاس بانتظار المراجعة
                      </span>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    {order.orderItems.length > 0
                      ? `${order.orderItems[0].productName}${
                          order.orderItems.length > 1
                            ? ` + ${order.orderItems.length - 1} منتج آخر`
                            : ""
                        }`
                      : "—"}
                  </TableCell>
                  <TableCell align="center">
                    {formatPrice(orderTotal(order))}
                  </TableCell>
                  <TableCell align="center">
                    <span
                      className={`inline-block px-2.5 py-1 rounded-full border text-xs font-semibold ${FULFILLMENT_STATUS_BADGE_CLASSES[status]}`}
                    >
                      {FULFILLMENT_STATUS_LABELS[status]}
                    </span>
                  </TableCell>
                  <TableCell align="center">
                    <span
                      className={`inline-block px-2.5 py-1 rounded-full border text-xs font-semibold ${
                        isOrderPaid(order)
                          ? "bg-green-100 text-green-800 border-green-300"
                          : "bg-gray-100 text-gray-700 border-gray-300"
                      }`}
                    >
                      {paymentLabel(order)}
                    </span>
                  </TableCell>
                  <TableCell align="center">
                    <button
                      onClick={() => toggleDetails(order)}
                      className="px-3 py-1.5 rounded bg-neutral-800 text-white text-sm hover:bg-neutral-700"
                    >
                      {expanded ? "إخفاء" : "التفاصيل"}
                    </button>
                  </TableCell>
                </TableRow>,
                expanded ? (
                  <TableRow key={`${order.id}-details`}>
                    <TableCell colSpan={7} className="bg-gray-50">
                      <div className="py-3 px-2">
                        <div className="grid md:grid-cols-2 gap-6">
                          <div>
                            <h3 className="font-bold mb-2">بيانات العميل</h3>
                            <p className="text-sm text-gray-700">
                              رقم الطلب:{" "}
                              <span dir="ltr" className="font-bold">
                                {order.orderNumber || order.id}
                              </span>
                            </p>
                            <p className="text-sm text-gray-700">
                              الاسم: {order.customerName || "—"}
                            </p>
                            <p className="text-sm text-gray-700">
                              الهاتف:{" "}
                              {customerPhoneOf(order) ? (
                                <>
                                  <a
                                    dir="ltr"
                                    href={`tel:${customerPhoneOf(order)}`}
                                    className="font-semibold text-blue-700 hover:underline"
                                  >
                                    {customerPhoneOf(order)}
                                  </a>{" "}
                                  <a
                                    href={whatsAppHref(customerPhoneOf(order))}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="font-semibold text-green-700 hover:underline"
                                  >
                                    (واتساب)
                                  </a>
                                </>
                              ) : (
                                "—"
                              )}
                            </p>
                            <p className="text-sm text-gray-700">
                              المحافظة: {order.governorate || "—"}
                            </p>
                            <p className="text-sm text-gray-700">
                              العنوان: {order.address || "—"}
                            </p>
                            {order.notes ? (
                              <p className="text-sm text-gray-700">
                                ملاحظات العميل: {order.notes}
                              </p>
                            ) : null}
                            {order.giftWrap ? (
                              <p className="text-sm font-bold text-gray-700">
                                🎁 تغليف هدية
                                {order.giftWrapFee
                                  ? ` (${order.giftWrapFee} ج.م)`
                                  : " (مجاني)"}
                                {order.giftMessage
                                  ? ` — رسالة الكارت: ${order.giftMessage}`
                                  : ""}
                              </p>
                            ) : null}
                            <p className="text-sm text-gray-700">
                              الدفع: {paymentLabel(order)}
                              {order.userId ? " — طلب من حساب مسجل" : " — طلب كزائر"}
                            </p>
                            <p className="text-sm text-gray-700">
                              التاريخ: {formatDate(order.createdAt)}
                            </p>
                            {order.statusChangedAt ? (
                              <p className="text-sm text-gray-700">
                                آخر تحديث للحالة:{" "}
                                {formatDate(order.statusChangedAt)}
                              </p>
                            ) : null}

                            <h3 className="font-bold mt-5 mb-2">تغيير الحالة</h3>
                            <div className="flex items-center gap-2">
                              <select
                                value={statusDraft}
                                onChange={(e) =>
                                  setStatusDraft(
                                    e.target.value as FulfillmentStatus
                                  )
                                }
                                className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm"
                              >
                                {FULFILLMENT_STATUSES.map((s) => (
                                  <option key={s} value={s}>
                                    {FULFILLMENT_STATUS_LABELS[s]}
                                  </option>
                                ))}
                              </select>
                              <button
                                onClick={() => saveStatus(order)}
                                disabled={
                                  savingStatus || statusDraft === status
                                }
                                className="px-4 py-2 rounded bg-green-600 text-white text-sm disabled:opacity-50"
                              >
                                حفظ الحالة
                              </button>
                            </div>

                            <h3 className="font-bold mt-5 mb-2">الدفع</h3>
                            <div className="flex items-center gap-2">
                              <span
                                className={`inline-block px-2.5 py-1 rounded-full border text-xs font-semibold ${
                                  isOrderPaid(order)
                                    ? "bg-green-100 text-green-800 border-green-300"
                                    : "bg-gray-100 text-gray-700 border-gray-300"
                                }`}
                              >
                                {paymentLabel(order)}
                              </span>
                              <button
                                onClick={() => togglePayment(order)}
                                disabled={savingPayment}
                                className="px-4 py-2 rounded border border-neutral-800 text-sm font-medium hover:bg-neutral-100 disabled:opacity-50"
                              >
                                {isOrderPaid(order)
                                  ? "إلغاء تسجيل التحصيل"
                                  : "تسجيل تحصيل المبلغ"}
                              </button>
                            </div>

                            <button
                              onClick={() => window.print()}
                              className="mt-5 px-4 py-2 rounded border border-neutral-800 text-sm font-medium hover:bg-neutral-100"
                            >
                              🖨 طباعة بوليصة الشحن
                            </button>
                          </div>

                          <div>
                            <h3 className="font-bold mb-2">بنود الطلب</h3>
                            <table className="w-full text-sm">
                              <thead>
                                <tr className="border-b text-gray-600">
                                  <th className="py-1 text-start font-medium">
                                    المنتج
                                  </th>
                                  <th className="py-1 text-end font-medium">
                                    السعر
                                  </th>
                                </tr>
                              </thead>
                              <tbody>
                                {order.orderItems.map((item) => (
                                  <tr key={item.id} className="border-b">
                                    <td className="py-1.5">
                                      {item.productName}
                                      <span className="block text-xs text-gray-500">
                                        {[
                                          item.color,
                                          item.size
                                            ? `مقاس ${item.size}`
                                            : null,
                                          `الكمية ${item.quantity ?? 1}`,
                                          `سعر القطعة ${formatPrice(itemUnitPrice(item))}`,
                                        ]
                                          .filter(Boolean)
                                          .join(" / ")}
                                      </span>
                                    </td>
                                    <td className="py-1.5 text-end">
                                      {formatPrice(itemLineTotal(item))}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                              <tfoot>
                                {order.subtotal ? (
                                  <tr>
                                    <td className="py-1">المجموع الفرعي</td>
                                    <td className="py-1 text-end">
                                      {formatPrice(order.subtotal)}
                                    </td>
                                  </tr>
                                ) : null}
                                {Number(order.discountAmount ?? 0) > 0 ? (
                                  <tr className="text-green-700">
                                    <td className="py-1">
                                      خصم الكوبون
                                      {order.couponCode
                                        ? ` (${order.couponCode})`
                                        : ""}
                                    </td>
                                    <td className="py-1 text-end">
                                      -{formatPrice(order.discountAmount)}
                                    </td>
                                  </tr>
                                ) : null}
                                {order.total ? (
                                  <tr>
                                    <td className="py-1">الشحن</td>
                                    <td className="py-1 text-end">
                                      {order.shippingCost
                                        ? formatPrice(order.shippingCost)
                                        : "مجاني"}
                                    </td>
                                  </tr>
                                ) : null}
                                <tr className="font-bold">
                                  <td className="py-2">الإجمالي</td>
                                  <td className="py-2 text-end">
                                    {formatPrice(orderTotal(order))}
                                  </td>
                                </tr>
                              </tfoot>
                            </table>
                            {!order.total ? (
                              <p className="text-xs text-gray-500 mt-2">
                                طلب قديم قبل مرحلة الـcheckout — الإجمالي
                                محسوب من أسعار المنتجات الحالية.
                              </p>
                            ) : null}
                          </div>
                        </div>

                        {/* Fit Engine: «بدّل المقاس» requests + decisions.
                            Decision only — no stock mutation here. */}
                        {(order.exchangeRequests ?? []).length > 0 ? (
                          <div className="mt-6 border-t pt-4">
                            <h3 className="font-bold mb-2">
                              طلبات تبديل المقاس
                            </h3>
                            <ul className="space-y-3">
                              {(order.exchangeRequests ?? []).map(
                                (request) => {
                                  const exchangeStatus: ExchangeStatus =
                                    isExchangeStatus(request.status)
                                      ? request.status
                                      : "pending";
                                  return (
                                    <li
                                      key={request.id}
                                      className="rounded border border-amber-300 bg-amber-50 p-3 text-sm"
                                    >
                                      <p className="font-bold">
                                        {request.productName}
                                        {request.color
                                          ? ` — ${request.color}`
                                          : ""}
                                        {": "}
                                        من مقاس {request.fromSize || "—"} لمقاس{" "}
                                        {request.toSize}
                                        <span
                                          className={`ms-2 inline-block rounded-full border px-2 py-0.5 text-xs font-semibold ${EXCHANGE_STATUS_BADGE_CLASSES[exchangeStatus]}`}
                                        >
                                          {
                                            EXCHANGE_STATUS_LABELS[
                                              exchangeStatus
                                            ]
                                          }
                                        </span>
                                      </p>
                                      {request.note ? (
                                        <p className="mt-1 text-gray-700">
                                          ملاحظة العميل: {request.note}
                                        </p>
                                      ) : null}
                                      <p className="mt-1 text-xs text-gray-500">
                                        اتطلب يوم{" "}
                                        {formatDate(request.createdAt)} —
                                        القرار هنا تسجيل بس، المخزون مش
                                        بيتعدّل تلقائيًا؛ بدّل القطعة وعدّل
                                        المخزون يدويًا لو احتجت.
                                      </p>
                                      <div className="mt-2 flex flex-wrap gap-2">
                                        {(
                                          [
                                            ["approved", "قبول التبديل"],
                                            ["rejected", "رفض"],
                                            ["done", "تم التبديل"],
                                          ] as [ExchangeStatus, string][]
                                        ).map(([status, label]) => (
                                          <button
                                            key={status}
                                            disabled={
                                              savingExchangeId ===
                                                request.id ||
                                              exchangeStatus === status
                                            }
                                            onClick={() =>
                                              decideExchange(request, status)
                                            }
                                            className="px-3 py-1.5 rounded border border-neutral-800 bg-white text-sm font-medium hover:bg-neutral-100 disabled:opacity-50"
                                          >
                                            {label}
                                          </button>
                                        ))}
                                      </div>
                                    </li>
                                  );
                                }
                              )}
                            </ul>
                          </div>
                        ) : null}

                        {/* Shipping slip — printed only */}
                        <div className="order-print-area" dir="rtl">
                          <h1 className="text-2xl font-bold mb-1">
                            بوليصة شحن
                          </h1>
                          <p className="text-sm mb-4">
                            رقم الطلب: {order.orderNumber || order.id} — التاريخ:{" "}
                            {formatDate(order.createdAt)} — الحالة:{" "}
                            {FULFILLMENT_STATUS_LABELS[status]}
                          </p>
                          <h2 className="font-bold mb-1">بيانات العميل</h2>
                          <p className="text-sm">
                            الاسم: {order.customerName || "—"}
                          </p>
                          <p className="text-sm">
                            الهاتف: {customerPhoneOf(order) || "—"}
                          </p>
                          <p className="text-sm">
                            المحافظة: {order.governorate || "—"}
                          </p>
                          <p className="text-sm">
                            العنوان: {order.address || "—"}
                          </p>
                          {order.notes ? (
                            <p className="text-sm">
                              ملاحظات: {order.notes}
                            </p>
                          ) : null}
                          <p className="text-sm mb-4">
                            الدفع: {paymentLabel(order)}
                          </p>
                          <h2 className="font-bold mb-1">محتويات الشحنة</h2>
                          <table className="w-full text-sm border-collapse">
                            <thead>
                              <tr className="border-b border-black">
                                <th className="py-1 text-start">المنتج</th>
                                <th className="py-1 text-end">السعر</th>
                              </tr>
                            </thead>
                            <tbody>
                              {order.orderItems.map((item) => (
                                <tr
                                  key={item.id}
                                  className="border-b border-gray-400"
                                >
                                  <td className="py-1">
                                    {item.productName}
                                    <span className="block text-xs">
                                      {[
                                        item.color,
                                        item.size ? `مقاس ${item.size}` : null,
                                        `الكمية ${item.quantity ?? 1}`,
                                      ]
                                        .filter(Boolean)
                                        .join(" / ")}
                                    </span>
                                  </td>
                                  <td className="py-1 text-end">
                                    {formatPrice(itemLineTotal(item))}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                            <tfoot>
                              {Number(order.discountAmount ?? 0) > 0 ? (
                                <tr>
                                  <td className="py-1">
                                    خصم الكوبون
                                    {order.couponCode
                                      ? ` (${order.couponCode})`
                                      : ""}
                                  </td>
                                  <td className="py-1 text-end">
                                    -{formatPrice(order.discountAmount)}
                                  </td>
                                </tr>
                              ) : null}
                              <tr className="font-bold">
                                <td className="py-2">
                                  الإجمالي {isOrderPaid(order) ? "(مدفوع)" : "(يُحصّل عند الاستلام)"}
                                </td>
                                <td className="py-2 text-end">
                                  {formatPrice(orderTotal(order))}
                                </td>
                              </tr>
                            </tfoot>
                          </table>
                          <p className="text-sm mt-6">
                            توقيع المستلم: ____________________
                          </p>
                        </div>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : null,
              ];
            })}
            {currentOrders.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} align="center">
                  <p className="py-6 text-gray-500">
                    {datesSet
                      ? "لا توجد طلبات في الفترة دي — جرّب توسّع التواريخ أو امسحها"
                      : "لا توجد طلبات بهذه الحالة"}
                  </p>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>
      {filtered.length > 0 && (
        <ReactPaginate
          previousLabel={"السابق"}
          nextLabel={"التالي"}
          pageCount={Math.ceil(filtered.length / productsPerPage)}
          marginPagesDisplayed={2}
          pageRangeDisplayed={5}
          onPageChange={handlePageClick}
          forcePage={currentPage}
          containerClassName={"pagination flex space-x-2 space-x-reverse justify-end mt-4"}
          previousLinkClassName={"bg-neutral-800 px-4 py-2 rounded text-white"}
          nextLinkClassName={"bg-neutral-800 px-4 py-2 rounded text-white"}
          disabledClassName={"opacity-50 cursor-not-allowed"}
          activeClassName={"bg-blue-700"}
          pageClassName="hidden"
        />
      )}
    </>
  );
};

export default TableOrders;
