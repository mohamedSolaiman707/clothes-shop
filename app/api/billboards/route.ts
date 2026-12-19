import { db } from "@/lib/db";
import { awsS3BucketName, s3Client } from "@/lib/s3";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { revalidateCatalog } from "@/lib/revalidate-catalog";
import { parseHeroSlideInput } from "@/lib/hero-carousel";
import { isValidStoredImagePath } from "@/lib/images";

async function uploadFileToS3(file: any, fileName: any) {
  const fileBuffer = file;

  const randomSuffix = Math.random().toString(36).substring(7);

  const params = {
    Bucket: awsS3BucketName(),
    Key: `billboards/${fileName}-${randomSuffix}`,
    Body: fileBuffer,
    ContentType: "image/jpg",
  };

  const command = new PutObjectCommand(params);
  await s3Client.send(command);

  return `billboards/${fileName}-${randomSuffix}`;
}

export async function POST(req: Request) {
  // Phase 4: creating billboards is admin-only (publicMetadata check).
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  try {
    const formData = await req.formData();
    const file: File | null = formData.get("file") as File;
    const input = parseHeroSlideInput(formData.get("billboard") as string);
    const title = input.billboard;
    let fileName = isValidStoredImagePath(input.existingImageURL) ? input.existingImageURL : "";
    if (file && file instanceof File && file.name && file.size > 0) {
      const buffer = Buffer.from(await file.arrayBuffer());
      fileName = await uploadFileToS3(buffer, file.name);
    }
    if (!fileName) {
      return NextResponse.json({ error: "الصورة مطلوبة" }, { status: 400 });
    }
    if (!title || title.length < 3) {
      return NextResponse.json(
        { error: "Missing required fields." },
        { status: 400 }
      );
    }

    const billboard = await db?.billboard.create({
      data: {
        billboard: title,
        imageURL: fileName,
        subtitle: input.subtitle,
        ctaLabel: input.ctaLabel,
        ctaHref: input.ctaHref,
        sortOrder: input.sortOrder,
        enabled: input.enabled,
        showInHero: input.showInHero,
      },
    });
    revalidateCatalog();
    return NextResponse.json({ msg: "Successful create billboard", billboard });
  } catch (error) {
    return NextResponse.json({ error: "Error uploading file" }, { status: 500 });
  }
}

export async function GET(req: Request) {
  try {
    const category = await db.billboard.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });
    return NextResponse.json(category);
  } catch (error) {
    return NextResponse.json({ error: "Error getting billboards." }, { status: 500 });
  }
}
