import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import {
  normalizeDeliveryDetails,
  validateDeliveryDetails,
  type DeliveryDetails,
} from "@/lib/delivery-details";

// Saved-address phase: the signed-in customer's saved delivery details
// («بياناتي») — one primary address per account, used to prefill
// checkout. Guests keep the same details in browser localStorage
// (hooks/use-delivery-details.tsx) and migrate them here on sign-in.
//
// Security contract (AGENTS.md rules 2-3): every handler requires a
// Clerk session (401 JSON for guests), the row is always keyed by the
// session's userId (never a client-sent id), and the server
// re-validates with the exact checkout rules before storing anything.
//
// MongoDB note (favorites-bug lesson): upsert on the @unique userId
// only — no createMany/skipDuplicates or other operations Prisma
// doesn't support on MongoDB.

// NOTE: the generated Prisma client in this environment predates the
// CustomerProfile model (prisma generate runs on Mo's machine as part
// of the merge steps), so the delegate is accessed through this
// minimal typed view instead of `db.customerProfile` directly — same
// pattern as app/api/favorites. Runtime behavior is identical once
// the client is regenerated; the shapes below mirror schema.prisma.
interface CustomerProfileRow extends DeliveryDetails {
  id: string;
  userId: string;
  createdAt: Date;
  updatedAt: Date;
}

interface CustomerProfileDelegate {
  findUnique: (args: unknown) => Promise<CustomerProfileRow | null>;
  upsert: (args: unknown) => Promise<CustomerProfileRow>;
}

const profiles = (
  db as unknown as { customerProfile: CustomerProfileDelegate }
).customerProfile;

async function requireUserId(): Promise<string | null> {
  try {
    return (await auth())?.userId ?? null;
  } catch {
    return null;
  }
}

function unauthorized() {
  return NextResponse.json(
    { error: "سجّل دخولك عشان توصل لبياناتك." },
    { status: 401 }
  );
}

function toPublicProfile(row: CustomerProfileRow | null): DeliveryDetails | null {
  if (!row) return null;
  return {
    name: row.name,
    phone: row.phone,
    governorate: row.governorate,
    address: row.address,
  };
}

// GET → { profile: DeliveryDetails | null }
export async function GET() {
  const userId = await requireUserId();
  if (!userId) return unauthorized();

  try {
    const row = await profiles.findUnique({ where: { userId } });
    return NextResponse.json({ profile: toPublicProfile(row) });
  } catch (error) {
    console.error("[PROFILE_GET]", error);
    return NextResponse.json(
      { error: "حصلت مشكلة واحنا بنجيب بياناتك. حاول مرة أخرى." },
      { status: 500 }
    );
  }
}

// PUT { name, phone, governorate, address } → upsert my details,
// returns { profile: DeliveryDetails }.
export async function PUT(req: Request) {
  const userId = await requireUserId();
  if (!userId) return unauthorized();

  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "بيانات غير صالحة. حدّث الصفحة وحاول مرة أخرى." },
      { status: 400 }
    );
  }

  const details = normalizeDeliveryDetails(body ?? {});
  const fieldErrors = validateDeliveryDetails(details);
  if (Object.keys(fieldErrors).length > 0) {
    return NextResponse.json(
      { error: "راجع البيانات المظللة وحاول مرة أخرى.", fieldErrors },
      { status: 400 }
    );
  }

  try {
    const row = await profiles.upsert({
      where: { userId },
      create: { userId, ...details },
      update: { ...details },
    });
    return NextResponse.json({ profile: toPublicProfile(row) });
  } catch (error) {
    console.error("[PROFILE_PUT]", error);
    return NextResponse.json(
      { error: "حصلت مشكلة واحنا بنحفظ بياناتك. حاول مرة أخرى." },
      { status: 500 }
    );
  }
}
