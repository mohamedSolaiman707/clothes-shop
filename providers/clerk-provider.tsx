"use client";

// Perf phase 1: Clerk stays mounted (global hooks in navbar/drawer/
// bottom-nav/sync components need it, and auth/admin must keep
// working), but the Arabic localization bundle (~92KB source) no
// longer ships in the initial HTML/JS for every guest. It loads
// lazily: immediately on auth/admin/account routes or when a
// signed-in hint cookie exists, otherwise on idle after first
// paint. Until it lands Clerk UI falls back to English — only
// visible if a guest opens auth UI in the first moments, and the
// sign-in route itself triggers the immediate load.

import { ClerkProvider } from "@clerk/nextjs";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

type Localization = Parameters<typeof ClerkProvider>[0]["localization"];

const AUTH_PREFIXES = [
  "/sign-in",
  "/sign-up",
  "/admin",
  "/profile",
  "/my-orders",
  "/checkout",
];

function needsLocalizationNow(pathname: string): boolean {
  if (AUTH_PREFIXES.some((p) => pathname.startsWith(p))) return true;
  // Clerk's readable hint cookie: >0 means a session existed.
  return /(?:^|;\s*)__client_uat=([1-9]\d*)/.test(document.cookie);
}

export function DeferredClerkProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "/";
  const [localization, setLocalization] = useState<Localization>(undefined);

  useEffect(() => {
    if (localization) return;
    let cancelled = false;
    const load = () => {
      import("@clerk/localizations").then((mod) => {
        if (!cancelled) setLocalization(mod.arSA);
      }).catch(() => {});
    };
    if (needsLocalizationNow(pathname)) {
      load();
      return () => { cancelled = true; };
    }
    const idle = window.requestIdleCallback
      ? window.requestIdleCallback(load, { timeout: 4000 })
      : window.setTimeout(load, 2500);
    return () => {
      cancelled = true;
      if (window.cancelIdleCallback && typeof idle === "number") {
        window.cancelIdleCallback(idle);
      }
    };
  }, [pathname, localization]);

  return (
    <ClerkProvider localization={localization} afterSignOutUrl="/">
      {children}
    </ClerkProvider>
  );
}
