"use client";
import * as React from "react";
import { resolveImageUrl } from "@/lib/images";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Paper from "@mui/material/Paper";
import DeleteIcon from "@mui/icons-material/Delete";
import EditIcon from "@mui/icons-material/Edit";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import Spinner from "@/components/Spinner";
import AdminImage from "@/app/(admin)/_components/admin-image";
import toast from "react-hot-toast";
import Link from "next/link";
import { useState } from "react";
import ReactPaginate from "react-paginate";
import formatDate from "@/app/utils/formateDate";
import TitleHeader from "@/app/(admin)/_components/title-header";
import { formatPrice } from "@/lib/format";

type createData = {
  title: string;
  description: string;
  price: number;
  featured: boolean;
  id: string;
  imageURLs: string[];
  category: string;
  createdAt: string;
  archivedAt?: string | null;
};

type AdminProductsResponse = {
  items: createData[];
  total: number;
  page: number;
  pageSize: number;
};

export default function ProductTable() {
  const [currentPage, setCurrentPage] = useState(0);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const productsPerPage = 10;

  // Debounce search so typing does not fire a request per keystroke.
  React.useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setCurrentPage(0);
    }, 350);
    return () => clearTimeout(timer);
  }, [search]);

  const queryClient = useQueryClient();

  // Server-side pagination + search with a narrow select (see
  // GET /api/product?view=admin): the browser now receives one page of
  // table columns instead of the whole catalog with variants.
  const { error, data, isLoading, isFetching } = useQuery({
    queryKey: ["products", currentPage, debouncedSearch],
    queryFn: async () => {
      const { data } = await axios.get("/api/product", {
        params: {
          view: "admin",
          page: currentPage + 1,
          pageSize: productsPerPage,
          search: debouncedSearch || undefined,
        },
      });
      return data as AdminProductsResponse;
    },
    placeholderData: (previous) => previous,
  });

  const deleteTask = async (id: string, name?: string) => {
    // Hardening: sold/reviewed products archive instead of deleting,
    // so the confirm copy says exactly that.
    if (
      !window.confirm(
        `حذف المنتج «${name ?? ""}»؟ لو اتباع أو عليه تقييمات قبل كده هيتأرشف (يختفي من المتجر وتقدر ترجّعه) بدل الحذف النهائي، عشان سجل الطلبات يفضل سليم.`
      )
    )
      return;
    try {
      const { data } = await axios.delete(`/api/product/${id}`);
      queryClient.invalidateQueries({ queryKey: ["products"] });
      toast.success(
        data?.archived
          ? "اتأرشف المنتج — اختفى من المتجر وتقدر ترجّعه في أي وقت"
          : "تم حذف المنتج نهائيًا"
      );
    } catch (error) {
      toast.error("حدث خطأ ما");
    }
  };

  const restoreTask = async (id: string) => {
    try {
      await axios.patch(`/api/product/${id}`, { action: "restore" });
      queryClient.invalidateQueries({ queryKey: ["products"] });
      toast.success("رجع المنتج للمتجر");
    } catch (error) {
      toast.error("حدث خطأ ما");
    }
  };

  const currentProducts = data?.items;

  const handlePageClick = (selectedPage: { selected: number }) => {
    setCurrentPage(selectedPage.selected);
  };

  if (isLoading) {
    return <Spinner />;
  }

  if (error) {
    return <p>حدث خطأ ما!</p>;
  }
  return (
    <>
      <TitleHeader
        title="المنتجات"
        count={data?.total}
        description="إدارة منتجات متجرك"
        url="/admin/products/new"
      />
      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="ابحث باسم المنتج…"
        aria-label="ابحث باسم المنتج"
        className="mb-3 w-full max-w-sm rounded border border-neutral-300 px-3 py-2 text-sm"
      />
      {isFetching && !isLoading ? (
        <p className="mb-2 text-xs text-neutral-500">جارٍ التحديث…</p>
      ) : null}
      <TableContainer component={Paper}>
        <Table sx={{ minWidth: 650 }} aria-label="simple table">
          <TableHead>
            <TableRow>
              <TableCell width={5}>
                <p className="text-gray-700">الصورة</p>
              </TableCell>

              <TableCell>
                <p className="text-gray-700">الاسم</p>
              </TableCell>
              <TableCell align="center">
                <p className="text-gray-700">التصنيف</p>
              </TableCell>
              <TableCell align="center">
                <p className="text-gray-700">مميز</p>
              </TableCell>
              <TableCell align="center">
                <p className="text-gray-700">السعر</p>
              </TableCell>
              <TableCell align="center">
                <p className="text-gray-700">الوصف</p>
              </TableCell>
              <TableCell align="center">
                <p className="text-gray-700">التاريخ</p>
              </TableCell>
              <TableCell align="center">
                <p className="text-gray-700">إجراءات</p>
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {currentProducts && currentProducts.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} align="center">
                  لا توجد منتجات مطابقة
                </TableCell>
              </TableRow>
            ) : null}
            {currentProducts?.map((product: createData) => (
              <TableRow
                key={product.id}
                sx={{ "&:last-child td, &:last-child th": { border: 0 } }}
              >
                <TableCell component="th" scope="row">
                  {product.imageURLs[0] ? (
                    <AdminImage
                      src={resolveImageUrl(product.imageURLs[0]) ?? "/logo.png"}
                      alt="صورة المنتج"
                      className="border rounded-sm object-cover"
                      width={60}
                      height={60}
                      sizes="60px"
                      fallback={
                        <span className="flex h-[60px] w-[60px] items-center justify-center rounded-sm border bg-[#FDF6EC] px-1 text-center text-[10px] font-bold text-neutral-400">
                          صورة غير متاحة
                        </span>
                      }
                    />
                  ) : (
                    <span className="text-xs text-neutral-400">بدون صورة</span>
                  )}
                </TableCell>
                <TableCell align="left">
                  {product.title}
                  {product.archivedAt ? (
                    <span className="ms-2 rounded bg-[#23404D] px-1.5 py-0.5 text-xs font-bold text-white">
                      مؤرشف
                    </span>
                  ) : null}
                </TableCell>
                <TableCell align="center">{product.category}</TableCell>
                <TableCell align="center">
                  {product.featured.toString()}
                </TableCell>
                <TableCell align="center">{formatPrice(product.price)}</TableCell>
                <TableCell align="center">
                  {product.description.slice(0, 11)}
                  {product.description.length > 12 && "..."}
                </TableCell>
                <TableCell align="center">
                  <p>{formatDate(product.createdAt)}</p>
                </TableCell>
                <TableCell align="center">
                  {product.archivedAt ? (
                    <button
                      type="button"
                      onClick={() => restoreTask(product.id)}
                      className="me-2 text-sm font-bold text-green-700 underline"
                    >
                      استرجاع
                    </button>
                  ) : (
                    <button
                      type="button"
                      aria-label={`حذف أو أرشفة ${product.title}`}
                    >
                      <DeleteIcon
                        onClick={() => deleteTask(product.id, product.title)}
                        className="text-red-600"
                      />
                    </button>
                  )}
                  <Link href={`/admin/products/${product.id}`}>
                    <EditIcon />
                  </Link>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
      {data && (
        <ReactPaginate
          previousLabel={"السابق"}
          nextLabel={"التالي"}
          breakLabel={"..."}
          forcePage={currentPage}
          pageCount={Math.max(1, Math.ceil(data.total / productsPerPage))}
          marginPagesDisplayed={2}
          pageRangeDisplayed={5}
          onPageChange={handlePageClick}
          containerClassName={"pagination flex space-x-2 space-x-reverse justify-end mt-4"}
          previousLinkClassName={"bg-[#23404D] px-4 py-2 rounded text-white"}
          nextLinkClassName={"bg-[#23404D] px-4 py-2 rounded text-white"}
          disabledClassName={"opacity-50 cursor-not-allowed"}
          activeClassName={"bg-blue-700"}
          pageClassName="hidden"
        />
      )}
    </>
  );
}
