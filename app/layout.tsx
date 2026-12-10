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
    <ReactQueryProvider>
      <html lang="ar" dir="rtl">
        {/* Quick-fixes phase: Arabic localization for Clerk's prebuilt
            sign-in/sign-up UI (@clerk/localizations v2, the line that
            matches @clerk/nextjs v4; Arabic ships as arSA). */}
        <ClerkProvider localization={arSA}>
          <body className={cairo.className}>
            <ToastProvider />
            {children}
          </body>
        </ClerkProvider>
      </html>
    </ReactQueryProvider>
  );
}
