// Order-tracking phase: secret tracking-link tokens. SERVER ONLY —
// never import this from a client component (it reads server secrets).
//
// A tracking token is an HMAC-SHA256 signature over the order number:
//   <base64url(orderNumber)>.<base64url(signature)>
// Nothing is stored in the database (no schema change) and the token
// cannot be forged or guessed without the secret, so whoever holds the
// link can see that one order's status — exactly like courier tracking
// links. The payload shown behind it carries no personal data anyway
// (see lib/tracking.ts).
//
// Secret: ORDER_TRACKING_SECRET when set, otherwise the existing
// CLERK_SECRET_KEY, so the feature works with zero extra setup. Setting
// a dedicated ORDER_TRACKING_SECRET later only invalidates links issued
// before the change (the order-number + phone form always still works).

import { createHmac, timingSafeEqual } from "crypto";

const TOKEN_CONTEXT = "zayy-order-tracking-v1:";

function trackingSecret(): string | null {
  const secret =
    process.env.ORDER_TRACKING_SECRET || process.env.CLERK_SECRET_KEY;
  return secret && secret.length >= 16 ? secret : null;
}

function sign(orderNumber: string, secret: string): Buffer {
  return createHmac("sha256", secret)
    .update(`${TOKEN_CONTEXT}${orderNumber}`)
    .digest();
}

/** Returns the token for an order, or null when no secret is configured. */
export function createTrackingToken(orderNumber: string): string | null {
  const secret = trackingSecret();
  if (!secret || !orderNumber) return null;
  const payload = Buffer.from(orderNumber, "utf8").toString("base64url");
  const signature = sign(orderNumber, secret).toString("base64url");
  return `${payload}.${signature}`;
}

/**
 * Verifies a token and returns its order number, or null for anything
 * malformed, tampered with, or signed with a different secret.
 * Comparison is timing-safe.
 */
export function verifyTrackingToken(token: unknown): string | null {
  const secret = trackingSecret();
  if (!secret || typeof token !== "string") return null;

  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, signature] = parts;
  if (!payload || !signature) return null;

  let orderNumber: string;
  let providedSignature: Buffer;
  try {
    orderNumber = Buffer.from(payload, "base64url").toString("utf8");
    providedSignature = Buffer.from(signature, "base64url");
  } catch {
    return null;
  }
  if (!orderNumber || orderNumber.length > 64) return null;

  const expectedSignature = sign(orderNumber, secret);
  if (providedSignature.length !== expectedSignature.length) return null;
  // Uint8Array views: Buffer's ArrayBufferLike typing is rejected by
  // timingSafeEqual's ArrayBufferView parameter in this @types/node.
  if (
    !timingSafeEqual(
      new Uint8Array(providedSignature),
      new Uint8Array(expectedSignature)
    )
  )
    return null;

  return orderNumber;
}
