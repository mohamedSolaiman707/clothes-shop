"use client";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Paper from "@mui/material/Paper";
import axios from "axios";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Spinner from "@/components/Spinner";
import formatDate, { sortByDate } from "@/app/utils/formateDate";
import ReactPaginate from "react-paginate";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import TitleHeader from "@/app/(admin)/_components/title-header";
import { formatPrice } from "@/lib/format";
import {
  ORDER_STATUSES,
  ORDER_STATUS_LABELS,
  effectiveOrderStatus,
  type OrderStatus,
} from "@/lib/order-status";

// Phase 4: a real orders-management screen — status filter chips, an
// expandable detail panel (customer, items, totals as stored), a status
// change control backed by PATCH /api/orders/[id], and a print-friendly
// shipping slip.
//
// Data reality (existing Order model): an order stores phone + address +
// one OrderItem row per purchased product (productName + product link).
// It does NOT store quantities, per-item variant color/size, a customer
// name, a governorate, or order totals — the totals shown here are the
// sum of the linked products' current prices, and the gaps are noted in
// PHASE4_REPORT.md (checkout data completion belongs to the payments
// phase).

type OrderItem = {
  id: string;
  orderId: string;
  productName: string;
  product?: {
    id: string;
    title: string;
    price: number;
  } | null;
};

type Order = {
  id: string;
  isPaid: boolean;
  phone: string;
  address: string;
  status: string | null;
  createdAt: string;
  orderItems: OrderItem[];
};

const STATUS_BADGE_CLASSES: Record<OrderStatus, string> = {
  pending_confirmation: "bg-amber-100 text-amber-800 border-amber-300",
  pending_payment: "bg-gray-100 text-gray-700 border-gray-300",
  paid: "bg-green-100 text-green-800 border-green-300",
  preparing: "bg-blue-100 text-blue-800 border-blue-300",
  shipped: "bg-violet-100 text-violet-800 border-violet-300",
  delivered: "bg-emerald-100 text-emerald-800 border-emerald-300",
  cancelled: "bg-red-100 text-red-800 border-red-300",
  returned: "bg-orange-100 text-orange-800 border-orange-300",
};

const orderTotal = (order: Order) =>
  order.orderItems.reduce((sum, item) => sum + (item.product?.price ?? 0), 0);

