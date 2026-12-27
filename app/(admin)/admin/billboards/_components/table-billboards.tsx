"use client";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Paper from "@mui/material/Paper";
import DeleteIcon from "@mui/icons-material/Delete";
import EditIcon from "@mui/icons-material/Edit";
import Link from "next/link";
import axios from "axios";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Spinner from "@/components/Spinner";
import TitleHeader from "@/app/(admin)/_components/title-header";
import ReactPaginate from "react-paginate";
import { useState } from "react";
import toast from "react-hot-toast";
import AdminImage from "@/app/(admin)/_components/admin-image";
import { resolveImageUrl } from "@/lib/images";

type Billboards = {
  id: string; billboard: string; imageURL: string; createdAt: string;
  subtitle?: string | null; ctaLabel?: string | null; ctaHref?: string | null;
  sortOrder?: number; enabled?: boolean; showInHero?: boolean;
};

const TableBillboards = () => {
  const [currentPage, setCurrentPage] = useState(0);
  const productsPerPage = 5;
  const queryClient = useQueryClient();

  const { error, data, isLoading } = useQuery({
    queryKey: ["billboards"],
    queryFn: async () => {
      const { data } = await axios.get("/api/billboards");

      return [...data].sort((a:any,b:any)=>(a.sortOrder??0)-(b.sortOrder??0)||String(a.createdAt).localeCompare(String(b.createdAt))) as Billboards[];
    },
  });

  const deleteTask = async (id: string, name?: string) => {
    if (!window.confirm(`حذف اللوحة «${name ?? ""}» نهائيًا؟ مش هتقدر ترجعها.`)) return;
    try {
      const res = await axios.delete(`/api/billboards/edit/${id}`);
      queryClient.invalidateQueries({ queryKey: ["billboards"] });
      toast.success("تم حذف اللوحة");
    } catch (error) {
      toast.error("حدث خطأ ما");
    }
  };

  const move = async (id: string, dir: -1 | 1) => {
    if (!data) return; const ids = data.map((x) => x.id); const i = ids.indexOf(id); const j = i + dir;
    if (j < 0 || j >= ids.length) return; [ids[i], ids[j]] = [ids[j], ids[i]];
    try { await axios.post("/api/billboards/reorder", { ids }); queryClient.invalidateQueries({ queryKey: ["billboards"] }); toast.success("تم حفظ ترتيب الشرائح"); }
    catch { toast.error("تعذر حفظ الترتيب"); }
  };
  const offset = currentPage * productsPerPage;
  const currentProducts = data?.slice(offset, offset + productsPerPage);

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
        title="بانرات وشرائح الهيرو"
        count={data?.length}
        description="ارفعي صور الهيرو ورتّبيها وفعّلي أو عطّلي كل شريحة"
        url="/admin/billboards/new"
      />
      <TableContainer component={Paper}>
        <Table sx={{ minWidth: 650 }} aria-label="simple table">
          <TableHead>
            <TableRow>
              <TableCell width="100px">
                <p className="text-gray-700">الصورة</p>
              </TableCell>
              <TableCell align="left">
                <p className="text-gray-700">اللوحة</p>
              </TableCell>
              <TableCell align="center">
                <p className="text-gray-700">الهيرو والترتيب</p>
              </TableCell>
              <TableCell align="center">
                <p className="text-gray-700">إجراءات</p>
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {currentProducts?.map((billboard) => (
              <TableRow
                key={billboard.id}
                sx={{ "&:last-child td, &:last-child th": { border: 0 } }}
              >
                <TableCell component="th" scope="row">
                  {resolveImageUrl(billboard?.imageURL) ? (
                    <AdminImage
                      src={resolveImageUrl(billboard?.imageURL) as string}
                      alt={billboard.billboard}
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
                    <span className="flex h-[60px] w-[60px] items-center justify-center rounded-sm border bg-[#FDF6EC] px-1 text-center text-[10px] font-bold text-neutral-400">
                      صورة غير متاحة
                    </span>
                  )}
                </TableCell>
                <TableCell component="th" scope="row">
                  {billboard.billboard}
                </TableCell>
                <TableCell align="center">
                  {billboard.showInHero ? (billboard.enabled === false ? "هيرو · معطلة" : "هيرو · مفعلة") : "بانر تصنيف"} · #{(billboard.sortOrder ?? 0) + 1}
                  <div className="mt-1 flex justify-center gap-1">
                    <button type="button" aria-label="تقديم الشريحة" onClick={() => move(billboard.id, -1)} className="min-h-11 rounded border px-2">↑</button>
                    <button type="button" aria-label="تأخير الشريحة" onClick={() => move(billboard.id, 1)} className="min-h-11 rounded border px-2">↓</button>
                  </div>
                </TableCell>

                <TableCell align="center">
                  <button>
                    <DeleteIcon
                      className="text-red-600"
                      onClick={() => deleteTask(billboard.id, billboard.billboard)}
                    />
                  </button>
                  <Link href={`/admin/billboards/edit/${billboard.id}`}>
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
          pageCount={Math.ceil(data?.length / productsPerPage)}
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
};

export default TableBillboards;
