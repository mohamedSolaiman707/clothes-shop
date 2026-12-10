import type { Metadata } from "next";
import { Cairo } from "next/font/google";
import "./globals.css";
import { siteConfig } from "@/config/site";
import { ReactQueryProvider } from "@/providers/ReactQueryProvider";
import { ToastProvider } from "@/providers/toast-provider";
import { ClerkProvider } from "@clerk/nextjs";
import { arSA } from "@clerk/localizations";

const cairo = Cairo({ subsets: ["arabic", "latin"] });

export const metadata: Metadata = {
  title: siteConfig.name,

  description: siteConfig.description,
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
