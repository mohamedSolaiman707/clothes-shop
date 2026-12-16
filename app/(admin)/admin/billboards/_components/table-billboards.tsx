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
import formatDate, { sortByDate } from "@/app/utils/formateDate";
import ReactPaginate from "react-paginate";
import { useState } from "react";
import toast from "react-hot-toast";
import Image from "next/image";

type Billboards = {
  id: string;
  billboard: string;
  imageURL: string;
  createdAt: string;
};

const TableBillboards = () => {
  const [currentPage, setCurrentPage] = useState(0);
  const productsPerPage = 5;
  const queryClient = useQueryClient();
  const baseUrl = "https://mo-clothes-shop-images.s3.eu-north-1.amazonaws.com";

  const { error, data, isLoading } = useQuery({
    queryKey: ["billboards"],
    queryFn: async () => {
      const { data } = await axios.get("/api/billboards");

      const sortedData = sortByDate(data);
      return sortedData as Billboards[];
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
        title="اللوحات الإعلانية"
        count={data?.length}
        description="إدارة اللوحات الإعلانية لمتجرك"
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
                <p className="text-gray-700">التاريخ</p>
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
                  <Image
                    src={`${baseUrl}/${billboard?.imageURL}`}
                    alt="billboard Image"
                    className="border rounded-sm"
                    width={60}
                    height={60}
                    sizes="60px"
                  />
                </TableCell>
                <TableCell component="th" scope="row">
                  {billboard.billboard}
                </TableCell>
                <TableCell align="center">
                  {formatDate(billboard.createdAt)}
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

export default TableBillboards;
