"use client";
import * as React from "react";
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
import Image from "next/image";
import toast from "react-hot-toast";
import Link from "next/link";
import { useState } from "react";
import ReactPaginate from "react-paginate";
import formatDate, { sortByDate } from "@/app/utils/formateDate";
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
};

export default function ProductTable() {
  const [currentPage, setCurrentPage] = useState(0);
  const productsPerPage = 5;
  const baseUrl = "https://mo-clothes-shop-images.s3.eu-north-1.amazonaws.com";

  const queryClient = useQueryClient();

  const { error, data, isLoading } = useQuery({
    queryKey: ["products"],
    queryFn: async () => {
      const { data } = await axios.get("/api/product");

      const sortedData = sortByDate(data);
      return sortedData as createData[];
    },
  });

  const deleteTask = async (id: string) => {
    try {
      const res = await axios.delete(`/api/product/${id}`);
      queryClient.invalidateQueries({ queryKey: ["products"] });
      toast.success("تم حذف المنتج");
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
        title="المنتجات"
        count={data?.length}
        description="إدارة منتجات متجرك"
        url="/admin/products/new"
      />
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
            {currentProducts?.map((product: createData) => (
              <TableRow
                key={product.id}
                sx={{ "&:last-child td, &:last-child th": { border: 0 } }}
              >
                <TableCell component="th" scope="row">
                  <Image
                    src={`${baseUrl}${product.imageURLs[0]}`}
                    alt="صورة المنتج"
                    className="border rounded-sm"
                    width={60}
                    height={60}
                  />
                </TableCell>
                <TableCell align="left">{product.title}</TableCell>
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
                  <button>
                    <DeleteIcon
                      onClick={() => deleteTask(product.id)}
                      className="text-red-600"
                    />
                  </button>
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
}
