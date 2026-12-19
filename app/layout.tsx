import type { Metadata } from "next";
import { Cairo } from "next/font/google";
import "./globals.css";
import { STORE_DESCRIPTION, STORE_NAME, STORE_NAME_LATIN } from "@/lib/brand";
import { getSiteUrl } from "@/lib/seo";
import { getStoreThemeServer } from "@/lib/store-settings-server";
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
// Kids-fixes: title/slogan follow the store identity — kids mode is
// «حضن الأم | ملابس أطفال وبيبي», street keeps the ZAYY street title.
export async function generateMetadata(): Promise<Metadata> {
  const theme = await getStoreThemeServer();
  if (theme === "zoma") {
    return {
      metadataBase: new URL(getSiteUrl()),
      title: {
        default: "ZOMA | New Baby..New Life",
        template: "%s | ZOMA",
      },
      description:
        "تصور مقترح لمتجر ZOMA — كل احتياجاتك انتي والبيبي في مكان واحد، من حديثي الولادة لحد 3 سنين، والأسعار واضحة على كل قطعة.",
      applicationName: "ZOMA",
      openGraph: {
        title: "ZOMA | New Baby..New Life",
        description:
          "تصور مقترح لمتجر ZOMA — نسخة عرض، كل احتياجات البيبي في مكان واحد.",
        url: "/",
        siteName: "ZOMA",
        locale: "ar_EG",
        type: "website",
        images: [{ url: "/logo.png", alt: "ZOMA" }],
      },
      twitter: {
        card: "summary_large_image",
        title: "ZOMA | New Baby..New Life",
        description: "تصور مقترح لمتجر ZOMA — نسخة عرض.",
        images: ["/logo.png"],
      },
      robots: { index: false, follow: false },
      icons: [{ url: "/logo.png", href: "/logo.png" }],
    };
  }
  if (theme === "kids") {
    return {
      metadataBase: new URL(getSiteUrl()),
      title: {
        default: "حضن الأم | ملابس أطفال وبيبي",
        template: "%s | حضن الأم",
      },
      description:
        "حضن الأم — ملابس أطفال وبيبي قطن ناعم، اختاري بالعمر والنوع ومقاس طفلك مرشح قبل ما تطلبي، شحن داخل مصر ودفع عند الاستلام.",
      applicationName: "حضن الأم",
      openGraph: {
        title: "حضن الأم | ملابس أطفال وبيبي",
        description:
          "ملابس أطفال وبيبي بحب — اختاري بالعمر، شحن لكل المحافظات ودفع عند الاستلام.",
        url: "/",
        siteName: "حضن الأم",
        locale: "ar_EG",
        type: "website",
        images: [{ url: "/logo.png", alt: "حضن الأم" }],
      },
      twitter: {
        card: "summary_large_image",
        title: "حضن الأم | ملابس أطفال وبيبي",
        description:
          "ملابس أطفال وبيبي بحب — اختاري بالعمر، شحن لكل المحافظات ودفع عند الاستلام.",
        images: ["/logo.png"],
      },
      robots: {
        index: true,
        follow: true,
        googleBot: { index: true, follow: true },
      },
      icons: [{ url: "/logo.png", href: "/logo.png" }],
    };
  }
  return {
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
}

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
