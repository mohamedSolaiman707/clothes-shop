// Perf phase 3 (JS diet): Clerk's JS (the @clerk/nextjs bundle
// plus the clerk-js script it injects) used to load for every
// guest on every page, although guests only need sign-in/up
// links. The gate mounts Clerk only when it can matter:
//   - auth/account/admin/checkout routes, or
//   - a signed-in hint cookie (__client_uat > 0, Clerk's own
//     readable hint — same signal perf phase 1 used for the
//     Arabic localization).
// Everyone else browses as a guest with zero Clerk JS. If the
// hint cookie is missing but a session exists, the shopper sees
// guest links until they open an account/auth/checkout route,
// where Clerk mounts and recognizes the session — no access is
// lost, only the header state waits for that route.

export const CLERK_ROUTE_PREFIXES = [
  "/sign-in",
  "/sign-up",
  "/admin",
  "/profile",
  "/my-orders",
  "/checkout",
] as const;

export function hasSessionHint(cookieString: string): boolean {
  return /(?:^|;\s*)__client_uat=([1-9]\d*)/.test(cookieString);
}

export function needsClerk(pathname: string, cookieString: string): boolean {
  if (CLERK_ROUTE_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return true;
  }
  return hasSessionHint(cookieString);
}

// The auth state storefront components actually consume. Before
// phase 3 each of them called Clerk's useUser() directly, which
// forced Clerk into the initial bundle; now one bridge inside
// ClerkProvider reports this shape through plain React context
// (providers/clerk-gate.tsx), and guests get the settled guest
// state (isLoaded true, signed out) without Clerk loading at all.
export type AuthState = {
  /** "unknown" until the gate decides on the client; "guest" when
   *  Clerk will not load; "loading" while Clerk mounts; "ready"
   *  once Clerk reported the real session state. */
  status: "unknown" | "guest" | "loading" | "ready";
  isLoaded: boolean;
  isSignedIn: boolean;
  userId: string | null;
  isAdmin: boolean;
  getToken: (options?: { skipCache?: boolean }) => Promise<string | null>;
};

export const UNKNOWN_AUTH_STATE: AuthState = {
  status: "unknown",
  isLoaded: false,
  isSignedIn: false,
  userId: null,
  isAdmin: false,
  getToken: async () => null,
};

export const GUEST_AUTH_STATE: AuthState = {
  status: "guest",
  isLoaded: true,
  isSignedIn: false,
  userId: null,
  isAdmin: false,
  getToken: async () => null,
};
