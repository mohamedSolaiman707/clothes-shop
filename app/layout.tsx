import type { Metadata } from "next";
import { Cairo } from "next/font/google";
import "./globals.css";
import { STORE_DESCRIPTION } from "@/lib/brand";
import { getSiteUrl, OG_IMAGE_PATH } from "@/lib/seo";
import { getStoreThemeServer } from "@/lib/store-settings-server";
import { ToastProvider } from "@/providers/toast-provider";
import { ClerkGate } from "@/providers/clerk-gate";
import { WebVitals } from "@/components/web-vitals";
import OfflineBanner from "@/components/offline-banner";

// Perf phase 1: Cairo is a variable font — one file per subset
// covers every weight (400-900) the UI uses, which is lighter than
// shipping static weights. Arabic subset has no digits and latin
// has no Arabic, so both subsets stay; display swap avoids FOIT.
const cairo = Cairo({ subsets: ["arabic", "latin"], display: "swap" });

// SEO + speed phase: root metadata defaults. metadataBase comes
// from lib/seo's single base-URL helper (FRONTEND_STORE_URL), so
// every relative canonical/OG URL in the app resolves against the
// current origin today and the custom domain after launch — one
// env change, no code edit. Page titles use the template; private
// pages override robots with noindex (see lib/seo noIndexMetadata).
// ZOMA-ready: ZOMA is the default/only identity («ZOMA | New
// Baby..New Life»); only the explicit kids fallback differs.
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
        "ZOMA — كل احتياجاتك انتي والبيبي في مكان واحد، من حديثي الولادة لحد 3 سنين، والأسعار واضحة على كل قطعة.",
      applicationName: "ZOMA",
      openGraph: {
        title: "ZOMA | New Baby..New Life",
        description:
          "ZOMA — كل احتياجات البيبي في مكان واحد، شحن داخل مصر ودفع عند الاستلام.",
        url: "/",
        siteName: "ZOMA",
        locale: "ar_EG",
        type: "website",
        images: [{ url: OG_IMAGE_PATH, width: 1200, height: 630, alt: "ZOMA — New Baby..New Life" }],
      },
      twitter: {
        card: "summary_large_image",
        title: "ZOMA | New Baby..New Life",
        description: "ZOMA — كل احتياجاتك انتي والبيبي في مكان واحد.",
        images: [OG_IMAGE_PATH],
      },
      robots: {
      index: true,
      follow: true,
      googleBot: { index: true, follow: true },
    },
      icons: [{ url: "/icon.svg?v=2", href: "/icon.svg?v=2" }, { url: "/apple-touch-icon.png?v=2", href: "/apple-touch-icon.png?v=2", sizes: "180x180", type: "image/png" }],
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
        images: [{ url: OG_IMAGE_PATH, width: 1200, height: 630, alt: "ZOMA — New Baby..New Life" }],
      },
      twitter: {
        card: "summary_large_image",
        title: "حضن الأم | ملابس أطفال وبيبي",
        description:
          "ملابس أطفال وبيبي بحب — اختاري بالعمر، شحن لكل المحافظات ودفع عند الاستلام.",
        images: [OG_IMAGE_PATH],
      },
      robots: {
      index: true,
      follow: true,
      googleBot: { index: true, follow: true },
    },
      icons: [{ url: "/icon.svg?v=2", href: "/icon.svg?v=2" }, { url: "/apple-touch-icon.png?v=2", href: "/apple-touch-icon.png?v=2", sizes: "180x180", type: "image/png" }],
    };
  }
  // ZOMA-only: any non-kids value (absent/legacy street) is ZOMA.
  return {
    metadataBase: new URL(getSiteUrl()),
    title: {
      default: "ZOMA | New Baby..New Life",
      template: "%s | ZOMA",
    },
    description: STORE_DESCRIPTION,
    applicationName: "ZOMA",
    openGraph: {
      title: "ZOMA | New Baby..New Life",
      description: STORE_DESCRIPTION,
      url: "/",
      siteName: "ZOMA",
      locale: "ar_EG",
      type: "website",
      images: [{ url: OG_IMAGE_PATH, width: 1200, height: 630, alt: "ZOMA — New Baby..New Life" }],
    },
    twitter: {
      card: "summary_large_image",
      title: "ZOMA | New Baby..New Life",
      description: STORE_DESCRIPTION,
      images: [OG_IMAGE_PATH],
    },
    robots: {
      index: true,
      follow: true,
      googleBot: { index: true, follow: true },
    },
    icons: [{ url: "/icon.svg?v=2", href: "/icon.svg?v=2" }, { url: "/apple-touch-icon.png?v=2", href: "/apple-touch-icon.png?v=2", sizes: "180x180", type: "image/png" }],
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
        {/* Clerk Core 3: ClerkProvider lives inside <body> (see
            providers/clerk-provider.tsx, reached through the
            gate's dynamic import) with afterSignOutUrl="/" —
            signing out lands on the homepage. Arabic localization
            (@clerk/localizations v4, arSA) loads with it. */}
        {/* Perf phase 3: ReactQueryProvider moved to the admin
            layout — only admin tables use React Query, guests were
            downloading it on every page. ClerkGate mounts Clerk
            only for signed-in hints and auth/account/admin/
            checkout routes; guests browse without Clerk JS. */}
        <ClerkGate>
          <OfflineBanner /><ToastProvider />
          <WebVitals />
          {children}
        </ClerkGate>
      </body>
    </html>
  );
}
