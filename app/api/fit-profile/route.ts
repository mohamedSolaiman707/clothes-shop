import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { validateFitProfile, type FitProfile } from "@/lib/fit-engine";
import { toInputJson } from "@/lib/prisma-json";

// Fit Engine phase: the signed-in customer's saved fit profile
// («مساعد المقاس») — one per account, used to auto-recommend sizes on
// every product page. Guests keep the same profile in localStorage
// (hooks/use-fit-profile) and migrate it here on sign-in.
//
// Privacy contract: body data is OPTIONAL and fully deletable —
// DELETE removes the row, nothing is kept. Every handler requires a
// Clerk session, the row is keyed by the session's userId (never a
// client-sent id), and the server re-validates with the exact
// lib/fit-engine rules before storing anything.
//
// NOTE: the generated Prisma client in the build VM is a stub that
// predates the FitProfile model (prisma generate runs on Mo's machine
// in the merge steps), so the delegate is accessed through this
// minimal typed view — same pattern as app/api/profile. The Json
// write goes through toInputJson() (lib/prisma-json.ts) so the real
// generated client accepts it at build time.

interface FitProfileRow {
  id: string;
  userId: string;
  profile: unknown;
  createdAt: Date;
  updatedAt: Date;
}

interface FitProfileDelegate {
  findUnique: (args: unknown) => Promise<FitProfileRow | null>;
  upsert: (args: unknown) => Promise<FitProfileRow>;
  deleteMany: (args: unknown) => Promise<{ count: number }>;
}

const fitProfiles = (
  db as unknown as { fitProfile: FitProfileDelegate }
).fitProfile;

async function requireUserId(): Promise<string | null> {
  try {
    return (await auth())?.userId ?? null;
  } catch {
    return null;
  }
}

function unauthorized() {
  return NextResponse.json(
    { error: "تسجيل الدخول مطلوب للوصول لبيانات المقاس." },
    { status: 401 }
  );
}

function toPublicProfile(row: FitProfileRow | null): FitProfile | null {
  if (!row) return null;
  const checked = validateFitProfile(row.profile);
  return checked.ok ? checked.profile : null;
}

// GET → { profile: FitProfile | null }
export async function GET() {
  const userId = await requireUserId();
  if (!userId) return unauthorized();

  try {
    const row = await fitProfiles.findUnique({ where: { userId } });
    return NextResponse.json({ profile: toPublicProfile(row) });
  } catch (error) {
    console.error("[FIT_PROFILE_GET]", error);
    return NextResponse.json(
      { error: "حصلت مشكلة واحنا بنجيب بيانات مقاسك. حاول مرة أخرى." },
      { status: 500 }
    );
  }
}

// PUT { mode, ... } → validate + upsert my fit profile.
export async function PUT(req: Request) {
  const userId = await requireUserId();
  if (!userId) return unauthorized();

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "بيانات غير صالحة. حدّث الصفحة وحاول مرة أخرى." },
      { status: 400 }
    );
  }

  const checked = validateFitProfile(body);
  if (!checked.ok) {
    return NextResponse.json(
      {
        error: "راجع البيانات المظللة وحاول مرة أخرى.",
        fieldErrors: checked.fieldErrors,
      },
      { status: 400 }
    );
  }

  try {
    const row = await fitProfiles.upsert({
      where: { userId },
      create: { userId, profile: toInputJson(checked.profile) },
      update: { profile: toInputJson(checked.profile) },
    });
    return NextResponse.json({ profile: toPublicProfile(row) });
  } catch (error) {
    console.error("[FIT_PROFILE_PUT]", error);
    return NextResponse.json(
      { error: "حصلت مشكلة واحنا بنحفظ بيانات مقاسك. حاول مرة أخرى." },
      { status: 500 }
    );
  }
}

// DELETE → remove my fit profile entirely (privacy: nothing kept).
export async function DELETE() {
  const userId = await requireUserId();
  if (!userId) return unauthorized();

  try {
    await fitProfiles.deleteMany({ where: { userId } });
    return NextResponse.json({ profile: null });
  } catch (error) {
    console.error("[FIT_PROFILE_DELETE]", error);
    return NextResponse.json(
      { error: "حصلت مشكلة واحنا بنمسح بيانات مقاسك. حاول مرة أخرى." },
      { status: 500 }
    );
  }
}
