"use client";
import TitleHeader from "@/app/(admin)/_components/title-header";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Paper from "@mui/material/Paper";
import axios from "axios";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Spinner from "@/components/Spinner";
import ReactPaginate from "react-paginate";
import DeleteIcon from "@mui/icons-material/Delete";
import EditIcon from "@mui/icons-material/Edit";
import ExpandLessIcon from "@mui/icons-material/ExpandLess";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import toast from "react-hot-toast";
import Link from "next/link";
import { Fragment, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { countDuplicateSizes, normalizeSizeName } from "@/lib/sizes";

// Sizes-admin phase: this page used to be a vague list (value + date,
// dead edit/delete icons, duplicates like XL twice). Now it explains
// itself, shows where each size is used, orders sizes logically
// (server-side), flags duplicates with a one-click merge tool, and
// wires edit/delete to real guarded endpoints.
//
// Sizes-usage phase: clicking a usage count expands the row to list the
// actual product/category names behind it (products link to their edit
// page — how the admin finds the one product behind a typo size like
// «XLL»), and renaming a size to an existing name offers merging into
// that size instead of a dead-end rejection.

type NamedRef = { id: string; name: string };

type SizeRow = {
  id: string;
  name: string;
  createdAt: string;
  productCount: number;
  categoryCount: number;
  referenceCount: number;
  products: NamedRef[];
  categories: NamedRef[];
};

type Dialog =
  | { kind: "merge" }
  | { kind: "delete"; size: SizeRow }
  | { kind: "edit"; size: SizeRow }
  | {
      kind: "rename-merge";
      size: SizeRow;
      target: { id: string; name: string };
    }
  | null;

function serverError(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error)) {
    const message = error.response?.data?.error;
    if (typeof message === "string" && message) return message;
  }
  return fallback;
}

