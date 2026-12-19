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

// Same dark appearance the sign-in/sign-up pages always used.
const AUTH_APPEARANCE = {
  variables: {
    colorBackground: "#19191A",
    colorInput: "#19191A",
    colorNeutral: "white",
    colorForeground: "white",
    colorInputForeground: "white",
  },
  elements: {
    logoImage: {},
    socialButtonsProviderIcon__github: {
      filter: "brightness(0) invert(1)",
    },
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
        background: "rgb(49, 49, 51)",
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
  return <UserProfile />;
}
