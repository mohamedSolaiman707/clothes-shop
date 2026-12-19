"use client";
import TitleHeader from "@/app/(admin)/_components/title-header";
import { Button } from "@/components/ui/button";
import { CSV_TEMPLATE, CSV_TEMPLATE_FILENAME } from "@/lib/csv-template";
import {
  EASY_IMPORT_TEMPLATE,
  EASY_IMPORT_TEMPLATE_FILENAME,
} from "@/lib/easy-import-template";
import { useAuthState } from "@/providers/clerk-gate";
import axios from "axios";
import { useRef, useState } from "react";
import toast from "react-hot-toast";

// Easy-import phase: Excel (.xlsx/.csv, one row per product) + ZIP of
// images with a dry-run preview before anything is written. The ZIP is
// compressed in the browser (images downscaled to max 1600px) and
// uploaded direct to S3 with a presigned URL, because a real catalog
// ZIP exceeds Vercel's request-body limit; small ZIPs fall back to a
// normal multipart upload when direct upload is unavailable. The
// legacy per-variant CSV import stays below for anyone already using
// it.

type EasyPreview = {
  newCount: number;
  updateCount: number;
  totalProducts?: number;
  chunkSize?: number;
  chunks?: number;
  products: {
    code: string;
    name: string;
    action: "create" | "update";
    variants: number;
    images: number;
    colors: string[];
    sizes: string[];
  }[];
  withoutImages: string[];
  orphans: string[];
  orphanCount: number;
  ignoredCount: number;
  overCap: string[];
  oversizedImages: string[];
  autoCategories: string[];
  autoSizes: string[];
  autoColors: string[];
  duplicateTitleWarnings: string[];
  rowErrors: { row: number; reason: string }[];
};

type EasyResult = {
  created: number;
  updated: number;
  uploadedImages: number;
  failures: { row: number; reason: string }[];
  total?: number;
  processed?: number;
  nextOffset?: number | null;
  done?: boolean;
};

type LegacyResult = {
  importedProducts: number;
  importedRows: number;
  failedRows: { row: number; reason: string }[];
  importedTitles: string[];
};

const MAX_IMAGE_DIMENSION = 1600;

function formatMb(bytes: number): string {
  return `${(bytes / 1024 / 1024).toFixed(1)} ميجا`;
}

/**
 * Downscale/re-encode images inside the ZIP in the browser so a phone
 * photo catalog uploads fast and stays under limits. Any failure
 * returns the original file untouched.
 */
async function compressZipImages(
  file: File,
  onProgress?: (done: number, total: number) => void
): Promise<File> {
  try {
    const JSZip = (await import("jszip")).default;
    const zip = await JSZip.loadAsync(file);
    const out = new JSZip();
    let changed = false;

    const entries = Object.values(zip.files).filter((f) => !f.dir);
    let done = 0;
    for (const entry of entries) {
      done += 1;
      onProgress?.(done, entries.length);
      // Admin-speed: yield to the UI every few images so the page
      // stays responsive (progress text paints, no frozen tab).
      if (done % 3 === 0) {
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
      const isImage = /\.(jpe?g|png|webp)$/i.test(entry.name);
      if (!isImage || entry.name.includes("__MACOSX")) {
        out.file(entry.name, await entry.async("blob"));
        continue;
      }
      const blob = await entry.async("blob");
      const bitmap = await createImageBitmap(blob).catch(() => null);
      if (!bitmap) {
        out.file(entry.name, blob);
        continue;
      }
      const scale = Math.min(
        1,
        MAX_IMAGE_DIMENSION / Math.max(bitmap.width, bitmap.height)
      );
      if (scale === 1 && blob.size < 400 * 1024) {
        out.file(entry.name, blob);
        bitmap.close();
        continue;
      }
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        out.file(entry.name, blob);
        bitmap.close();
        continue;
      }
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      const compressed = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", 0.82)
      );
      if (!compressed || compressed.size >= blob.size) {
        out.file(entry.name, blob);
        continue;
      }
      changed = true;
      out.file(entry.name.replace(/\.[^.]*$/, ".jpg"), compressed);
    }

    if (!changed) return file;
    const blob = await out.generateAsync({
      type: "blob",
      compression: "STORE",
    });
    return new File([blob], file.name, { type: "application/zip" });
  } catch {
    return file;
  }
}

