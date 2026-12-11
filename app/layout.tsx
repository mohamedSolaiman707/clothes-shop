import type { Metadata } from "next";
import { Cairo } from "next/font/google";
import "./globals.css";
import { STORE_DESCRIPTION, STORE_NAME, STORE_NAME_LATIN } from "@/lib/brand";
import { getSiteUrl } from "@/lib/seo";
import { ReactQueryProvider } from "@/providers/ReactQueryProvider";
import { ToastProvider } from "@/providers/toast-provider";
import { ClerkProvider } from "@clerk/nextjs";
import { arSA } from "@clerk/localizations";

const cairo = Cairo({ subsets: ["arabic", "latin"] });

// SEO + speed phase: root metadata defaults. metadataBase comes
// from lib/seo's single base-URL helper (FRONTEND_STORE_URL), so
// every relative canonical/OG URL in the app resolves against the
// current origin today and the custom domain after launch — one
// env change, no code edit. Page titles use the template; private
// pages override robots with noindex (see lib/seo noIndexMetadata).
export const metadata: Metadata = {
  metadataBase: new URL(getSiteUrl()),
  title: {
    default: `${STORE_NAME} ${STORE_NAME_LATIN} — ستايل الشارع… لحد باب بيتك`,
    template: `%s | ${STORE_NAME} ${STORE_NAME_LATIN}`,
  },
  description: STORE_DESCRIPTION,
  applicationName: `${STORE_NAME} ${STORE_NAME_LATIN}`,
  openGraph: {
    title: `${STORE_NAME} ${STORE_NAME_LATIN}`,
    description: STORE_DESCRIPTION,
    url: "/",
    siteName: `${STORE_NAME} ${STORE_NAME_LATIN}`,
    locale: "ar_EG",
    type: "website",
    images: [{ url: "/logo.png", alt: `${STORE_NAME} ${STORE_NAME_LATIN}` }],
  },
  twitter: {
    card: "summary_large_image",
    title: `${STORE_NAME} ${STORE_NAME_LATIN}`,
    description: STORE_DESCRIPTION,
    images: ["/logo.png"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true },
  },
  icons: [
    {
      url: "/logo.png",
      href: "/logo.png",
    },
  ],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ar" dir="rtl">
      <body className={cairo.className}>
        {/* Next 15 + Clerk Core 3 phase: ClerkProvider now lives inside
            <body> (Core 3 requirement) instead of wrapping it, and
            afterSignOutUrl moved here from the individual UserButtons
            (removed from UserButton props in @clerk/nextjs v7) — same
            behavior: signing out lands on the homepage. Arabic
            localization for Clerk's prebuilt sign-in/sign-up UI
            (@clerk/localizations v4, the line that matches
            @clerk/nextjs v7 / Core 3; Arabic ships as arSA). */}
        <ClerkProvider localization={arSA} afterSignOutUrl="/">
          <ReactQueryProvider>
            <ToastProvider />
            {children}
          </ReactQueryProvider>
        </ClerkProvider>
      </body>
    </html>
  );
}
