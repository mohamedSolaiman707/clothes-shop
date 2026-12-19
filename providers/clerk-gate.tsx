"use client";

// Perf phase 3 (JS diet): see lib/clerk-gate.ts for the rule.
// This gate is the only thing in the root layout; @clerk/nextjs
// itself sits behind a dynamic import and downloads only when
// needsClerk() says so (signed-in hint or auth/account/admin/
// checkout route). Components read auth state from useAuthState()
// instead of Clerk hooks, so nothing else pulls Clerk into the
// initial bundle.
//
// Note: when Clerk mounts, the provider wraps the existing tree
// and React remounts it once. That happens within the first
// moments after paint (before a shopper can type anything), only
// for signed-in/account visitors — guests never remount. Cart and
// favorites live in persisted zustand stores, so they survive it.

import { usePathname } from "next/navigation";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ComponentType,
  type ReactNode,
} from "react";
import {
  GUEST_AUTH_STATE,
  UNKNOWN_AUTH_STATE,
  needsClerk,
  type AuthState,
} from "@/lib/clerk-gate";

const AuthStateContext = createContext<AuthState>(UNKNOWN_AUTH_STATE);

export function useAuthState(): AuthState {
  return useContext(AuthStateContext);
}

type ClerkShellProps = {
  onState: (state: AuthState) => void;
  children: ReactNode;
};

export function ClerkGate({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "/";
  const [state, setState] = useState<AuthState>(UNKNOWN_AUTH_STATE);
  const [Shell, setShell] = useState<ComponentType<ClerkShellProps> | null>(
    null
  );

  useEffect(() => {
    if (Shell) return;
    if (!needsClerk(pathname, document.cookie)) {
      setState((current) =>
        current.status === "unknown" ? GUEST_AUTH_STATE : current
      );
      return;
    }
    setState((current) =>
      current.status === "ready"
        ? current
        : { ...UNKNOWN_AUTH_STATE, status: "loading" }
    );
    let cancelled = false;
    import("./clerk-provider")
      .then((mod) => {
        if (!cancelled) setShell(() => mod.ClerkShell);
      })
      .catch(() => {
        // Clerk chunk failed (offline/flaky network): fall back to
        // guest UI instead of a permanently blank auth area. The
        // sign-in route retries on the next navigation.
        if (!cancelled) setState(GUEST_AUTH_STATE);
      });
    return () => {
      cancelled = true;
    };
  }, [pathname, Shell]);

  return (
    <AuthStateContext.Provider value={state}>
      {Shell ? <Shell onState={setState}>{children}</Shell> : children}
    </AuthStateContext.Provider>
  );
}
