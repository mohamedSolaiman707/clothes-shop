import { db } from "@/lib/db";
import { NextResponse } from "next/server";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ productId: string }> }
) {
  const { productId } = await params;

  try {
    const sizes = await db.productSize.findMany({
      where: {
        productId: productId,
      },
      include: {
        size: true,
      },
    });

    const sizeData = sizes.map((productSize) => ({
      id: productSize.sizeId,
      name: productSize.size.name,
    }));

    return NextResponse.json(sizeData);
  } catch (error) {
    console.error("Error fetching sizes for category:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