const TableSizes = () => {
  const queryClient = useQueryClient();
  const [currentPage, setCurrentPage] = useState(0);
  const [search, setSearch] = useState("");
  const [dialog, setDialog] = useState<Dialog>(null);
  const [editName, setEditName] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const sizesPerPage = 10;

  const { error, data, isLoading } = useQuery({
    queryKey: ["sizes"],
    queryFn: async () => {
      const { data } = await axios.get("/api/sizes");
      return data as SizeRow[];
    },
  });

  const duplicateCount = useMemo(
    () => (data ? countDuplicateSizes(data) : 0),
    [data]
  );
  const duplicateKeys = useMemo(() => {
    const counts = new Map<string, number>();
    for (const size of data ?? []) {
      const key = normalizeSizeName(size.name);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return new Set(
      Array.from(counts.entries()).filter(([, n]) => n > 1).map(([key]) => key)
    );
  }, [data]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return data ?? [];
    return (data ?? []).filter((size) =>
      size.name.toLowerCase().includes(term)
    );
  }, [data, search]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / sizesPerPage));
  const safePage = Math.min(currentPage, pageCount - 1);
  const currentSizes = filtered.slice(
    safePage * sizesPerPage,
    safePage * sizesPerPage + sizesPerPage
  );

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ["sizes"] });

  const mergeMutation = useMutation({
    mutationFn: async () => {
      const { data } = await axios.post("/api/sizes/merge-duplicates");
      return data as { message: string };
    },
    onSuccess: (result) => {
      toast.success(result.message);
      setDialog(null);
      refresh();
    },
    onError: (err) =>
      toast.error(serverError(err, "حدث خطأ أثناء دمج المقاسات المكررة")),
  });

  const deleteMutation = useMutation({
    mutationFn: async (size: SizeRow) => {
      const { data } = await axios.delete(`/api/sizes/manage/${size.id}`);
      return data as { message: string };
    },
    onSuccess: (result) => {
      toast.success(result.message);
      setDialog(null);
      refresh();
    },
    onError: (err) => {
      toast.error(serverError(err, "حدث خطأ أثناء حذف المقاس"));
      setDialog(null);
    },
  });

  const editMutation = useMutation({
    mutationFn: async (size: SizeRow) => {
      const { data } = await axios.patch(`/api/sizes/manage/${size.id}`, {
        name: editName,
      });
      return data as { message: string };
    },
    onSuccess: (result) => {
      toast.success(result.message);
      setDialog(null);
      refresh();
    },
    onError: (err, size) => {
      // Rename collided with an existing size (race with the client-side
      // pre-check, or the list was stale): offer the merge instead of a
      // dead-end error toast.
      if (axios.isAxiosError(err)) {
        const conflict = err.response?.data?.conflict as
          | { id: string; name: string }
          | undefined;
        if (err.response?.status === 409 && conflict?.id) {
          setDialog({ kind: "rename-merge", size, target: conflict });
          return;
        }
      }
      toast.error(serverError(err, "حدث خطأ أثناء تعديل المقاس"));
    },
  });

  const renameMergeMutation = useMutation({
    mutationFn: async ({
      size,
      target,
    }: {
      size: SizeRow;
      target: { id: string; name: string };
    }) => {
      const { data } = await axios.post(
        `/api/sizes/manage/${size.id}/merge`,
        { targetId: target.id }
      );
      return data as { message: string };
    },
    onSuccess: (result) => {
      toast.success(result.message);
      setDialog(null);
      setExpandedId(null);
      refresh();
    },
    onError: (err) =>
      toast.error(serverError(err, "حدث خطأ أثناء دمج المقاس")),
  });

  // Saving a rename: if the new name already belongs to another size
  // (normalized, 2XL = XXL), skip the doomed PATCH and offer the merge
  // directly. The server enforces the same rule and returns the
  // conflict as a fallback (handled in editMutation.onError).
  const submitEdit = (size: SizeRow) => {
    const key = normalizeSizeName(editName);
    if (key && key !== normalizeSizeName(size.name)) {
      const target = (data ?? []).find(
        (other) =>
          other.id !== size.id && normalizeSizeName(other.name) === key
      );
      if (target) {
        setDialog({
          kind: "rename-merge",
          size,
          target: { id: target.id, name: target.name },
        });
        return;
      }
    }
    editMutation.mutate(size);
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
        title="المقاسات"
        count={data?.length}
        description="دي المقاسات اللي بتختار منها وانت بتضيف منتج، وكل مقاس مربوط بالتصنيفات اللي بيظهر فيها. المقاس المستخدم في منتجات مينفعش يتحذف. دوس على عدد المنتجات أو التصنيفات عشان تشوف أسماءها."
        url="/admin/sizes/new"
      />

      {duplicateCount > 0 && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-md border border-amber-300 bg-amber-50 p-3">
          <p className="text-sm text-amber-900">
            فيه {duplicateCount} مقاس مكرر في القائمة (نفس المقاس متسجل أكتر
            من مرة). الدمج هيوحد كل مقاس في نسخة واحدة وينقل ارتباطات
            المنتجات والتصنيفات لها من غير ما يضيع أي مخزون.
          </p>
          <Button
            size="sm"
            className="bg-amber-600 hover:bg-amber-700"
            onClick={() => setDialog({ kind: "merge" })}
          >
            دمج المقاسات المكررة ({duplicateCount})
          </Button>
        </div>
      )}

      <div className="mb-3">
        <input
          type="text"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setCurrentPage(0);
          }}
          placeholder="ابحث عن مقاس…"
          className="h-10 w-full max-w-xs rounded-md border px-3 text-sm"
        />
      </div>

      <TableContainer component={Paper}>
        <Table sx={{ minWidth: 650 }} aria-label="جدول المقاسات">
          <TableHead>
            <TableRow>
              <TableCell>
                <p className="text-gray-700">المقاس</p>
              </TableCell>
              <TableCell align="center">
                <p className="text-gray-700">مستخدم في</p>
              </TableCell>
              <TableCell align="center">
                <p className="text-gray-700">التصنيفات</p>
              </TableCell>
              <TableCell align="right">
                <p className="text-gray-700">إجراءات</p>
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {currentSizes.map((size) => {
              const isDuplicate = duplicateKeys.has(
                normalizeSizeName(size.name)
              );
              const isExpanded = expandedId === size.id;
              const hasUsage =
                size.productCount > 0 || size.categoryCount > 0;
              const toggleExpanded = () =>
                setExpandedId(isExpanded ? null : size.id);
              const countButton = (label: string) => (
                <button
                  type="button"
                  onClick={toggleExpanded}
                  aria-expanded={isExpanded}
                  title={
                    isExpanded
                      ? "إخفاء التفاصيل"
                      : "عرض أسماء المنتجات والتصنيفات"
                  }
                  className="inline-flex items-center gap-0.5 font-semibold text-blue-700 hover:underline"
                >
                  {label}
                  {isExpanded ? (
                    <ExpandLessIcon fontSize="small" />
                  ) : (
                    <ExpandMoreIcon fontSize="small" />
                  )}
                </button>
              );
              return (
                <Fragment key={size.id}>
                <TableRow
                  sx={
                    isExpanded
                      ? undefined
                      : { "&:last-child td, &:last-child th": { border: 0 } }
                  }
                >
                  <TableCell component="th" scope="row" align="left">
                    <span className="font-semibold">{size.name}</span>
                    {isDuplicate && (
                      <span className="mr-2 rounded bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
                        مكرر
                      </span>
                    )}
                  </TableCell>
                  <TableCell align="center">
                    {size.productCount > 0
                      ? countButton(`${size.productCount} منتج`)
                      : "غير مستخدم"}
                  </TableCell>
                  <TableCell align="center">
                    {size.categoryCount > 0
                      ? countButton(`${size.categoryCount} تصنيف`)
                      : "—"}
                  </TableCell>
                  <TableCell align="right">
                    <button
                      type="button"
                      aria-label={`حذف مقاس ${size.name}`}
                      title={
                        size.productCount > 0
                          ? `مستخدم في ${size.productCount} منتج — مينفعش يتحذف`
                          : "حذف المقاس"
                      }
                      onClick={() => setDialog({ kind: "delete", size })}
                    >
                      <DeleteIcon
                        className={
                          size.productCount > 0
                            ? "text-gray-300"
                            : "text-red-600"
                        }
                      />
                    </button>
                    <button
                      type="button"
                      aria-label={`تعديل مقاس ${size.name}`}
                      title="تعديل المقاس"
                      onClick={() => {
                        setEditName(size.name);
                        setDialog({ kind: "edit", size });
                      }}
                    >
                      <EditIcon />
                    </button>
                  </TableCell>
                </TableRow>
                {isExpanded && hasUsage && (
                  <TableRow>
                    <TableCell colSpan={4} className="bg-gray-50">
                      <div className="flex flex-wrap gap-x-10 gap-y-3 py-1 text-sm">
                        <div>
                          <p className="mb-1 font-semibold text-gray-700">
                            المنتجات اللي بتستخدم مقاس «{size.name}»
                          </p>
                          {size.products.length > 0 ? (
                            <ul className="space-y-1">
                              {size.products.map((product) => (
                                <li key={product.id}>
                                  <Link
                                    href={`/admin/products/${product.id}`}
                                    className="text-blue-700 hover:underline"
                                  >
                                    {product.name}
                                  </Link>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p className="text-gray-500">
                              مش مستخدم في أي منتج.
                            </p>
                          )}
                        </div>
                        <div>
                          <p className="mb-1 font-semibold text-gray-700">
                            التصنيفات المرتبطة
                          </p>
                          {size.categories.length > 0 ? (
                            <ul className="space-y-1">
                              {size.categories.map((category) => (
                                <li key={category.id}>
                                  <Link
                                    href={`/admin/categories/edit/${category.id}`}
                                    className="text-blue-700 hover:underline"
                                  >
                                    {category.name}
                                  </Link>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p className="text-gray-500">
                              مش مربوط بأي تصنيف.
                            </p>
                          )}
                        </div>
                      </div>
                    </TableCell>
                  </TableRow>
                )}
                </Fragment>
              );
            })}
            {currentSizes.length === 0 && (
              <TableRow>
                <TableCell colSpan={4} align="center">
                  مفيش مقاسات مطابقة.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>

      {filtered.length > sizesPerPage && (
        <ReactPaginate
          previousLabel={"السابق"}
          nextLabel={"التالي"}
          pageCount={pageCount}
          marginPagesDisplayed={2}
          pageRangeDisplayed={5}
          forcePage={safePage}
          onPageChange={(selected) => setCurrentPage(selected.selected)}
          containerClassName={
            "pagination flex space-x-2 space-x-reverse justify-end mt-4"
          }
          previousLinkClassName={
            "bg-neutral-800 px-4 py-2 rounded text-white"
          }
          nextLinkClassName={"bg-neutral-800 px-4 py-2 rounded text-white"}
          disabledClassName={"opacity-50 cursor-not-allowed"}
          activeClassName={"bg-blue-700"}
          pageClassName="hidden"
        />
      )}

      {dialog && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-lg bg-white p-5 shadow-xl">
            {dialog.kind === "merge" && (
              <>
                <h2 className="mb-2 text-lg font-bold">
                  دمج المقاسات المكررة؟
                </h2>
                <p className="mb-4 text-sm text-gray-700">
                  هيتم توحيد كل مقاس مكرر ({duplicateCount} نسخة زيادة) في
                  نسخة واحدة: ارتباطات المنتجات والتصنيفات والمخزون هتتنقل
                  للنسخة الأصلية، والنسخ الزيادة هتتحذف. الطلبات القديمة
                  مش هتتأثر. العملية آمنة وتكرارها بعد كده مش هيعمل حاجة.
                </p>
                <div className="flex justify-end gap-2">
                  <Button
                    variant="outline"
                    onClick={() => setDialog(null)}
                    disabled={mergeMutation.isPending}
                  >
                    إلغاء
                  </Button>
                  <Button
                    className="bg-amber-600 hover:bg-amber-700"
                    onClick={() => mergeMutation.mutate()}
                    disabled={mergeMutation.isPending}
                  >
                    {mergeMutation.isPending ? "جاري الدمج…" : "ادمج دلوقتي"}
                  </Button>
                </div>
              </>
            )}

            {dialog.kind === "delete" && (
              <>
                <h2 className="mb-2 text-lg font-bold">
                  حذف مقاس «{dialog.size.name}»؟
                </h2>
                {dialog.size.productCount > 0 ? (
                  <>
                    <p className="mb-4 text-sm text-gray-700">
                      مينفعش تحذف المقاس ده لأنه مستخدم في{" "}
                      {dialog.size.productCount} منتج. شيله من المنتجات دي
                      الأول وبعدين احذفه.
                    </p>
                    <div className="flex justify-end">
                      <Button onClick={() => setDialog(null)}>تمام</Button>
                    </div>
                  </>
                ) : (
                  <>
                    <p className="mb-4 text-sm text-gray-700">
                      المقاس غير مستخدم في أي منتج.
                      {dialog.size.categoryCount > 0
                        ? ` هيتحذف وهيتفك ارتباطه بـ ${dialog.size.categoryCount} تصنيف.`
                        : " هيتحذف نهائيًا."}
                    </p>
                    <div className="flex justify-end gap-2">
                      <Button
                        variant="outline"
                        onClick={() => setDialog(null)}
                        disabled={deleteMutation.isPending}
                      >
                        إلغاء
                      </Button>
                      <Button
                        className="bg-red-600 hover:bg-red-700"
                        onClick={() => deleteMutation.mutate(dialog.size)}
                        disabled={deleteMutation.isPending}
                      >
                        {deleteMutation.isPending
                          ? "جاري الحذف…"
                          : "احذف المقاس"}
                      </Button>
                    </div>
                  </>
                )}
              </>
            )}

            {dialog.kind === "edit" && (
              <>
                <h2 className="mb-2 text-lg font-bold">تعديل المقاس</h2>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="mb-4 h-10 w-full rounded-md border px-3"
                  aria-label="اسم المقاس"
                />
                <div className="flex justify-end gap-2">
                  <Button
                    variant="outline"
                    onClick={() => setDialog(null)}
                    disabled={editMutation.isPending}
                  >
                    إلغاء
                  </Button>
                  <Button
                    className="bg-green-600 hover:bg-green-700"
                    onClick={() => submitEdit(dialog.size)}
                    disabled={editMutation.isPending || !editName.trim()}
                  >
                    {editMutation.isPending ? "جاري الحفظ…" : "احفظ"}
                  </Button>
                </div>
              </>
            )}

            {dialog.kind === "rename-merge" && (
              <>
                <h2 className="mb-2 text-lg font-bold">
                  دمج «{dialog.size.name}» في «{dialog.target.name}»؟
                </h2>
                <p className="mb-4 text-sm text-gray-700">
                  المقاس «{dialog.target.name}» موجود أصلًا. تدمج «
                  {dialog.size.name}» فيه؟ المنتجات والمخزون هيتنقلوا لـ «
                  {dialog.target.name}» و«{dialog.size.name}» هيتمسح.
                  الطلبات القديمة مش هتتأثر.
                </p>
                <div className="flex justify-end gap-2">
                  <Button
                    variant="outline"
                    onClick={() => setDialog(null)}
                    disabled={renameMergeMutation.isPending}
                  >
                    إلغاء
                  </Button>
                  <Button
                    className="bg-amber-600 hover:bg-amber-700"
                    onClick={() =>
                      renameMergeMutation.mutate({
                        size: dialog.size,
                        target: dialog.target,
                      })
                    }
                    disabled={renameMergeMutation.isPending}
                  >
                    {renameMergeMutation.isPending
                      ? "جاري الدمج…"
                      : "ادمج دلوقتي"}
                  </Button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
};

export default TableSizes;
