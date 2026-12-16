// Hardening phase: DB-backed fixed-window rate limits. One RateLimit
// row per (scope + hashed identifier); the window rolls in place.
//
// Atomicity (MongoDB, same discipline as the stock/coupon guards):
// counting is a single conditional updateMany —
//   where { key, windowStart: current, count: { lt: limit } }
//   data  { count: { increment: 1 } }
// so simultaneous requests can never both pass the limit. Window
// rollover is likewise conditional on the OLD windowStart, and row
// creation relies on the unique key (P2002 → retry as an increment).
//
// Identifiers (phone/IP) are SHA-256 hashed into the key — raw
// personal data is never stored in this collection.
//
// Degradation: if the RateLimit collection has not been pushed yet,
// the check fails OPEN with a structured log (the store keeps taking
// orders; `prisma db push` is a required merge step). Server-only.

import { createHash } from "crypto";

import { db } from "@/lib/db";
import {
  RATE_LIMITS,
  rateLimitWindowStart,
  type RateLimitScope,
} from "@/lib/hardening";

interface RateLimitDelegate {
  findUnique: (args: unknown) => Promise<{
    key: string;
    count: number;
    windowStart: Date;
  } | null>;
  create: (args: unknown) => Promise<unknown>;
  updateMany: (args: unknown) => Promise<{ count: number }>;
}

// The generated Prisma client in this environment predates the
// RateLimit model (prisma generate runs on Mo's machine as part of
// the merge steps), so the delegate is accessed through this minimal
// typed view — same pattern as the favorites route.
const rateLimits = (db as unknown as { rateLimit: RateLimitDelegate })
  .rateLimit;

/** Client IP from proxy headers (Vercel sets x-forwarded-for). */
export function clientIpFromRequest(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return req.headers.get("x-real-ip")?.trim() || "unknown";
}

function rateLimitKey(scope: RateLimitScope, identifier: string): string {
  const hash = createHash("sha256").update(identifier).digest("hex");
  return `${scope}:${hash.slice(0, 32)}`;
}

/**
 * Count one hit for (scope, identifier). Returns true when allowed,
 * false when the limit for the current window is already reached.
 */
export async function checkRateLimit(
  scope: RateLimitScope,
  identifier: string,
  now: Date = new Date()
): Promise<boolean> {
  const { limit, windowMs } = RATE_LIMITS[scope];
  const key = rateLimitKey(scope, identifier || "unknown");
  const windowStart = rateLimitWindowStart(now, windowMs);

  try {
    for (let attempt = 0; attempt < 3; attempt++) {
      const existing = await rateLimits.findUnique({ where: { key } });

      if (!existing) {
        try {
          await rateLimits.create({
            data: { key, count: 1, windowStart },
          });
          return true;
        } catch (error) {
          // Lost the create race — loop and count as an increment.
          if ((error as { code?: string })?.code === "P2002") continue;
          throw error;
        }
      }

      const existingWindow = new Date(existing.windowStart).getTime();
      if (existingWindow < windowStart.getTime()) {
        // Roll the window: conditional on the old windowStart so only
        // one racing request resets the counter.
        const rolled = await rateLimits.updateMany({
          where: { key, windowStart: existing.windowStart },
          data: { count: 1, windowStart },
        });
        if (rolled.count === 1) return true;
        continue;
      }

      const counted = await rateLimits.updateMany({
        where: { key, windowStart: existing.windowStart, count: { lt: limit } },
        data: { count: { increment: 1 } },
      });
      return counted.count === 1;
    }
    // Repeated race losses: treat as limited rather than looping.
    return false;
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "rate_limit_check_failed_open",
        scope,
        error: error instanceof Error ? error.message : String(error),
      })
    );
    return true;
  }
}

export const RATE_LIMIT_MESSAGE =
  "محاولات كتير في وقت قصير. استنى شوية وحاول مرة أخرى، أو كلمنا واتساب وهنساعدك.";
