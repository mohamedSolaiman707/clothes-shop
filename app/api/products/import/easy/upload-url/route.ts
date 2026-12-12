import { PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { NextResponse } from "next/server";

import { requireAdmin } from "@/lib/admin";
import {
  EASY_IMPORT_MAX_ZIP_BYTES,
  EASY_IMPORT_TMP_PREFIX,
} from "@/lib/easy-import";
import { s3Client } from "@/lib/s3";

// Easy-import phase: presigned direct-to-S3 upload for the images ZIP.
//
// A ZIP for ~100 products is far beyond Vercel's ~4.5MB request-body
// limit, so the browser PUTs the ZIP straight to S3 with a short-lived
// signed URL (admin-only, one fixed tmp prefix, 15 minutes), and the
// preview/commit route reads it back from S3 server-side. The bucket
// needs a CORS rule allowing PUT from the store origin (documented in
// PHASE_EASY_IMPORT_REPORT.md); small ZIPs can still go through the
// API as multipart fallback from the admin page.

export async function POST(req: Request) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  try {
    const body = (await req.json().catch(() => ({}))) as { size?: unknown };
    const size = Number(body.size);
    if (!Number.isFinite(size) || size <= 0) {
      return NextResponse.json(
        { error: "حجم ملف الصور غير صالح" },
        { status: 400 }
      );
    }
    if (size > EASY_IMPORT_MAX_ZIP_BYTES) {
      return NextResponse.json(
        {
          error: `ملف الصور أكبر من الحد الأقصى (${Math.round(
            EASY_IMPORT_MAX_ZIP_BYTES / 1024 / 1024
          )} ميجا) — قسّم المنتجات على دفعتين`,
        },
        { status: 400 }
      );
    }

    const key = `${EASY_IMPORT_TMP_PREFIX}${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 10)}.zip`;
    const uploadUrl = await getSignedUrl(
      s3Client,
      new PutObjectCommand({
        Bucket: process.env.NEXT_PUBLIC_AWS_S3_BUCKET_NAME,
        Key: key,
        ContentType: "application/zip",
      }),
      { expiresIn: 15 * 60 }
    );

    return NextResponse.json({ uploadUrl, key });
  } catch (error) {
    console.error("[EASY_IMPORT_UPLOAD_URL]", error);
    return NextResponse.json(
      { error: "تعذر تجهيز رفع ملف الصور — راجع إعدادات التخزين" },
      { status: 500 }
    );
  }
}
