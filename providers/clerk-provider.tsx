"use client";

// Perf phase 1: the Arabic localization bundle (~92KB source)
// loads lazily instead of shipping in the initial JS.
// Perf phase 3: this whole module sits behind the ClerkGate's
// dynamic import (providers/clerk-gate.tsx) — @clerk/nextjs only
// downloads for signed-in hints and auth/account/admin/checkout
// routes. Guests never fetch it. Because the gate already decided
// Clerk is needed before importing this file, localization loads
// immediately here (the phase-1 idle path for guests is gone:
// guests no longer mount Clerk at all).

import { ClerkProvider, useAuth, useUser } from "@clerk/nextjs";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { AuthState } from "@/lib/clerk-gate";

type Localization = Parameters<typeof ClerkProvider>[0]["localization"];

export function DeferredClerkProvider({ children }: { children: ReactNode }) {
  const [localization, setLocalization] = useState<Localization>(undefined);

  useEffect(() => {
    if (localization) return;
    let cancelled = false;
    import("@clerk/localizations")
      .then((mod) => {
        if (!cancelled) setLocalization(mod.arSA);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [localization]);

  return (
    <ClerkProvider
      localization={localization}
      afterSignOutUrl="/"
      appearance={{
        variables: { colorPrimary: "#35B26F" },
      }}
    >
      {children}
    </ClerkProvider>
  );
}

// Perf phase 3 bridge: the single place that reads Clerk hooks.
// It reports the small AuthState shape through the gate's context
// so navbar/drawer/bottom-nav/sync/checkout components never
// import @clerk/nextjs themselves.
function AuthStateBridge({
  onState,
}: {
  onState: (state: AuthState) => void;
}) {
  const { isLoaded, isSignedIn, user } = useUser();
  const { getToken } = useAuth();
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;

  const userId = user?.id ?? null;
  const isAdmin = user?.publicMetadata?.isAdmin === true;

  useEffect(() => {
    onState({
      status: isLoaded ? "ready" : "loading",
      isLoaded,
      isSignedIn: Boolean(isSignedIn),
      userId,
      isAdmin,
      getToken: (options) =>
        getTokenRef.current(options).catch(() => null),
    });
  }, [isLoaded, isSignedIn, userId, isAdmin, onState]);

  return null;
}

export function ClerkShell({
  onState,
  children,
}: {
  onState: (state: AuthState) => void;
  children: ReactNode;
}) {
  return (
    <DeferredClerkProvider>
      <AuthStateBridge onState={onState} />
      {children}
    </DeferredClerkProvider>
  );
}
