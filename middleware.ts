import { clerkMiddleware } from "@clerk/nextjs/server";

// Clerk phases: v4 -> v6 (clerkMiddleware replaces authMiddleware),
// then Next 15 + Clerk Core 3 phase (@clerk/nextjs v7):
// clerkMiddleware replaces the removed authMiddleware. No route
// protection is configured here on purpose — every route stays public,
// exactly as the old `publicRoutes: ["/:path*"]` did. Authorization is
// enforced where it always was: lib/admin.ts guards on admin API
// routes, and session reads in checkout / my-orders. The middleware
// only makes the Clerk session available to those server helpers.
export default clerkMiddleware();

export const config = {
  matcher: [
    // Skip Next.js internals and static files, unless found in search params
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // Always run for API routes
    "/(api|trpc)(.*)",
  ],
};