const ImportProductsPage = () => {
  const { getToken } = useAuthState();

  // Deep import-auth fix: refreshing the token was not enough — the
  // same-origin request still rode the __session cookie, which can lag
  // behind (stale/expired) while the admin page looks signed in. Every
  // admin call now fetches a fresh session token (skipCache) and sends
  // it explicitly as Authorization: Bearer, which Clerk middleware
  // verifies directly; the cookie is only a fallback. On 401 the token
  // is force-refreshed and the call retried exactly once.
  const freshToken = async (): Promise<string | null> =>
    getToken({ skipCache: true }).catch(() => null);
  const refreshSession = async () => {
    await freshToken();
  };
  const postAdmin = async <T,>(
    url: string,
    data: unknown,
    config?: { headers?: Record<string, string> }
  ) => {
    const attempt = async () => {
      const token = await freshToken();
      return axios.post<T>(url, data, {
        ...config,
        headers: {
          ...config?.headers,
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
    };
    try {
      return await attempt();
    } catch (error: any) {
      if (error?.response?.status !== 401) throw error;
      return attempt();
    }
  };

  // ---- Easy import state ----
  const [sheetFile, setSheetFile] = useState<File | null>(null);
  const [zipFile, setZipFile] = useState<File | null>(null);
  const [zipKey, setZipKey] = useState<string | null>(null);
  const [preparedZip, setPreparedZip] = useState<File | null>(null);
  const [status, setStatus] = useState("");
  const [isWorking, setIsWorking] = useState(false);
  const [preview, setPreview] = useState<EasyPreview | null>(null);
  const [easyResult, setEasyResult] = useState<EasyResult | null>(null);
  // ZOMA scale: resumable chunked commit — last confirmed offset +
  // accumulated result, so a dropped connection resumes instead of
  // restarting (re-running a chunk is idempotent by product code).
  const [resumeOffset, setResumeOffset] = useState<number | null>(null);
  const [partialResult, setPartialResult] = useState<EasyResult | null>(null);

  // ---- Legacy CSV state ----
  const [legacyFile, setLegacyFile] = useState<File | null>(null);
  const [legacyLoading, setLegacyLoading] = useState(false);
  const [legacyResult, setLegacyResult] = useState<LegacyResult | null>(null);
  const legacyInputRef = useRef<HTMLInputElement>(null);

  const download = (content: string, filename: string) => {
    const blob = new Blob(["\uFEFF" + content], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  };

  const resetEasy = () => {
    setPreview(null);
    setEasyResult(null);
    setResumeOffset(null);
    setPartialResult(null);
    setZipKey(null);
    setPreparedZip(null);
    setStatus("");
  };

  /** Upload the ZIP direct to S3; returns key, or null for multipart. */
  const uploadZipDirect = async (file: File): Promise<string | null> => {
    // Auth errors must surface (Arabic toast), not silently fall back to
    // multipart and fail again there; only the direct-to-S3 PUT itself
    // (e.g. missing bucket CORS) falls back to multipart.
    const { data } = await postAdmin<{ uploadUrl: string; key: string }>(
      "/api/products/import/easy/upload-url",
      { size: file.size }
    );
    try {
      await axios.put(data.uploadUrl, file, {
        headers: { "Content-Type": "application/zip" },
      });
      return data.key;
    } catch {
      return null;
    }
  };

  const buildFormData = async (): Promise<FormData | null> => {
    if (!sheetFile) return null;
    const formData = new FormData();
    formData.append("sheet", sheetFile);

    if (zipFile) {
      let prepared = preparedZip;
      if (!prepared) {
        setStatus("جاري ضغط الصور في المتصفح...");
        prepared = await compressZipImages(zipFile, (done, total) =>
          setStatus(`جاري تجهيز الصور ${done}/${total}...`)
        );
        setPreparedZip(prepared);
        if (prepared.size !== zipFile.size) {
          setStatus(
            `اتضغط ملف الصور من ${formatMb(zipFile.size)} إلى ${formatMb(prepared.size)}`
          );
        }
      }
      let key = zipKey;
      if (!key) {
        // Compression may have outlived the session token — refresh
        // before the first authenticated call.
        await refreshSession();
        setStatus("جاري رفع ملف الصور...");
        key = await uploadZipDirect(prepared);
        if (key) setZipKey(key);
      }
      if (key) {
        formData.append("zipKey", key);
      } else if (prepared.size < 4 * 1024 * 1024) {
        formData.append("zip", prepared);
      } else {
        toast.error(
          "تعذر الرفع المباشر لملف الصور — غالبًا إعدادات CORS في مخزن الصور محتاجة تتظبط (موجودة في تقرير المرحلة)"
        );
        return null;
      }
    }
    return formData;
  };

  const runPreview = async () => {
    if (!sheetFile) {
      toast.error("اختر ملف الإكسيل أولًا");
      return;
    }
    setIsWorking(true);
    setEasyResult(null);
    try {
      const formData = await buildFormData();
      if (!formData) return;
      setStatus("جاري فحص الملفات وتجهيز المعاينة...");
      const res = await postAdmin<{ preview: EasyPreview }>(
        "/api/products/import/easy?mode=preview",
        formData,
        { headers: { "Content-Type": "multipart/form-data" } }
      );
      setPreview(res.data.preview);
      setStatus("");
    } catch (error: any) {
      toast.error(error?.response?.data?.error || "حدث خطأ أثناء الفحص");
      setStatus("");
    } finally {
      setIsWorking(false);
    }
  };

  const runCommit = async (fromOffset = 0) => {
    setIsWorking(true);
    let lastConfirmedOffset = fromOffset;
    try {
      const formData = await buildFormData();
      if (!formData) return;
      // Chunked commit: one request per batch of products, progress
      // after every batch. The same sheet+ZIP ride every chunk (the
      // ZIP stays in S3 via zipKey); the server processes only the
      // requested slice and answers with the next offset.
      let offset: number | null = fromOffset;
      let aggregate: EasyResult =
        fromOffset > 0 && partialResult
          ? { ...partialResult }
          : { created: 0, updated: 0, uploadedImages: 0, failures: [] };
      while (offset !== null) {
        setStatus(
          aggregate.total
            ? `جاري الاستيراد ورفع الصور... ${aggregate.processed ?? offset}/${aggregate.total} منتج`
            : "جاري الاستيراد ورفع الصور..."
        );
        const res: { data: { result: EasyResult } } = await postAdmin<{ result: EasyResult }>(
          `/api/products/import/easy?mode=commit&offset=${offset}`,
          formData,
          { headers: { "Content-Type": "multipart/form-data" } }
        );
        const chunk: EasyResult = res.data.result;
        aggregate = {
          created: aggregate.created + chunk.created,
          updated: aggregate.updated + chunk.updated,
          uploadedImages: aggregate.uploadedImages + chunk.uploadedImages,
          failures: [...aggregate.failures, ...chunk.failures],
          total: chunk.total,
          processed: chunk.processed,
          nextOffset: chunk.nextOffset,
          done: chunk.done,
        };
        setPartialResult(aggregate);
        offset = chunk.done ? null : chunk.nextOffset ?? null;
        lastConfirmedOffset = offset ?? lastConfirmedOffset;
        setResumeOffset(offset);
      }
      setEasyResult(aggregate);
      setPreview(null);
      setResumeOffset(null);
      setPartialResult(null);
      setStatus("");
      toast.success(
        `تم: ${aggregate.created} منتج جديد و${aggregate.updated} تحديث`
      );
      // Clean the temporary ZIP from storage.
      if (zipKey) {
        const cleanup = new FormData();
        cleanup.append("zipKey", zipKey);
        postAdmin("/api/products/import/easy?mode=cancel", cleanup)
          .catch(() => undefined);
        setZipKey(null);
        setPreparedZip(null);
      }
    } catch (error: any) {
      // Keep the last confirmed offset: «كمّل الاستيراد» resumes
      // from there instead of redoing finished batches.
      if (lastConfirmedOffset > 0) {
        setResumeOffset(lastConfirmedOffset);
        setStatus(
          "وقف الاستيراد في النص — اضغط «كمّل الاستيراد» وهيكمل من مكان ما وقف"
        );
      } else {
        setStatus("");
      }
      toast.error(error?.response?.data?.error || "حدث خطأ أثناء الاستيراد");
    } finally {
      setIsWorking(false);
    }
  };

  const runCancel = async () => {
    if (zipKey) {
      const cleanup = new FormData();
      cleanup.append("zipKey", zipKey);
      await postAdmin("/api/products/import/easy?mode=cancel", cleanup)
        .catch(() => undefined);
    }
    resetEasy();
  };

  const onLegacySubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!legacyFile) {
      toast.error("اختر ملف CSV أولًا");
      return;
    }
    setLegacyLoading(true);
    setLegacyResult(null);
    try {
      const formData = new FormData();
      formData.append("file", legacyFile);
      const res = await postAdmin<LegacyResult>(
        "/api/products/import",
        formData,
        { headers: { "Content-Type": "multipart/form-data" } }
      );
      setLegacyResult(res.data);
      if (res.data.importedProducts > 0) {
        toast.success(`تم استيراد ${res.data.importedProducts} منتج بنجاح`);
      } else {
        toast.error("لم يتم استيراد أي منتج — راجع الأخطاء بالأسفل");
      }
    } catch (error: any) {
      toast.error(error?.response?.data?.error || "حدث خطأ أثناء الاستيراد");
    } finally {
      setLegacyLoading(false);
    }
  };

  const errorTable = (errors: { row: number; reason: string }[]) =>
    errors.length > 0 && (
      <div className="border rounded-md mt-4 overflow-hidden">
        <h3 className="font-bold p-3 bg-red-50 border-b">
          صفوف فيها مشاكل ({errors.length})
        </h3>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-gray-50 text-gray-600">
              <th className="p-2 text-start font-medium w-24">رقم الصف</th>
              <th className="p-2 text-start font-medium">السبب</th>
            </tr>
          </thead>
          <tbody>
            {errors.map((fail, i) => (
              <tr key={i} className="border-b">
                <td className="p-2">{fail.row}</td>
                <td className="p-2">{fail.reason}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );

  return (
    <div className="p-4 mt-2 w-3/4 max-md:w-full mx-auto">
      <TitleHeader
        title="استيراد منتجات"
        description="إضافة منتجات كثيرة دفعة واحدة من ملف إكسيل وملف صور"
      />

      <div className="border rounded-md p-4 mb-6 bg-gray-50 text-sm leading-7">
        <h2 className="font-bold text-base mb-2">الاستيراد السهل — إزاي يشتغل؟</h2>
        <ol className="list-decimal list-inside space-y-1">
          <li>
            نزّل القالب وعبّيه في Excel أو Google Sheets: <b>صف واحد لكل
            منتج</b> — الكود، اسم المنتج، السعر، الخصم، التصنيف، الألوان
            (مفصولة بـ«،» في خلية واحدة)، المقاسات، المخزون، الوصف.
          </li>
          <li>
            المخزون رقم واحد لكل التركيبات، أو بصيغة <b>M:20، L:15</b> لو
            كل مقاس له كمية مختلفة.
          </li>
          <li>
            أعمدة اختيارية لترشيح المقاس «مساعد المقاس»: <b>نوع القصة</b>{" "}
            (سليم/عادية/أوفرسايز)، <b>مطاطية القماش</b> (بدون/خفيفة/عالية)،
            و<b>قياسات المقاسات</b> بصيغة <b>M:50/42/70</b> (عرض
            الصدر/الوسط/الطول بالسم والقطعة مفرودة). سيبها فاضية لو مش
            عارفها — ومش هتمسح بيانات محفوظة قبل كده.
          </li>
          <li>
            الصور في ملف <b>ZIP</b>: فولدر باسم كود كل منتج وصوره جواه
            (<b>TS-BLK/1.jpg</b> — أول صورة هي الرئيسية)، أو صور مفردة باسم
            الكود (<b>TS-BLK-1.jpg</b>)، ولو عايز صورة للون معين سمّيها{" "}
            <b>TS-BLK-أسود-1.jpg</b>.
          </li>
          <li>
            ارفع الملفين واضغط «معاينة» — هتشوف تقرير كامل قبل أي تنفيذ:
            منتجات جديدة، تحديثات، منتجات من غير صور، صور يتيمة، وأخطاء
            الصفوف. وافق فيتنفذ، أو الغي ومفيش حاجة هتتكتب.
          </li>
          <li>
            <b>الكود هو مفتاح التحديث:</b> رفع نفس الكود تاني بيحدّث السعر
            والمخزون والوصف ويدمج الصور، من غير ما يعمل منتج مكرر. المخزون
            بيتسجل بالقيمة المكتوبة بالظبط (مش بيتجمع على القديم).
          </li>
          <li>
            التصنيفات والمقاسات والألوان اللي مش موجودة <b>بتتنشأ
            تلقائيًا</b> وبتظهر في تقرير المعاينة.
          </li>
        </ol>
        <Button
          type="button"
          onClick={() =>
            download(EASY_IMPORT_TEMPLATE, EASY_IMPORT_TEMPLATE_FILENAME)
          }
          className="mt-3 bg-neutral-800"
        >
          تنزيل قالب الإكسيل
        </Button>
      </div>

      <div className="flex flex-col gap-y-3 border rounded-md p-4">
        <label htmlFor="sheetFile" className="font-semibold">
          1) ملف الإكسيل (.xlsx أو .csv)
        </label>
        <input
          id="sheetFile"
          type="file"
          accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          onChange={(e) => {
            setSheetFile(e.target.files?.[0] ?? null);
            resetEasy();
          }}
          className="text-sm"
        />
        <label htmlFor="zipFile" className="font-semibold">
          2) ملف الصور ZIP (اختياري — المنتجات ممكن تستورد من غير صور)
        </label>
        <input
          id="zipFile"
          type="file"
          accept=".zip,application/zip"
          onChange={(e) => {
            setZipFile(e.target.files?.[0] ?? null);
            resetEasy();
          }}
          className="text-sm"
        />
        {(sheetFile || zipFile) && (
          <p className="text-sm text-gray-600">
            {sheetFile && <>الإكسيل: {sheetFile.name} </>}
            {zipFile && <>— الصور: {zipFile.name} ({formatMb(zipFile.size)})</>}
          </p>
        )}
        {status && <p className="text-sm text-blue-700">{status}</p>}
        <div className="flex gap-2">
          <Button
            type="button"
            disabled={isWorking || !sheetFile}
            onClick={runPreview}
            className="bg-neutral-800 w-fit px-8"
          >
            {isWorking ? "جاري العمل..." : "معاينة قبل التنفيذ"}
          </Button>
          {preview && (
            <Button
              type="button"
              disabled={isWorking}
              onClick={runCancel}
              className="bg-white text-neutral-800 border border-neutral-300 w-fit px-6"
            >
              إلغاء
            </Button>
          )}
        </div>
      </div>

      {preview && (
        <div className="mt-6 border rounded-md p-4 bg-amber-50 text-sm leading-7">
          <p className="font-bold text-base">
            تقرير المعاينة — لسه مفيش حاجة اتنفذت
          </p>
          <p>
            هيتنشأ <b>{preview.newCount}</b> منتج جديد، وهيتحدث{" "}
            <b>{preview.updateCount}</b> منتج موجود.
          </p>
          {preview.autoCategories.length > 0 && (
            <p>تصنيفات هتتنشأ تلقائيًا: {preview.autoCategories.join("، ")}</p>
          )}
          {preview.autoSizes.length > 0 && (
            <p>مقاسات هتتنشأ تلقائيًا: {preview.autoSizes.join("، ")}</p>
          )}
          {preview.autoColors.length > 0 && (
            <p>ألوان من أسماء الصور هتتضاف: {preview.autoColors.join("، ")}</p>
          )}
          {preview.withoutImages.length > 0 && (
            <p className="text-amber-800">
              منتجات جديدة من غير صور ({preview.withoutImages.length}):{" "}
              {preview.withoutImages.join("، ")}
            </p>
          )}
          {preview.orphanCount > 0 && (
            <p className="text-amber-800">
              صور في الـZIP ملقتش منتج ({preview.orphanCount}):{" "}
              {preview.orphans.join("، ")}
            </p>
          )}
          {preview.overCap.length > 0 && (
            <p className="text-amber-800">
              صور زيادة عن حد 12 صورة للمنتج هتتخطى:{" "}
              {preview.overCap.join("، ")}
            </p>
          )}
          {preview.oversizedImages.length > 0 && (
            <p className="text-amber-800">
              صور أكبر من الحد هتتخطى: {preview.oversizedImages.join("، ")}
            </p>
          )}
          {preview.duplicateTitleWarnings.map((warning, i) => (
            <p key={i} className="text-amber-800">
              ⚠️ {warning}
            </p>
          ))}

          <div className="border rounded-md mt-3 overflow-hidden bg-white">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-gray-50 text-gray-600">
                  <th className="p-2 text-start font-medium">الكود</th>
                  <th className="p-2 text-start font-medium">المنتج</th>
                  <th className="p-2 text-start font-medium">الإجراء</th>
                  <th className="p-2 text-start font-medium">تركيبات</th>
                  <th className="p-2 text-start font-medium">صور</th>
                </tr>
              </thead>
              <tbody>
                {preview.products.map((p) => (
                  <tr key={p.code} className="border-b">
                    <td className="p-2" dir="ltr">
                      {p.code}
                    </td>
                    <td className="p-2">{p.name}</td>
                    <td className="p-2">
                      {p.action === "create" ? "جديد" : "تحديث"}
                    </td>
                    <td className="p-2">{p.variants}</td>
                    <td className="p-2">{p.images}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {errorTable(preview.rowErrors)}

          <Button
            type="button"
            disabled={
              isWorking || preview.newCount + preview.updateCount === 0
            }
            onClick={() => runCommit(0)}
            className="bg-green-600 w-fit px-8 mt-4"
          >
            {isWorking ? "جاري التنفيذ..." : "تأكيد وتنفيذ الاستيراد"}
          </Button>
          {resumeOffset !== null && !isWorking && (
            <Button
              type="button"
              onClick={() => runCommit(resumeOffset)}
              className="bg-amber-600 w-fit px-8 mt-4 ms-2"
            >
              كمّل الاستيراد من منتج {resumeOffset + 1}
            </Button>
          )}
          {(preview.chunks ?? 1) > 1 && (
            <p className="text-sm text-gray-600 mt-2">
              الاستيراد هيتنفذ على {preview.chunks} دفعات (
              {preview.chunkSize} منتج في الدفعة) مع إظهار التقدم، ولو وقف
              في النص تقدر تكمل من مكان ما وقف من غير تكرار.
            </p>
          )}
          {(preview.totalProducts ?? 0) > preview.products.length && (
            <p className="text-sm text-gray-600 mt-2">
              الجدول بيعرض أول {preview.products.length} منتج من{" "}
              {preview.totalProducts}.
            </p>
          )}
        </div>
      )}

      {easyResult && (
        <div className="mt-6">
          <div className="border rounded-md p-4 bg-green-50 text-sm">
            <p className="font-bold">
              النتيجة: {easyResult.created} منتج جديد، {easyResult.updated}{" "}
              تحديث، {easyResult.uploadedImages} صورة اترفعت
              {easyResult.failures.length > 0 &&
                ` — وُجدت مشاكل في ${easyResult.failures.length} صف`}
            </p>
          </div>
          {errorTable(easyResult.failures)}
        </div>
      )}

      <details className="mt-10 border rounded-md p-4">
        <summary className="font-bold cursor-pointer">
          الاستيراد القديم بـCSV (صف لكل تركيبة) — للتوافق فقط
        </summary>
        <div className="mt-3 text-sm leading-7 text-gray-700">
          <p>
            الطريقة القديمة: كل صف = تركيبة لون × مقاس، وروابط الصور لازم
            تكون من مخزن المتجر، والمقاسات لازم تكون موجودة قبل كده. الاستيراد
            السهل اللي فوق بيغني عنها في أغلب الحالات.
          </p>
          <Button
            type="button"
            onClick={() => download(CSV_TEMPLATE, CSV_TEMPLATE_FILENAME)}
            className="mt-2 bg-neutral-800"
          >
            تنزيل قالب CSV القديم
          </Button>
          <form
            onSubmit={onLegacySubmit}
            className="flex flex-col gap-y-3 mt-4"
          >
            <label htmlFor="csvFile" className="font-semibold">
              اختر ملف CSV بعد تعبئته
            </label>
            <input
              ref={legacyInputRef}
              id="csvFile"
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => setLegacyFile(e.target.files?.[0] ?? null)}
              className="text-sm"
            />
            <Button
              type="submit"
              disabled={legacyLoading || !legacyFile}
              className="bg-green-600 w-fit px-8"
            >
              {legacyLoading ? "جاري الاستيراد..." : "بدء الاستيراد القديم"}
            </Button>
          </form>
          {legacyResult && (
            <div className="mt-4">
              <p className="font-bold">
                تم استيراد {legacyResult.importedProducts} منتج (
                {legacyResult.importedRows} تركيبة)
              </p>
              {errorTable(legacyResult.failedRows)}
            </div>
          )}
        </div>
      </details>
    </div>
  );
};

export default ImportProductsPage;
