import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { voteReviewHelpful } from "@/lib/reviews-server";

// Reviews phase: «مفيد» vote — once per visitor. The visitor id lives
// in an httpOnly cookie set here on first vote; only its hash is
// stored (lib/reviews-server.ts), and the unique constraint makes a
// second vote a no-op even if localStorage is cleared.
const VOTER_COOKIE = "zayy_voter";

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const cookieStore = await cookies();
  const existing = cookieStore.get(VOTER_COOKIE)?.value ?? null;
  try {
    const result = await voteReviewHelpful(id, existing);
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status }
      );
    }
    const response = NextResponse.json({
      helpfulCount: result.helpfulCount,
      alreadyVoted: result.alreadyVoted,
    });
    if (result.setCookieValue) {
      response.cookies.set(VOTER_COOKIE, result.setCookieValue, {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 24 * 365,
      });
    }
    return response;
  } catch (error) {
    console.error("Helpful vote failed:", error);
    return NextResponse.json(
      { error: "حصلت مشكلة، حاول تاني." },
      { status: 500 }
    );
  }
}
