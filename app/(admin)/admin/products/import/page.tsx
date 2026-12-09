"use client";
import TitleHeader from "@/app/(admin)/_components/title-header";
import { Button } from "@/components/ui/button";
import { CSV_TEMPLATE, CSV_TEMPLATE_FILENAME } from "@/lib/csv-template";
import axios from "axios";
import { useRef, useState } from "react";
import toast from "react-hot-toast";

// Phase 4: bulk product import from CSV. The page explains the format in
// Arabic, offers the template for download, uploads the filled file to
// POST /api/products/import, and shows the per-row error report returned
// by the server.

type ImportResult = {
  importedProducts: number;
  importedRows: number;
  failedRows: { row: number; reason: string }[];
  importedTitles: string[];
};

const ImportProductsPage = () => {
  const [file, setFile] = useState<File | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const downloadTemplate = () => {
    // BOM so Excel opens the Arabic template with the right encoding.
    const blob = new Blob(["\uFEFF" + CSV_TEMPLATE], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = CSV_TEMPLATE_FILENAME;
    link.click();
    URL.revokeObjectURL(url);
  };

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!file) {
      toast.error("اختر ملف CSV أولًا");
      return;
    }
    setIsLoading(true);
    setResult(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await axios.post<ImportResult>(
        "/api/products/import",
        formData,
        { headers: { "Content-Type": "multipart/form-data" } }
      );
      setResult(res.data);
      if (res.data.importedProducts > 0) {
        toast.success(
          `تم استيراد ${res.data.importedProducts} منتج بنجاح`
        );
      } else {
        toast.error("لم يتم استيراد أي منتج — راجع الأخطاء بالأسفل");
      }
    } catch (error: any) {
      toast.error(
        error?.response?.data?.error || "حدث خطأ أثناء الاستيراد"
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="p-4 mt-2 w-3/4 max-md:w-full mx-auto">
      <TitleHeader
        title="استيراد منتجات"
        description="إضافة منتجات كثيرة دفعة واحدة من ملف CSV"
      />

      <div className="border rounded-md p-4 mb-6 bg-gray-50 text-sm leading-7">
        <h2 className="font-bold text-base mb-2">إزاي تستخدم الاستيراد؟</h2>
        <ol className="list-decimal list-inside space-y-1">
          <li>نزّل قالب CSV من الزرار اللي تحت وافتحه في Excel أو Google Sheets.</li>
          <li>
            كل صف في الملف = تركيبة واحدة (لون × مقاس) من منتج. صفوف نفس
            المنتج (نفس <b>product_name</b> و<b>category</b>) بتتجمع تلقائيًا
            في منتج واحد، وبيانات المنتج (السعر والخصم والوصف) بتتاخد من أول
            صف — كررها زي ما هي في كل صفوف المنتج.
          </li>
          <li>
            الأعمدة: product_name (اسم المنتج)، price (السعر)، discount (نسبة
            الخصم — اختياري)، description (الوصف)، category (التصنيف)، color
            (اللون)، size (المقاس)، stock (المخزون)، variant_price (سعر خاص
            للتركيبة — اختياري)، sku (اختياري)، image_urls (روابط الصور بينها
            فاصلة داخل نفس الخلية).
          </li>
          <li>
            <b>المقاسات لازم تكون موجودة قبل كده</b> في مقاسات التصنيف (من
            صفحة المقاسات) — أي مقاس مش موجود هيترفض الصف بتاعه. الألوان
            بتتنشأ تلقائيًا.
          </li>
          <li>
            روابط الصور لازم تكون من مخزن صور المتجر (رابط S3 كامل أو مسار
            يبدأ بـ /) — الروابط الخارجية بتترفض.
          </li>
          <li>
            لو في صف غلط، المنتج الصحيح بيستورد عادي والغلط بيظهر لك في
            تقرير برقم الصف وسببه.
          </li>
        </ol>
        <Button
          type="button"
          onClick={downloadTemplate}
          className="mt-3 bg-neutral-800"
        >
          تنزيل قالب CSV
        </Button>
      </div>

      <form
        onSubmit={onSubmit}
        className="flex flex-col gap-y-3 border rounded-md p-4"
      >
        <label htmlFor="csvFile" className="font-semibold">
          اختر ملف CSV بعد تعبئته
        </label>
        <input
          ref={fileInputRef}
          id="csvFile"
          type="file"
          accept=".csv,text/csv"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          className="text-sm"
        />
        {file && (
          <p className="text-sm text-gray-600">
            الملف المختار: {file.name}
          </p>
        )}
        <Button
          type="submit"
          disabled={isLoading || !file}
          className="bg-green-600 w-fit px-8"
        >
          {isLoading ? "جاري الاستيراد..." : "بدء الاستيراد"}
        </Button>
      </form>

      {result && (
        <div className="mt-6">
          <div className="border rounded-md p-4 bg-green-50 text-sm">
            <p className="font-bold">
              النتيجة: تم استيراد {result.importedProducts} منتج (
              {result.importedRows} تركيبة)
              {result.failedRows.length > 0 &&
                ` — وُجدت مشاكل في ${result.failedRows.length} صف`}
            </p>
            {result.importedTitles.length > 0 && (
              <p className="mt-1 text-gray-700">
                المنتجات المستوردة: {result.importedTitles.join("، ")}
              </p>
            )}
          </div>

          {result.failedRows.length > 0 && (
            <div className="border rounded-md mt-4 overflow-hidden">
              <h3 className="font-bold p-3 bg-red-50 border-b">
                صفوف لم تُستورد ({result.failedRows.length})
              </h3>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-gray-50 text-gray-600">
                    <th className="p-2 text-start font-medium w-24">
                      رقم الصف
                    </th>
                    <th className="p-2 text-start font-medium">السبب</th>
                  </tr>
                </thead>
                <tbody>
                  {result.failedRows.map((fail, i) => (
                    <tr key={i} className="border-b">
                      <td className="p-2">{fail.row}</td>
                      <td className="p-2">{fail.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default ImportProductsPage;
