"use client";

// Perf phase 3 (JS diet): Clerk's prebuilt UI components are
// dynamic islands. They only render where they are actually
// needed (signed-in avatar, sign-in/up pages, admin settings),
// and each one pulls @clerk/nextjs in its own lazy chunk instead
// of the initial bundle every guest downloads. Parents render
// these only in the matching auth state (see useAuthState), and
// the ClerkGate has ClerkProvider mounted by then.

import dynamic from "next/dynamic";

const UserButton = dynamic(
  () => import("@clerk/nextjs").then((mod) => mod.UserButton),
  { ssr: false }
);

export function ClerkUserButton({ avatarSize = 35 }: { avatarSize?: number }) {
  return (
    <UserButton
      appearance={{
        elements: { avatarBox: { height: avatarSize, width: avatarSize } },
      }}
    />
  );
}

// ZOMA pastel appearance (was the old dark street card): cream/white
// surfaces, deep-teal ink, green primary, 44px button / 48px input.
const AUTH_APPEARANCE = {
  variables: {
    colorPrimary: "#35B26F",
    colorBackground: "#FFFFFF",
    colorInput: "#FFFFFF",
    colorNeutral: "#23404D",
    colorForeground: "#23404D",
    colorInputForeground: "#23404D",
    borderRadius: "1rem",
  },
  elements: {
    logoImage: {},
    card: {
      border: "1px solid #DDEEE5",
      boxShadow: "0 12px 28px rgba(35, 64, 77, 0.12)",
    },
    formButtonPrimary: { minHeight: "44px", fontWeight: 800 },
    formFieldInput: { height: "48px" },
    socialButtonsBlockButton: { minHeight: "44px" },
    rootBox: {
      "@media (max-width: 640px)": {
        width: "100%",
        ".cl-internal-105jsc1": {
          width: "100%",
        },
      },
    },
    footer: {
      "& + div": {
        background: "#FFF8EE",
      },
    },
  },
} as const;

const SignIn = dynamic(
  () => import("@clerk/nextjs").then((mod) => mod.SignIn),
  { ssr: false }
);

const SignUp = dynamic(
  () => import("@clerk/nextjs").then((mod) => mod.SignUp),
  { ssr: false }
);

export function ClerkSignIn() {
  return <SignIn appearance={AUTH_APPEARANCE} />;
}

export function ClerkSignUp() {
  return <SignUp appearance={AUTH_APPEARANCE} />;
}

const UserProfile = dynamic(
  () => import("@clerk/nextjs").then((mod) => mod.UserProfile),
  { ssr: false }
);

export function ClerkUserProfile() {
  return <UserProfile appearance={AUTH_APPEARANCE} />;
}
