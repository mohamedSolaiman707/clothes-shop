import { DeleteObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";

import { s3Client } from "./s3";

// Creative-display phase: shared S3 upload for the NEW admin routes
// (manual angle frames, product video, editorial images), following the
// existing conventions — same bucket env var, keys under products/,
// stored value is the "/products/…" path resolved by resolveImageUrl.
// The older product/billboard upload helpers keep their own inline
// copies and are deliberately untouched. Server-only: never import
// from a client component.

/**
 * Upload a buffer under products/<folder>/ with a random suffix and the
 * REAL content type (validated by lib/creative-display.ts), returning
 * the stored path ("/products/<folder>/<name>-<suffix>.<ext>").
 */
export async function uploadCreativeFileToS3(options: {
  buffer: Buffer;
  folder: string;
  baseName: string;
  extension: string;
  contentType: string;
}): Promise<string> {
  const safeBase =
    options.baseName
      .replace(/\.[^.]*$/, "")
      .replace(/[^a-zA-Z0-9-_]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "file";
  const randomSuffix = Math.random().toString(36).substring(2, 10);
  const key = `products/${options.folder}/${safeBase}-${randomSuffix}.${options.extension}`;
  await s3Client.send(
    new PutObjectCommand({
      Bucket: process.env.NEXT_PUBLIC_AWS_S3_BUCKET_NAME,
      Key: key,
      Body: options.buffer,
      ContentType: options.contentType,
    })
  );
  return `/${key}`;
}

/**
 * Best-effort delete of one of OUR stored objects (video replace/remove,
 * product delete). Only "/products/…" paths are ever deleted, so a
 * tampered/legacy external URL can never point the delete elsewhere.
 * Failures are logged, never thrown — the DB update is the truth.
 */
export async function deleteStoredObjectBestEffort(
  storedPath: string | null | undefined
): Promise<void> {
  if (!storedPath || !storedPath.startsWith("/products/")) return;
  if (storedPath.includes("..")) return;
  try {
    await s3Client.send(
      new DeleteObjectCommand({
        Bucket: process.env.NEXT_PUBLIC_AWS_S3_BUCKET_NAME,
        Key: storedPath.slice(1),
      })
    );
  } catch (error) {
    console.error("[S3_DELETE_BEST_EFFORT]", storedPath, error);
  }
}
