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
  layout: {
    // In-code identity override: even before the Clerk Dashboard
    // application is renamed/re-logoed, auth cards show the ZOMA
    // brand mark instead of the old orange Z. Dashboard name/logo
    // still control hosted pages and emails — see report steps.
    logoImageUrl: "https://zoma-eg.vercel.app/logo.png?v=2",
    logoPlacement: "inside",
    socialButtonsPlacement: "top",
    socialButtonsVariant: "blockButton",
  },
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
    logoImage: { width: "72px", height: "72px", borderRadius: "18px" },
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

// Account-tab phase: sign-out lives in «حسابي» (Mo does not want the
// account section in the drawer). Dynamic island like the rest, so
// guests never download Clerk for it.
const SignOutButtonInner = dynamic(
  () =>
    import("@clerk/nextjs").then((mod) => {
      const Inner = () => {
        const { signOut } = mod.useClerk();
        return (
          <button
            type="button"
            onClick={() => signOut({ redirectUrl: "/" })}
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-full border-2 border-[#F3C2D3] bg-white px-6 text-sm font-extrabold text-[#D6336C] transition hover:bg-[#FFF1F5]"
          >
            تسجيل الخروج
          </button>
        );
      };
      return Inner;
    }),
  { ssr: false }
);

export function ClerkSignOutButton() {
  return <SignOutButtonInner />;
}