const TableOrders = () => {
  const [currentPage, setCurrentPage] = useState(0);
  const [statusFilter, setStatusFilter] = useState<"all" | OrderStatus>(
    "all"
  );
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [statusDraft, setStatusDraft] = useState<OrderStatus>(
    "pending_payment"
  );
  const [savingStatus, setSavingStatus] = useState(false);
  const productsPerPage = 5;
  const queryClient = useQueryClient();

  const { error, data, isLoading } = useQuery({
    queryKey: ["orders"],
    queryFn: async () => {
      const { data } = await axios.get("/api/orders");
      const sortedData = sortByDate(data);
      return sortedData as Order[];
    },
  });

  useEffect(() => {
    setCurrentPage(0);
  }, [statusFilter]);

  const filtered =
    data?.filter(
      (order) =>
        statusFilter === "all" ||
        effectiveOrderStatus(order.status) === statusFilter
    ) ?? [];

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
      setStatusDraft(effectiveOrderStatus(order.status));
    }
  };

  const saveStatus = async (order: Order) => {
    setSavingStatus(true);
    try {
      await axios.patch(`/api/orders/${order.id}`, { status: statusDraft });
      await queryClient.invalidateQueries({ queryKey: ["orders"] });
      toast.success("تم تحديث حالة الطلب");
    } catch (err) {
      toast.error("حدث خطأ أثناء تحديث الحالة");
    } finally {
      setSavingStatus(false);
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
        description="إدارة طلبات متجرك: فلترة بالحالة، تغيير الحالة، وطباعة بوليصة الشحن"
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
        {ORDER_STATUSES.map((status) => {
          const count =
            data?.filter(
              (order) => effectiveOrderStatus(order.status) === status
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
              {ORDER_STATUS_LABELS[status]} ({count})
            </button>
          );
        })}
      </div>

      <TableContainer component={Paper}>
        <Table sx={{ minWidth: 650 }} aria-label="orders table">
          <TableHead>
            <TableRow>
              <TableCell>
                <p className="text-gray-700">التاريخ</p>
              </TableCell>
              <TableCell>
                <p className="text-gray-700">العميل (الهاتف)</p>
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
              const status = effectiveOrderStatus(order.status);
              const expanded = expandedId === order.id;
              return [
                <TableRow
                  key={order.id}
                  sx={{ "&:last-child td, &:last-child th": { border: 0 } }}
                >
                  <TableCell>{formatDate(order.createdAt)}</TableCell>
                  <TableCell align="left">
                    <span dir="ltr">{order.phone || "—"}</span>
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
                      className={`inline-block px-2.5 py-1 rounded-full border text-xs font-semibold ${STATUS_BADGE_CLASSES[status]}`}
                    >
                      {ORDER_STATUS_LABELS[status]}
                    </span>
                  </TableCell>
                  <TableCell align="center">
                    {order.isPaid ? "مدفوع" : "غير مدفوع"}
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
                              <span dir="ltr">{order.id}</span>
                            </p>
                            <p className="text-sm text-gray-700">
                              الهاتف: <span dir="ltr">{order.phone || "—"}</span>
                            </p>
                            <p className="text-sm text-gray-700">
                              العنوان: {order.address || "—"}
                            </p>
                            <p className="text-sm text-gray-700">
                              التاريخ: {formatDate(order.createdAt)}
                            </p>

                            <h3 className="font-bold mt-5 mb-2">تغيير الحالة</h3>
                            <div className="flex items-center gap-2">
                              <select
                                value={statusDraft}
                                onChange={(e) =>
                                  setStatusDraft(
                                    e.target.value as OrderStatus
                                  )
                                }
                                className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm"
                              >
                                {ORDER_STATUSES.map((s) => (
                                  <option key={s} value={s}>
                                    {ORDER_STATUS_LABELS[s]}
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
                                    </td>
                                    <td className="py-1.5 text-end">
                                      {item.product
                                        ? formatPrice(item.product.price)
                                        : "—"}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                              <tfoot>
                                <tr className="font-bold">
                                  <td className="py-2">الإجمالي</td>
                                  <td className="py-2 text-end">
                                    {formatPrice(orderTotal(order))}
                                  </td>
                                </tr>
                              </tfoot>
                            </table>
                            <p className="text-xs text-gray-500 mt-2">
                              ملحوظة: الطلبات الحالية لا تُخزّن الشحن أو
                              كميات/ألوان/مقاسات البنود — ستكتمل هذه البيانات
                              مع مرحلة الدفع.
                            </p>
                          </div>
                        </div>

                        {/* Shipping slip — printed only */}
                        <div className="order-print-area" dir="rtl">
                          <h1 className="text-2xl font-bold mb-1">
                            بوليصة شحن
                          </h1>
                          <p className="text-sm mb-4">
                            رقم الطلب: {order.id} — التاريخ:{" "}
                            {formatDate(order.createdAt)} — الحالة:{" "}
                            {ORDER_STATUS_LABELS[status]}
                          </p>
                          <h2 className="font-bold mb-1">بيانات العميل</h2>
                          <p className="text-sm">الهاتف: {order.phone || "—"}</p>
                          <p className="text-sm mb-4">
                            العنوان: {order.address || "—"}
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
                                  <td className="py-1">{item.productName}</td>
                                  <td className="py-1 text-end">
                                    {item.product
                                      ? formatPrice(item.product.price)
                                      : "—"}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                            <tfoot>
                              <tr className="font-bold">
                                <td className="py-2">
                                  الإجمالي {order.isPaid ? "(مدفوع)" : "(يُحصّل عند الاستلام)"}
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
                    لا توجد طلبات بهذه الحالة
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
