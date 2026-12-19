import { db } from "@/lib/db";
import { awsS3BucketName, s3Client } from "@/lib/s3";
import { DeleteObjectCommand } from "@aws-sdk/client-s3";
import { NextResponse } from "next/server";
import { PutObjectCommand } from "@aws-sdk/client-s3";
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

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  // NOTE (Phase 4): this GET intentionally stays public — the storefront
  // gallery (components/gallery/card-item.tsx) reads a billboard through
  // it. Only the mutating methods below are admin-guarded.
  try {


    const billboard = await db.billboard.findUnique({
      where: {
        id,
      },
    });

    if (!billboard) {
      return NextResponse.json(
        { error: "البانر غير موجود" },
        { status: 404 }
      );
    }
    return NextResponse.json(billboard);
  } catch (error) {
    return NextResponse.json({ error: "Error getting billboard" }, { status: 500 });
  }
}

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  // Phase 4: editing billboards is admin-only (publicMetadata check).
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  try {
    const formData = await req.formData();

    const file: File | null = formData.get("file") as File;
    const input = parseHeroSlideInput(formData.get("billboard") as string);
    const title = input.billboard;

    let fileName: string | undefined;

    if (file && file instanceof File && file.name) {
      const imageName = file.name;
      const buffer = Buffer.from(await file.arrayBuffer());
      fileName = await uploadFileToS3(buffer, imageName);
    }

    if (!title || title.length < 3) {
      return NextResponse.json(
        { error: "Missing required fields." },
        { status: 400 }
      );
    }

    const updateData: any = {
      billboard: title,
      subtitle: input.subtitle,
      ctaLabel: input.ctaLabel,
      ctaHref: input.ctaHref,
      sortOrder: input.sortOrder,
      enabled: input.enabled,
      showInHero: input.showInHero,
    };
    if (fileName) updateData.imageURL = fileName;
    else if (isValidStoredImagePath(input.existingImageURL)) updateData.imageURL = input.existingImageURL;
    const product = await db.billboard.update({
      where: {
        id: id,
      },
      data: updateData,
    });

    revalidateCatalog();
    return NextResponse.json({ product, msg: "Successful edit billboard" });
  } catch (error) {
    return NextResponse.json({ error: "Error ediiting billboard" }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  // Phase 4: deleting billboards is admin-only (publicMetadata check).
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  try {
    const billboard = await db.billboard.findUnique({
      where: {
        id,
      },
    });

    const imageKey = billboard?.imageURL;

    const task = await db.billboard.delete({
      where: {
        id,
      },
    });

    const bucketName = awsS3BucketName();

    const s3Key = imageKey;

    const deleteCommand = new DeleteObjectCommand({
      Bucket: bucketName,
      Key: s3Key,
    });
    await s3Client.send(deleteCommand);

    revalidateCatalog();
    return NextResponse.json(task);
  } catch (error) {
    return NextResponse.json({ error: "Error deleting billboard" }, { status: 500 });
  }
}
