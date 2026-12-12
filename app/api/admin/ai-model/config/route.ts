import { NextResponse } from "next/server";

import { requireAdmin } from "@/lib/admin";
import { isFashnConfigured } from "@/lib/fashn";

// AI model-photo phase: lets the admin panel show setup guidance
// instead of a dead button when FASHN_API_KEY is missing. Returns a
// boolean only — never the key.
export async function GET() {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;
  return NextResponse.json({ configured: isFashnConfigured() });
}
